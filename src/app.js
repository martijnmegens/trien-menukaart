// Trien Menukaart: editor for the `menukaarten` collection of site `trien` in MMCMS (28 Nov 2026).
// Talks to the MMCMS app API (/v1/trien/app/..., Bearer app key). The layout of the printed menu is ONLY in
// print.js, loaded from the site at start (bundled copy in vendor/ as offline fallback): never draw the menu here.
(function () {
  "use strict";

  var SITE = "trien";
  var TYPE = "menukaarten";
  var PRINT_JS = "https://trien.martijnmegens.com/menukaart/print.js";
  // The fields this editor manages. A save sends only these; the server keeps the rest (photo, pdf, subtitle).
  var FIELDS = ["title", "active", "format", "layout", "print_title", "print_sub", "note", "price_label", "price", "footer", "sections"];
  var FOOT = "Heb je een allergie of dieetwens? Laat het ons weten, we denken graag met je mee.";

  var $ = function (id) { return document.getElementById(id); };
  var T = window.__TAURI__;

  // ---------------------------------------------------------------- native bits (Tauri, or the browser for testing)
  var native = {
    get: function () {
      if (T) return T.core.invoke("login_get");
      try { return Promise.resolve(JSON.parse(localStorage.getItem("tm-login") || "null")); } catch (e) { return Promise.resolve(null); }
    },
    set: function (site, key) {
      if (T) return T.core.invoke("login_set", { site: site, key: key });
      try { localStorage.setItem("tm-login", JSON.stringify({ site: site, key: key })); } catch (e) { /* test only */ }
      return Promise.resolve();
    },
    clear: function () {
      if (T) return T.core.invoke("login_clear");
      try { localStorage.removeItem("tm-login"); } catch (e) { /* test only */ }
      return Promise.resolve();
    },
    open: function (url) {
      if (T) return T.core.invoke("plugin:opener|open_url", { url: url });
      window.open(url, "_blank", "noopener");
    },
  };

  // ---------------------------------------------------------------- state
  var login = null;     // { site, key }
  var info = null;      // GET /v1/trien/app
  var menus = [];       // list rows
  var cur = null;       // { slug, ver, status, pdf, data, saved }
  var openSecs = {};    // section index -> closed? (per menu, reset on switch)
  var layoutFrom = "";

  // ---------------------------------------------------------------- helpers
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function pick(d) { var o = {}; FIELDS.forEach(function (k) { if (d[k] !== undefined) o[k] = d[k]; }); return o; }
  function snap(d) { return JSON.stringify(pick(d)); }
  function dirty() { return !!cur && snap(cur.data) !== cur.saved; }
  function slugify(s) {
    return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, " en ")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "kaart";
  }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function statusText(s) { return s === "live" ? "Op de site" : s === "changed" ? "Op de site, concept gewijzigd" : "Nog niet op de site"; }

  function api(method, path, body) {
    var url = login.site.replace(/\/+$/, "") + "/v1/" + SITE + "/app" + path;
    var opt = { method: method, headers: { Authorization: "Bearer " + login.key } };
    if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(url, opt).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = t ? JSON.parse(t) : {}; } catch (e) { /* not json */ }
        if (!r.ok) {
          var e = new Error((j && j.error) || ("Fout " + r.status + " van de server"));
          e.status = r.status; e.body = j;
          throw e;
        }
        return j || {};
      });
    }, function () {
      var e = new Error("Geen verbinding met " + login.site + ". Staat het internet aan?");
      e.status = 0;
      throw e;
    });
  }

  function setStatus(text, kind, action) {
    var el = $("status");
    el.className = "status" + (kind ? " " + kind : "");
    el.textContent = text || "";
    if (action) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "link"; b.textContent = action.label;
      b.addEventListener("click", action.run);
      el.appendChild(b);
    }
  }

  // A small dialog instead of confirm()/prompt() (those do not work the same in every webview).
  function ask(title, bodyHtml, buttons) {
    return new Promise(function (resolve) {
      var dlg = $("ask"), done = false;
      var finish = function (v, fields) {
        if (done) return;
        done = true;
        dlg.removeEventListener("cancel", onCancel);
        if (dlg.open) dlg.close();
        resolve({ value: v, fields: fields || {} });
      };
      var onCancel = function (ev) { ev.preventDefault(); finish(null); };
      $("ask-title").textContent = title;
      $("ask-body").innerHTML = bodyHtml || "";
      var box = $("ask-btns");
      box.innerHTML = "";
      buttons.forEach(function (b) {
        var el = document.createElement("button");
        el.type = b.submit ? "submit" : "button";
        el.className = "btn" + (b.cls ? " " + b.cls : "");
        el.textContent = b.label;
        el.addEventListener("click", function (ev) {
          ev.preventDefault();
          if (b.submit && !dlg.querySelector("form").reportValidity()) return;
          var vals = {};
          dlg.querySelectorAll("#ask-body [name]").forEach(function (i) { vals[i.name] = i.value; });
          finish(b.value, vals);
        });
        box.appendChild(el);
      });
      dlg.addEventListener("cancel", onCancel);
      dlg.showModal();
      var first = dlg.querySelector("#ask-body input, #ask-body select, #ask-body textarea") || box.lastChild;
      if (first) first.focus();
    });
  }

  // ---------------------------------------------------------------- print.js (from the site, else the bundled copy)
  function loadScript(src, ms) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      var t = setTimeout(function () { s.remove(); reject(new Error("timeout")); }, ms);
      s.src = src;
      s.onload = function () { clearTimeout(t); window.TrienMenu ? resolve() : reject(new Error("leeg")); };
      s.onerror = function () { clearTimeout(t); s.remove(); reject(new Error("niet geladen")); };
      document.head.appendChild(s);
    });
  }
  function loadLayout() {
    return loadScript(PRINT_JS + "?t=" + Date.now(), 6000).then(function () { layoutFrom = "Opmaak van trien.nl"; }, function () {
      delete window.TrienMenu;
      return loadScript("vendor/print.js", 3000).then(function () { layoutFrom = "Opmaak: ingebouwde kopie (offline)"; });
    }).then(function () { $("layout-src").textContent = layoutFrom; });
  }
  function fonts() {
    return { regular: new URL("fonts/dmsans-regular-webfont.woff2", location.href).href, bold: new URL("fonts/dmsans-bold-webfont.woff2", location.href).href };
  }

  // ---------------------------------------------------------------- login
  function showLogin(canCancel, msg) {
    $("app").hidden = true;
    $("login").hidden = false;
    $("login-cancel").hidden = !canCancel;
    $("login-msg").textContent = msg || "";
    var f = $("login-form");
    if (login) f.site.value = login.site;
    f.key.value = "";
    f.key.focus();
  }
  $("login-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target;
    var site = f.site.value.trim().replace(/\/+$/, "");
    var key = f.key.value.trim();
    if (!/^https:\/\//.test(site) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(site)) { $("login-msg").textContent = "Het adres moet met https:// beginnen."; return; }
    if (!/^mk_[0-9a-f]{20,}$/.test(key)) { $("login-msg").textContent = "Een app-sleutel begint met mk_ gevolgd door letters en cijfers."; return; }
    $("login-msg").textContent = "Even controleren…";
    var prev = login;
    login = { site: site, key: key };
    api("GET", "").then(function (j) {
      if (!j.types || !j.types[TYPE]) throw new Error("Deze sleutel mag de menukaarten niet wijzigen.");
      return native.set(site, key).then(function () { info = j; start(); });
    }).catch(function (e) {
      login = prev;
      $("login-msg").textContent = e.status === 401 ? "Deze sleutel werkt niet (verkeerd overgetypt of ingetrokken)." : e.message;
    });
  });
  $("login-cancel").addEventListener("click", function () { $("login").hidden = true; $("app").hidden = false; });
  $("settings").addEventListener("click", function () {
    ask("Instellingen", "<p>Verbonden met <b>" + esc(login.site) + "</b> als <b>" + esc(info ? info.key : "") + "</b>.</p><p class=\"muted\">Een andere sleutel nodig? Vraag Martijn om een nieuwe app-sleutel.</p>",
      [{ label: "Sluiten", value: "close" }, { label: "Andere sleutel invullen", value: "change", cls: "primary" }]).then(function (r) {
      if (r.value === "change") showLogin(true);
    });
  });

  // ---------------------------------------------------------------- menus list
  function loadMenus() {
    return api("GET", "/items/" + TYPE).then(function (j) {
      menus = (j.items || []).slice();
      renderMenus();
    });
  }
  function renderMenus() {
    var ul = $("menus");
    ul.innerHTML = "";
    menus.forEach(function (m) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-current", cur && cur.slug === m.slug ? "true" : "false");
      var shown = m.data && m.data.active ? "" : " · verborgen";
      b.innerHTML = '<span class="t">' + esc(m.title || m.slug) + '</span><span class="st"><span class="dot ' + esc(m.status) + '"></span>' + esc(statusText(m.status)) + shown + "</span>";
      b.addEventListener("click", function () { choose(m.slug); });
      li.appendChild(b);
      ul.appendChild(li);
    });
  }
  function leaveOk() {
    if (!dirty()) return Promise.resolve(true);
    return ask("Niet opgeslagen", "<p>Je hebt wijzigingen in <b>" + esc(cur.data.title || cur.slug) + "</b> die nog niet zijn opgeslagen.</p>",
      [{ label: "Terug", value: "stay" }, { label: "Weggooien", value: "drop", cls: "danger" }]).then(function (r) { return r.value === "drop"; });
  }
  function choose(slug) {
    if (cur && cur.slug === slug) return;
    leaveOk().then(function (ok) {
      if (!ok) return;
      setStatus("Kaart ophalen…", "busy");
      api("GET", "/items/" + TYPE + "/" + encodeURIComponent(slug)).then(function (m) {
        open(m);
        setStatus("");
      }).catch(function (e) { setStatus(e.message, "err"); });
    });
  }
  function open(m) {
    var d = m.data || {};
    if (!Array.isArray(d.sections)) d.sections = [];
    cur = { slug: m.slug, ver: m.ver, status: m.status, pdf: m.pdf, data: d, saved: "" };
    cur.saved = snap(d);
    openSecs = {};
    var row = menus.find(function (x) { return x.slug === m.slug; });
    if (row) { row.status = m.status; row.title = m.title; row.data = d; row.ver = m.ver; }
    renderMenus();
    try { renderEditor(); } catch (e) {
      // never leave the form of another menu on screen: inputs would write into this one
      cur = null; ED.innerHTML = ""; renderEditor(); updateButtons();
      setStatus("Deze kaart kan niet worden geopend: " + e.message, "err");
      return;
    }
    preview();
    updateButtons();
  }

  // ---------------------------------------------------------------- editor
  var ED = $("edit");
  function field(label, key, obj, opt) {
    opt = opt || {};
    var v = obj[key] == null ? "" : obj[key];
    var hint = opt.hint ? ' <span class="hint">' + esc(opt.hint) + "</span>" : "";
    var ph = opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : "";
    var input;
    if (opt.select) {
      if (!opt.select.some(function (o) { return o[0] === v; })) v = "";
      input = '<select data-k="' + key + '">' + opt.select.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>";
    } else if (opt.area) {
      input = '<textarea data-k="' + key + '" rows="' + (opt.area || 2) + '"' + ph + ">" + esc(v) + "</textarea>";
    } else {
      input = '<input type="text" data-k="' + key + '" value="' + esc(v) + '"' + ph + ">";
    }
    return '<label class="f">' + esc(label) + hint + input + "</label>";
  }

  // Icons as SVG (font symbols render small and differ per system)
  var SV = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"';
  var I = {
    fold: SV + ' class="fold"><path d="M8 5l10 7-10 7z" fill="currentColor"/></svg>',
    up: SV + ' fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/></svg>',
    down: SV + ' fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M5.5 12.5L12 19l6.5-6.5"/></svg>',
    del: SV + ' fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    grip: SV + ' fill="currentColor"><circle cx="9" cy="5.5" r="1.9"/><circle cx="15" cy="5.5" r="1.9"/><circle cx="9" cy="12" r="1.9"/><circle cx="15" cy="12" r="1.9"/><circle cx="9" cy="18.5" r="1.9"/><circle cx="15" cy="18.5" r="1.9"/></svg>',
  };

  var FORMAT = [["", "A4 staand"], ["a3-liggend", "A3 liggend"]];
  var LAYOUT = [["", "Kaart met prijzen"], ["menu", "Vast menu (gecentreerd)"], ["bestellijst", "Bestellijst (met vakjes)"]];
  var BREAK = [["", "Onder de vorige rubriek"], ["nieuwe-kolom", "Nieuwe kolom"], ["nieuwe-pagina", "Nieuwe pagina"], ["naast-vorige", "Naast de vorige rubriek"]];
  var STYLE = [["", "Gewoon"], ["kader", "In een kader"], ["uitgelicht", "Uitgelicht (balk met prijs)"]];

  function renderEditor() {
    $("empty").hidden = !!cur;
    ED.hidden = !cur;
    if (!cur) return;
    var d = cur.data;
    // "a4" / "kaart" are the stored names of the defaults: shown as the first option
    var lay = d.layout === "menu" || d.layout === "bestellijst" ? d.layout : "";
    var fmt = d.format === "a3-liggend" ? d.format : "";
    var menu = lay === "menu";
    var h = "";
    h += '<div class="card' + (openSecs.kaart ? "" : " closed") + '" data-fold="kaart"><div class="card-head"><button type="button" class="icon" data-act="fold" aria-label="Kaart-instellingen open of dicht">' + I.fold + '</button>' +
      '<div class="grow"><div class="kaart-title">' + esc(d.title || cur.slug) + '</div><div class="tiny muted">' + esc(statusText(cur.status)) + " · " + esc(FORMAT.find(function (o) { return o[0] === fmt; })[1]) + " · " + esc((LAYOUT.find(function (o) { return o[0] === lay; }) || LAYOUT[0])[1]) + "</div></div>" +
      '<button type="button" class="btn small" data-act="fold">Kaart-instellingen</button></div><div class="card-body" data-scope="kaart">';
    h += field("Naam van de kaart", "title", d, { hint: "Zo heet hij op de site." });
    h += '<div class="grid2">' + field("Papier", "format", d, { select: FORMAT }) + field("Soort kaart", "layout", d, { select: LAYOUT }) + "</div>";
    h += '<div class="grid2">' + field("Titel op de kaart", "print_title", d, { ph: d.title || "", hint: "Leeg = naam." }) + field("Regel onder de titel", "print_sub", d) + "</div>";
    h += field("Kader bovenaan", "note", d, { area: 2, hint: "Leeg = geen kader." });
    h += '<div class="grid2">' + field("Woord boven de prijs", "price_label", d, { ph: "Per persoon" }) + field("Menuprijs", "price", d, { ph: "€ 37,50", hint: menu ? "In een kader onderaan." : "Alleen bij een vaste prijs." }) + "</div>";
    h += field("Regel onderaan", "footer", d, { ph: FOOT });
    h += '<label class="check"><input type="checkbox" data-k="active"' + (d.active ? " checked" : "") + "> Tonen op de site (bij de menukaarten op trien.nl)</label>";
    if (cur.status === "draft") h += '<div class="row-end"><button type="button" class="btn small danger" data-act="del-menu">Kaart verwijderen</button></div>';
    h += "</div></div>";

    d.sections.forEach(function (s, si) {
      if (!s || typeof s !== "object") return;
      if (!Array.isArray(s.items)) s.items = [];
      var closed = !openSecs["s" + si];
      h += '<div class="card sec' + (closed ? " closed" : "") + '" data-si="' + si + '" data-drag="sec">' +
        '<div class="card-head"><span class="handle" data-handle title="Slepen om te verplaatsen" aria-hidden="true">' + I.grip + '</span>' +
        '<button type="button" class="icon" data-act="fold" aria-label="Rubriek open of dicht">' + I.fold + '</button>' +
        '<div class="grow" data-scope="sec"><input type="text" class="sec-title" data-k="title" value="' + esc(s.title || "") + '" placeholder="Kop van de rubriek" aria-label="Kop van de rubriek"></div>' +
        '<span class="tiny muted">' + s.items.length + (s.items.length === 1 ? " gerecht" : " gerechten") + "</span>" +
        '<button type="button" class="icon" data-act="sec-up" aria-label="Rubriek omhoog"' + (si === 0 ? " disabled" : "") + ">" + I.up + "</button>" +
        '<button type="button" class="icon" data-act="sec-down" aria-label="Rubriek omlaag"' + (si === d.sections.length - 1 ? " disabled" : "") + ">" + I.down + "</button>" +
        '<button type="button" class="icon del" data-act="sec-del" aria-label="Rubriek verwijderen">' + I.del + '</button></div>' +
        '<div class="card-body" data-scope="sec">';
      h += field("Tekst onder de kop", "text", s, { area: 1, hint: "Kleine regels, mag leeg." });
      h += '<div class="grid2">' + field("Begint op", "break", s, { select: BREAK }) + field("Opmaak", "style", s, { select: STYLE }) + "</div>";
      h += '<div class="dishes">';
      s.items.forEach(function (it, ii) {
        if (!it || typeof it !== "object") return;
        h += '<div class="ed-dish" data-ii="' + ii + '" data-drag="dish" data-scope="dish"><div class="dish-top">' +
          '<span class="handle" data-handle title="Slepen om te verplaatsen" aria-hidden="true">' + I.grip + '</span>' +
          '<input type="text" class="name" data-k="name" value="' + esc(it.name || "") + '" placeholder="Naam van het gerecht" aria-label="Naam van het gerecht">' +
          '<input type="text" class="price" data-k="price" value="' + esc(it.price || "") + '" placeholder="' + (menu ? "+ toeslag" : "12,50") + '" aria-label="Prijs">' +
          (menu ? "" : '<label class="tipbox"><input type="checkbox" data-k="tip"' + (it.tip ? " checked" : "") + "> Tip</label>") +
          '<button type="button" class="icon" data-act="dish-up" aria-label="Gerecht omhoog"' + (ii === 0 ? " disabled" : "") + ">" + I.up + "</button>" +
          '<button type="button" class="icon" data-act="dish-down" aria-label="Gerecht omlaag"' + (ii === s.items.length - 1 ? " disabled" : "") + ">" + I.down + "</button>" +
          '<button type="button" class="icon del" data-act="dish-del" aria-label="Gerecht verwijderen">' + I.del + '</button></div>' +
          '<textarea data-k="desc" rows="' + Math.max(1, String(it.desc || "").split("\n").length) + '" placeholder="Omschrijving (elke regel op een eigen regel)" aria-label="Omschrijving">' + esc(it.desc || "") + "</textarea>";
        if (!menu) {
          h += '<div class="extras">';
          (Array.isArray(it.extras) ? it.extras : []).forEach(function (x, xi) {
            h += '<div class="extra" data-xi="' + xi + '" data-scope="extra"><span class="plus">+</span><input type="text" data-k="name" value="' + esc((x && x.name) || "") + '" placeholder="Extra, bv. friet" aria-label="Extra">' +
              '<input type="text" class="price" data-k="price" value="' + esc((x && x.price) || "") + '" placeholder="2,50" aria-label="Prijs van de extra">' +
              '<button type="button" class="icon del" data-act="extra-del" aria-label="Extra verwijderen">' + I.del + '</button></div>';
          });
          h += '<button type="button" class="link tiny" data-act="extra-add">+ extra met prijs</button></div>';
        }
        h += "</div>";
      });
      h += '</div><div class="adders"><button type="button" class="btn small" data-act="dish-add">+ Gerecht</button></div>';
      h += field("Regel onder de gerechten", "note", s, { hint: "Schuin gedrukt, mag leeg." });
      h += "</div></div>";
    });
    h += '<div class="sec-adders"><button type="button" class="btn" data-act="sec-add">+ Rubriek</button></div>';
    ED.innerHTML = h;
    ED.querySelectorAll("textarea").forEach(grow);
  }
  // textareas as high as their text (also wrapped lines)
  function grow(t) { t.style.height = "auto"; t.style.height = (t.scrollHeight + 2) + "px"; }

  // Where an input or button sits in the data: { obj, sec, si, item, ii, extra, xi }
  function locate(el) {
    var d = cur.data, r = { obj: d };
    var secEl = el.closest("[data-si]");
    if (secEl) { r.si = +secEl.dataset.si; r.sec = d.sections[r.si]; r.obj = r.sec; }
    var dishEl = el.closest("[data-ii]");
    if (dishEl && r.sec) { r.ii = +dishEl.dataset.ii; r.item = r.sec.items[r.ii]; r.obj = r.item; }
    var exEl = el.closest("[data-xi]");
    if (exEl && r.item) { r.xi = +exEl.dataset.xi; r.extra = r.item.extras[r.xi]; r.obj = r.extra; }
    return r;
  }

  function onInput(ev) {
    var el = ev.target, k = el.dataset && el.dataset.k;
    if (!k || !cur) return;
    var r = locate(el);
    var v = el.type === "checkbox" ? el.checked : el.value;
    if (v === "" || v === false) delete r.obj[k]; else r.obj[k] = v;
    if (el.tagName === "TEXTAREA") grow(el);
    // Changes that change the form itself
    if (k === "layout") renderEditor();
    if (k === "title" && r.si === undefined) { var t = ED.querySelector(".kaart-title"); if (t) t.textContent = v || cur.slug; }
    schedulePreview();
    updateButtons();
  }
  ED.addEventListener("input", onInput);
  ED.addEventListener("change", function (ev) { if (ev.target.tagName === "SELECT" || ev.target.type === "checkbox") onInput(ev); });

  function move(list, from, to) { if (to < 0 || to >= list.length) return; list.splice(to, 0, list.splice(from, 1)[0]); }

  ED.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-act]");
    if (!b || !cur) return;
    var act = b.dataset.act, r = locate(b), d = cur.data;
    var change = true;
    switch (act) {
      case "fold": {
        var card = b.closest(".card");
        setTimeout(function () { card.querySelectorAll("textarea").forEach(grow); }, 0);
        var key = card.dataset.fold === "kaart" ? "kaart" : "s" + card.dataset.si;
        card.classList.toggle("closed");
        if (key === "kaart") openSecs.kaart = !card.classList.contains("closed");
        else openSecs[key] = !card.classList.contains("closed");
        return;
      }
      case "sec-add":
        d.sections.push({ title: "", items: [{ name: "" }] });
        openSecs["s" + (d.sections.length - 1)] = true;
        renderEditor();
        var last = ED.querySelectorAll(".sec-title");
        if (last.length) { last[last.length - 1].focus(); last[last.length - 1].scrollIntoView({ block: "center" }); }
        break;
      case "sec-up": move(d.sections, r.si, r.si - 1); swapFold(r.si, r.si - 1); renderEditor(); break;
      case "sec-down": move(d.sections, r.si, r.si + 1); swapFold(r.si, r.si + 1); renderEditor(); break;
      case "sec-del":
        change = false;
        ask("Rubriek verwijderen?", "<p><b>" + esc(r.sec.title || "Rubriek zonder kop") + "</b> met " + r.sec.items.length + " gerecht(en) gaat van de kaart.</p>",
          [{ label: "Annuleren", value: "no" }, { label: "Verwijderen", value: "yes", cls: "danger" }]).then(function (a) {
          if (a.value !== "yes") return;
          d.sections.splice(r.si, 1); openSecs = { kaart: openSecs.kaart }; renderEditor(); schedulePreview(); updateButtons();
        });
        break;
      case "dish-add":
        r.sec.items.push({ name: "" });
        renderEditor();
        var names = ED.querySelectorAll('[data-si="' + r.si + '"] .ed-dish .name');
        if (names.length) names[names.length - 1].focus();
        break;
      case "dish-up": move(r.sec.items, r.ii, r.ii - 1); renderEditor(); break;
      case "dish-down": move(r.sec.items, r.ii, r.ii + 1); renderEditor(); break;
      case "dish-del":
        if (r.item.name || r.item.desc || r.item.price) {
          change = false;
          ask("Gerecht verwijderen?", "<p><b>" + esc(r.item.name || "Gerecht zonder naam") + "</b> gaat van de kaart.</p>",
            [{ label: "Annuleren", value: "no" }, { label: "Verwijderen", value: "yes", cls: "danger" }]).then(function (a) {
            if (a.value !== "yes") return;
            r.sec.items.splice(r.ii, 1); renderEditor(); schedulePreview(); updateButtons();
          });
        } else { r.sec.items.splice(r.ii, 1); renderEditor(); }
        break;
      case "extra-add":
        if (!Array.isArray(r.item.extras)) r.item.extras = [];
        r.item.extras.push({ name: "", price: "" });
        renderEditor();
        var ex = ED.querySelectorAll('[data-si="' + r.si + '"] [data-ii="' + r.ii + '"] .extra input');
        if (ex.length) ex[ex.length - 2].focus();
        break;
      case "extra-del":
        r.item.extras.splice(r.xi, 1);
        if (!r.item.extras.length) delete r.item.extras;
        renderEditor();
        break;
      case "del-menu": change = false; deleteMenu(); break;
      default: change = false;
    }
    if (change) { schedulePreview(); updateButtons(); }
  });
  function swapFold(a, b) { var x = openSecs["s" + a]; openSecs["s" + a] = openSecs["s" + b]; openSecs["s" + b] = x; }

  // Drag to reorder: sections among sections, dishes among dishes (also into another section).
  var drag = null;
  ED.addEventListener("mousedown", function (ev) {
    var h = ev.target.closest("[data-handle]");
    if (!h) return;
    var el = h.closest("[data-drag]");
    el.draggable = true;
  });
  ED.addEventListener("mouseup", function () { ED.querySelectorAll("[draggable=true]").forEach(function (e) { e.draggable = false; }); });
  ED.addEventListener("dragstart", function (ev) {
    var el = ev.target.closest && ev.target.closest("[data-drag]");
    if (!el || !el.draggable) return;
    var r = locate(el);
    drag = { kind: el.dataset.drag, si: r.si, ii: r.ii, el: el };
    ev.dataTransfer.effectAllowed = "move";
    try { ev.dataTransfer.setData("text/plain", "x"); } catch (e) { /* some webviews */ }
    setTimeout(function () { el.classList.add("dragging"); }, 0);
  });
  function clearMarks() { ED.querySelectorAll(".drop-before,.drop-after").forEach(function (e) { e.classList.remove("drop-before", "drop-after"); }); }
  function target(ev) {
    if (!drag) return null;
    var el = ev.target.closest && ev.target.closest('[data-drag="' + drag.kind + '"]');
    if (!el) {
      // a dish dragged over a section without dishes (or its empty space): append there
      if (drag.kind === "dish") { var sec = ev.target.closest && ev.target.closest("[data-si]"); if (sec) return { el: sec.querySelector(".adders"), after: false, si: +sec.dataset.si, ii: cur.data.sections[+sec.dataset.si].items.length }; }
      return null;
    }
    var rect = el.getBoundingClientRect();
    var after = ev.clientY > rect.top + rect.height / 2;
    var r = locate(el);
    return { el: el, after: after, si: r.si, ii: drag.kind === "dish" ? r.ii + (after ? 1 : 0) : undefined };
  }
  ED.addEventListener("dragover", function (ev) {
    var t = target(ev);
    if (!t) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = "move";
    clearMarks();
    if (t.el && t.el !== drag.el) t.el.classList.add(t.after ? "drop-after" : "drop-before");
  });
  ED.addEventListener("drop", function (ev) {
    var t = target(ev);
    clearMarks();
    if (!t) return;
    ev.preventDefault();
    var d = cur.data;
    if (drag.kind === "sec") {
      var to = t.si + (t.after ? 1 : 0);
      if (to > drag.si) to -= 1;
      if (to !== drag.si) { var s = d.sections.splice(drag.si, 1)[0]; d.sections.splice(to, 0, s); openSecs = { kaart: openSecs.kaart }; }
    } else {
      var from = d.sections[drag.si].items, into = d.sections[t.si].items, ti = t.ii;
      if (from === into && ti > drag.ii) ti -= 1;
      var it = from.splice(drag.ii, 1)[0];
      into.splice(ti, 0, it);
    }
    drag = null;
    renderEditor(); schedulePreview(); updateButtons();
  });
  ED.addEventListener("dragend", function () {
    clearMarks();
    if (drag && drag.el) { drag.el.classList.remove("dragging"); drag.el.draggable = false; }
    drag = null;
  });

  // ---------------------------------------------------------------- preview
  var PV = $("pv");
  var lastSize = null;
  var zoom = false;
  $("zoom").addEventListener("click", function () {
    zoom = !zoom;
    this.textContent = zoom ? "Passend" : "Ware grootte";
    fit();
  });
  var schedulePreview = debounce(preview, 200);
  function preview() {
    if (!cur || !window.TrienMenu) return;
    var d = cur.data;
    var html = TrienMenu.document(d, { fonts: fonts() });
    // On screen: grey desk with the sheets on it (does not change the measurements of a sheet)
    html = html.replace("</style>", "\nhtml{text-rendering:geometricPrecision}html,body{background:#e9e4df!important}.tm{background:#e9e4df!important;padding:24px 0}.tm .page{margin:0 auto 28px;box-shadow:0 2px 18px rgba(60,40,30,.22)}</style>");
    lastSize = TrienMenu.size(d);
    var y = $("pv-scroll").scrollTop;
    PV.onload = function () {
      var doc = PV.contentDocument;
      // Layout "menu": biggest type that fits, measured in the sheet (print.js fitPages; header/footer stay the same).
      var go = function () { if (TrienMenu.fitPages) TrienMenu.fitPages(doc); measure(); check(doc); fit(); $("pv-scroll").scrollTop = y; };
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(go); else go();
    };
    PV.srcdoc = html;
    var n = doc0Pages(d);
    $("pv-info").textContent = (d.format === "a3-liggend" ? "A3 liggend" : "A4 staand") + " · " + n + (n === 1 ? " pagina" : " pagina's");
  }
  function doc0Pages(d) { return 1 + (d.sections || []).filter(function (s, i) { return i > 0 && s && s.break === "nieuwe-pagina"; }).length; }
  // The sheet is drawn at its real size and then shown smaller with CSS zoom inside the frame (not transform: scale,
  // which shrinks a picture of the text and makes it jagged on Windows). Measured once per drawing at zoom 1.
  var nat = null;
  function measure() {
    var doc = PV.contentDocument;
    if (!doc || !doc.body) return;
    doc.documentElement.style.zoom = "";
    var pg = doc.querySelector(".tm .page");
    var w = pg ? pg.offsetWidth + 48 : 900;
    PV.style.width = w + "px";
    nat = { w: w, h: doc.documentElement.scrollHeight };
  }
  function fit() {
    var doc = PV.contentDocument;
    if (!doc || !doc.body || !nat) return;
    var avail = $("pv-scroll").clientWidth - 32;
    var k = zoom ? 1 : Math.min(1, avail / nat.w);
    doc.documentElement.style.zoom = k === 1 ? "" : String(k);
    var w = Math.ceil(nat.w * k), h = Math.ceil(nat.h * k);
    PV.style.width = w + "px";
    PV.style.height = h + "px";
    var box = $("pv-box");
    box.style.width = w + "px";
    box.style.height = h + "px";
  }
  window.addEventListener("resize", debounce(fit, 100));
  function check(doc) {
    var list = [];
    try { list = TrienMenu.overflow(doc); } catch (e) { list = []; }
    var w = $("warn");
    if (list.length) {
      w.innerHTML = "<b>Past niet op het papier:</b> " + list.map(esc).join(", ") + ". Maak teksten korter, haal iets weg of laat een rubriek op een nieuwe kolom of pagina beginnen.";
      w.hidden = false;
    } else w.hidden = true;
  }

  // ---------------------------------------------------------------- print
  // invert = the same card light on dark ("Afdrukken omgekeerd", 2 Dec 2026): class "inv" next to "tm" (print.js).
  function doPrint(invert) {
    if (!cur || !window.TrienMenu) return;
    $("printtm").classList.toggle("inv", invert === true);
    var d = cur.data, sz = TrienMenu.size(d);
    var st = $("print-css");
    if (!st) { st = document.createElement("style"); st.id = "print-css"; document.head.appendChild(st); }
    st.textContent = TrienMenu.css(fonts()) + "\n@page{size:" + sz.width + " " + sz.height + ";margin:0}";
    $("printtm").innerHTML = TrienMenu.pages(d);
    // The print copy is hidden until printing, so it can't be measured: take the size the preview measured.
    var pvz = PV.contentDocument && PV.contentDocument.querySelector(".tm .set > .fz");
    if (pvz) [].forEach.call($("printtm").querySelectorAll(".set > .fz"), function (el) { el.style.zoom = pvz.style.zoom; });
    var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fontsReady.then(function () { window.print(); });
  }
  $("print").addEventListener("click", function () { doPrint(false); });
  $("print-inv").addEventListener("click", function () { doPrint(true); });

  // ---------------------------------------------------------------- save + pdf
  var saving = false;
  function updateButtons() {
    $("save").disabled = !cur || saving;
    $("print").disabled = !cur || !window.TrienMenu;
    $("print-inv").disabled = !cur || !window.TrienMenu;
    $("save").textContent = cur && !dirty() && cur.status === "live" ? "Opnieuw op de site zetten" : "Opslaan en op de site";
    if (cur && dirty() && !saving) setStatus("Niet opgeslagen wijzigingen", "busy");
    else if (cur && !saving && $("status").textContent === "Niet opgeslagen wijzigingen") setStatus("");
  }

  function save(force) {
    if (!cur || saving) return;
    if (!String(cur.data.title || "").trim()) { setStatus("Geef de kaart eerst een naam (Kaart-instellingen).", "err"); return; }
    saving = true; updateButtons();
    var slug = cur.slug;
    setStatus("Opslaan…", "busy");
    var body = { data: pick(cur.data), publish: true };
    if (!force) body.base = cur.ver;
    var sent = snap(cur.data);
    api("PUT", "/items/" + TYPE + "/" + encodeURIComponent(slug), body).then(function (r) {
      if (!cur || cur.slug !== slug) return;
      cur.ver = r.ver; cur.status = r.status; cur.saved = sent;
      var row = menus.find(function (x) { return x.slug === slug; });
      if (row) { row.status = r.status; row.title = cur.data.title; row.data = clone(cur.data); }
      renderMenus();
      if (!info || !info.pdf) { setStatus("Opgeslagen en op de site. (Pdf maken staat op de server nog niet aan.)", "ok"); return; }
      return makePdf(slug, true);
    }).catch(function (e) {
      if (e.status === 409) {
        setStatus(e.message, "err", { label: "Wat nu?", run: conflict });
        conflict();
      } else setStatus("Niet opgeslagen: " + e.message, "err", { label: "Opnieuw proberen", run: function () { save(force); } });
    }).then(function () {
      saving = false; updateButtons();
      var ed = ED.querySelector(".kaart-title + .tiny");
      if (ed && cur) ed.textContent = ed.textContent.replace(/^[^·]+/, statusText(cur.status) + " ");
    });
  }

  function makePdf(slug, afterSave) {
    setStatus((afterSave ? "Opgeslagen. " : "") + "Pdf maken voor de site… (duurt even)", "busy");
    return api("POST", "/items/" + TYPE + "/" + encodeURIComponent(slug) + "/pdf").then(function (r) {
      if (cur && cur.slug === slug) {
        cur.ver = r.ver || cur.ver;
        if (r.status) cur.status = r.status;
        if (r.file && r.file.url) cur.pdf = r.file.url;
      }
      setStatus("Klaar: opgeslagen en de pdf staat op de site.", "ok", cur && cur.pdf ? { label: "Pdf bekijken", run: function () { native.open(absUrl(cur.pdf)); } } : null);
    }, function (e) {
      setStatus((afterSave ? "Opgeslagen en op de site, maar de pdf lukte niet: " : "Pdf lukte niet: ") + e.message, "err", { label: "Pdf opnieuw maken", run: function () { saving = true; updateButtons(); makePdf(slug, false).then(function () { saving = false; updateButtons(); }); } });
    });
  }
  function absUrl(u) { return /^https?:/.test(u) ? u : login.site.replace(/\/+$/, "") + u; }

  function conflict() {
    ask("Iemand anders heeft deze kaart gewijzigd", "<p>Sinds je de kaart opende is hij ergens anders opgeslagen (in het beheer of in deze app op een andere computer).</p><p>Kies wat je wilt doen:</p>",
      [{ label: "Annuleren", value: "no" }, { label: "Hun versie ophalen", value: "load" }, { label: "Mijn versie bewaren", value: "mine", cls: "primary" }]).then(function (a) {
      if (a.value === "mine") save(true);
      if (a.value === "load") {
        api("GET", "/items/" + TYPE + "/" + encodeURIComponent(cur.slug)).then(function (m) { open(m); setStatus("De nieuwste versie is opgehaald.", "ok"); }).catch(function (e) { setStatus(e.message, "err"); });
      }
    });
  }

  $("save").addEventListener("click", function () { save(false); });

  // ---------------------------------------------------------------- new / delete
  $("new-menu").addEventListener("click", function () {
    leaveOk().then(function (ok) {
      if (!ok) return;
      ask("Nieuwe kaart", '<label class="f">Naam van de kaart<input type="text" name="title" required placeholder="Bijvoorbeeld: Paasmenu 2027"></label>' +
        '<label class="f">Soort kaart<select name="layout">' + LAYOUT.map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + "</option>"; }).join("") + "</select></label>" +
        '<label class="f">Papier<select name="format">' + FORMAT.map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + "</option>"; }).join("") + "</select></label>" +
        '<p class="tiny muted">De kaart komt pas op de site als je op "Opslaan en op de site" klikt en "Tonen op de site" aanzet.</p>',
        [{ label: "Annuleren", value: "no" }, { label: "Maken", value: "yes", cls: "primary", submit: true }]).then(function (a) {
        if (a.value !== "yes") return;
        var title = (a.fields.title || "").trim();
        if (!title) return;
        var slug = slugify(title), base = slug, n = 2;
        while (menus.some(function (m) { return m.slug === slug; })) slug = base + "-" + n++;
        var data = { title: title, sections: [{ title: "", items: [{ name: "" }] }] };
        if (a.fields.layout) data.layout = a.fields.layout;
        if (a.fields.format) data.format = a.fields.format;
        setStatus("Kaart maken…", "busy");
        api("PUT", "/items/" + TYPE + "/" + slug, { data: data, publish: false }).then(function () {
          cur = null;
          return loadMenus().then(function () { return api("GET", "/items/" + TYPE + "/" + slug); });
        }).then(function (m) { open(m); openSecs.kaart = false; setStatus("Kaart gemaakt. Vul de rubrieken en gerechten in.", "ok"); })
          .catch(function (e) { setStatus("Kaart maken lukte niet: " + e.message, "err"); });
      });
    });
  });

  function deleteMenu() {
    ask("Kaart verwijderen?", "<p><b>" + esc(cur.data.title || cur.slug) + "</b> wordt helemaal verwijderd. Hij stond nog niet op de site.</p>",
      [{ label: "Annuleren", value: "no" }, { label: "Verwijderen", value: "yes", cls: "danger" }]).then(function (a) {
      if (a.value !== "yes") return;
      api("DELETE", "/items/" + TYPE + "/" + encodeURIComponent(cur.slug)).then(function () {
        cur = null; renderEditor(); updateButtons(); PV.srcdoc = ""; $("warn").hidden = true; $("pv-info").textContent = "";
        setStatus("Kaart verwijderd.", "ok");
        return loadMenus();
      }).catch(function (e) { setStatus(e.message, "err"); });
    });
  }

  $("reload").addEventListener("click", function () {
    loadMenus().then(function () { setStatus("Lijst ververst.", "ok"); }).catch(function (e) { setStatus(e.message, "err"); });
  });

  // ---------------------------------------------------------------- keys + closing the window
  document.addEventListener("keydown", function (ev) {
    if (!(ev.ctrlKey || ev.metaKey) || $("app").hidden) return;
    var k = ev.key.toLowerCase();
    if (k === "s") { ev.preventDefault(); save(false); }
    if (k === "p") { ev.preventDefault(); doPrint(); }
  });
  if (T && T.window && T.window.getCurrentWindow) {
    var win = T.window.getCurrentWindow();
    win.onCloseRequested(function (ev) {
      if (!dirty()) return;
      ev.preventDefault();
      ask("Niet opgeslagen", "<p>Je hebt wijzigingen die nog niet op de site staan.</p>",
        [{ label: "Terug", value: "stay" }, { label: "Toch afsluiten", value: "quit", cls: "danger" }]).then(function (a) {
        if (a.value === "quit") { cur.saved = snap(cur.data); win.destroy(); }
      });
    });
  }

  // ---------------------------------------------------------------- start
  function start() {
    $("login").hidden = true;
    $("app").hidden = false;
    setStatus("Kaarten ophalen…", "busy");
    Promise.all([loadMenus(), window.TrienMenu ? Promise.resolve() : loadLayout()]).then(function () {
      setStatus("");
      if (!cur && menus.length) choose(menus[0].slug);
      updateButtons();
    }).catch(function (e) {
      if (e.status === 401) showLogin(false, "De sleutel werkt niet meer. Vul een nieuwe in.");
      else setStatus(e.message, "err", { label: "Opnieuw proberen", run: start });
    });
  }

  native.get().then(function (l) {
    if (!l || !l.site || !l.key) { showLogin(false); return; }
    login = l;
    api("GET", "").then(function (j) { info = j; start(); }, function (e) {
      if (e.status === 401) showLogin(false, "De opgeslagen sleutel werkt niet meer. Vul een nieuwe in.");
      else { start(); setStatus(e.message, "err", { label: "Opnieuw proberen", run: function () { location.reload(); } }); }
    });
  }, function (e) { showLogin(false, "Sleutelhanger niet bereikbaar: " + e); });
})();
