// Trien menukaarten: the ONE print template (28 Nov 2026). Data of a `menukaarten` entry in, printable HTML out.
// Used by the print page /menukaart/<slug>/print (frontends/trien/menu/print.php, which Cloudflare Browser Rendering
// turns into the pdf), by tools/trien-menukaarten/gen.js and by the desktop app (live preview of unsaved edits).
// Never copy this layout elsewhere: change it here. Approved style: docs/project/trien-menukaarten.md.
//
//   TrienMenu.document(data, { fonts: { regular: url, bold: url }, invert: true })  -> full HTML document (string)
//   inverted = class "inv" next to "tm" on the wrapper (cream on brown; print page ?invert=1)
//   TrienMenu.css(fonts) / TrienMenu.pages(data)                      -> the parts, to put in an existing page
//   TrienMenu.size(data)                                              -> { width: "210mm", height: "297mm" }
//   TrienMenu.overflow(rootElement)                                   -> ["pagina 2: 14 mm te lang", ...] (browser only)
//   TrienMenu.fitPages(rootElement)                                   -> layout "menu": biggest type that fits (browser, after fonts)
//
// data = { title, print_title, print_sub, format: a4|a3-liggend, layout: kaart|menu|bestellijst, note, price_label,
//          price, footer, sections: [{ title, text, items: [{ name, price, desc, tip, extras: [{ name, price }] }],
//          note, break: nieuwe-kolom|nieuwe-pagina|naast-vorige, style: kader|uitgelicht|paginakop }] }
(function (root) {
  "use strict";
  var LOGO = "M20.709 7.886v2.114c0.738-0.903 1.591-1.578 2.557-2.025 0.966-0.426 2.139-0.662 3.519-0.709v4.525c-1.996 0.156-3.46 0.77-4.392 1.842-0.937 1.089-1.405 2.728-1.405 4.918v12.854h-4.367v-23.519h4.089zM16.62 0v4.228h-5.975v27.177h-4.627v-27.177h-6.019v-4.228h16.62zM34.646 7.861v23.544h-4.367v-23.544h4.367zM34.646 0v5.171h-4.367v-5.171h4.367zM56.297 8.759c1.793 1.089 3.217 2.553 4.272 4.392 1.059 1.84 1.603 3.892 1.633 6.158 0 0.523-0.044 1.274-0.133 2.253h-19.456c0.489 1.979 1.424 3.542 2.804 4.69 1.38 1.135 3.036 1.717 4.968 1.747 1.397 0 2.662-0.344 3.797-1.032 1.131-0.675 2.080-1.665 2.848-2.968h4.411c-0.595 1.641-1.452 3.059-2.57 4.253-1.122 1.198-2.418 2.118-3.886 2.759-1.489 0.646-3.084 0.975-4.785 0.987-2.224-0.029-4.238-0.595-6.044-1.696-1.81-1.105-3.251-2.593-4.323-4.462-1.076-1.869-1.62-3.954-1.633-6.253 0.013-2.329 0.557-4.43 1.633-6.304 1.072-1.882 2.513-3.384 4.323-4.506 1.823-1.101 3.869-1.667 6.139-1.696 2.207 0.029 4.207 0.588 6 1.677zM56.665 14.62c-0.705-1.059-1.616-1.903-2.734-2.532-1.122-0.624-2.35-0.945-3.684-0.962-1.101 0-2.158 0.222-3.171 0.665-1.025 0.447-1.899 1.076-2.62 1.886-0.553 0.599-0.96 1.219-1.221 1.861-0.257 0.646-0.464 1.527-0.62 2.646h15.222c-0.093-1.316-0.483-2.504-1.171-3.563zM79.316 11.905c-0.857-0.426-1.821-0.639-2.892-0.639-1.916 0.013-3.403 0.662-4.462 1.949-1.059 1.291-1.595 3.086-1.607 5.386v12.804h-4.462v-23.519h4.089v2.481c0.785-1.025 1.766-1.8 2.943-2.323 1.169-0.519 2.51-0.778 4.025-0.778 1.962 0.013 3.671 0.418 5.127 1.215 1.473 0.814 2.616 1.941 3.43 3.38 0.81 1.456 1.224 3.158 1.241 5.108v14.437h-4.437v-12.804c0-1.152-0.078-2.127-0.234-2.924-0.152-0.81-0.405-1.483-0.76-2.019-0.473-0.751-1.139-1.335-2-1.753z";
  var FOOT = "Heb je een allergie of dieetwens? Laat het ons weten, we denken graag met je mee.";
  var MARK = '<svg class="mark" viewBox="0 0 44 32" fill="none" stroke="currentColor" stroke-width="4.4" aria-hidden="true"><path d="M19.8 2.1h4.4M6 25.2a16 16 0 0 1 32 0"/><path d="M0 29.8h44"/></svg>';
  var ART = (function () {
    var o = '<svg class="art" viewBox="0 0 640 470" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">';
    [270, 246, 222, 198, 174, 150, 126, 102, 78, 54, 30].forEach(function (r, i) {
      o += '<path d="M' + (320 - r) + ' 400a' + r + ' ' + r + ' 0 0 1 ' + 2 * r + ' 0"' + (i ? ' opacity="' + (1 - i * 0.075).toFixed(2) + '"' : "") + "/>";
    });
    return o + '<rect x="304" y="104" width="32" height="26" rx="3"/><path d="M20 400h600M8 420h624M50 400c0 26 22 50 60 50h420c38 0 60-24 60-50"/></svg>';
  })();

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function str(s) { return typeof s === "string" ? s.trim() : s == null ? "" : String(s).trim(); }
  function lines(s) { return str(s).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean); }
  function arr(a) { return Array.isArray(a) ? a : []; }
  function a3(d) { return d.format === "a3-liggend"; }

  function size(d) { return a3(d || {}) ? { width: "420mm", height: "297mm" } : { width: "210mm", height: "297mm" }; }

  function css(fonts) {
    fonts = fonts || {};
    var ff = function (url, w) { return url ? '@font-face{font-family:"DM Sans";src:url("' + url + '") format("woff2");font-weight:' + w + "}" : ""; };
    return ff(fonts.regular, 400) + ff(fonts.bold, 700) + [
      ":root{--bg:#fff;--panel:#f5f2ef;--line:#d9d4cf;--ink:#111;--mute:#5b5b5b;--acc:#8a6a58}",
      // Inverted (2 Dec 2026, Martijn): <div class="tm inv"> = cream text on Trien brown, brass accents.
      ".tm.inv{--bg:#2e201a;--panel:#3e2e22;--line:#6b5747;--ink:#f8f7f2;--mute:#cdbfb2;--acc:#cfa76a}",
      ".tm.inv .tip{color:#2e201a}",
      ".tm,.tm *{box-sizing:border-box;margin:0;padding:0}",
      ".tm{background:var(--bg);color:var(--ink);font-family:\"DM Sans\",\"Century Gothic\",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
      ".tm .page{position:relative;overflow:hidden;background:var(--bg);display:flex;flex-direction:column;break-after:page;page-break-after:always}",
      ".tm .page:last-child{break-after:auto;page-break-after:auto}",
      ".tm .a4{width:210mm;height:297mm;padding:14mm 16mm 11mm}",
      ".tm .a3l{width:420mm;height:297mm;padding:15mm 18mm 11mm}",
      ".tm .logo{fill:var(--ink);display:block}",
      ".tm .art{position:absolute;z-index:0;pointer-events:none;color:var(--acc);opacity:.1;right:-14%;bottom:7%;width:80%}",
      ".tm .a3l .art{right:-5%;bottom:6%;width:46%}",
      ".tm .page>*:not(.art){position:relative;z-index:1}",
      ".tm .top{display:flex;justify-content:space-between;align-items:flex-end;gap:8mm;padding-bottom:6mm;border-bottom:1px solid var(--line);margin-bottom:7mm}",
      ".tm .brand{display:flex;align-items:flex-end;gap:2.5mm}",
      ".tm .tag{white-space:nowrap;font-weight:700;font-size:8.5pt;letter-spacing:.06em;text-transform:uppercase;padding-bottom:.6mm}",
      ".tm .ttl{text-align:right}",
      ".tm h1{font-size:18pt;white-space:nowrap;font-weight:700;line-height:1.05;letter-spacing:.04em;text-transform:uppercase;display:flex;align-items:baseline;justify-content:flex-end;gap:3mm}",
      ".tm h1 .mark{height:.9em;width:auto;color:var(--acc);flex:none;align-self:baseline}",
      ".tm .sub{color:var(--mute);font-size:10pt;margin-top:1.5mm}",
      ".tm h2{color:var(--acc);font-size:9.5pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;padding-bottom:1.6mm;border-bottom:1px solid var(--line);margin-bottom:2.8mm}",
      ".tm .sec{break-inside:avoid;margin-bottom:6mm}",
      ".tm .it{margin-bottom:2.3mm;break-inside:avoid}",
      ".tm .row,.tm .x{display:flex;justify-content:space-between;align-items:baseline;gap:4mm}",
      ".tm .n{font-weight:700;font-size:10pt;line-height:1.25}",
      ".tm .p{font-weight:700;font-size:10pt;white-space:nowrap;font-variant-numeric:tabular-nums}",
      ".tm .d{color:var(--mute);font-size:8.6pt;line-height:1.35}",
      // A description stops where the price column starts (Martijn, 28 Nov 2026): it never runs under the price.
      ".tm .it:has(>.row>.p)>.d{padding-right:13mm}",
      ".tm .x{color:var(--mute);font-size:8.6pt;padding-left:3mm}.tm .x .p{font-size:8.6pt;color:var(--mute)}",
      ".tm .tip{display:inline-block;background:var(--acc);color:#fff;font-size:6.6pt;letter-spacing:.08em;text-transform:uppercase;padding:.5mm 1.6mm;border-radius:2px;vertical-align:1px;margin-left:1mm}",
      ".tm .bot{margin-top:auto;display:flex;justify-content:space-between;gap:6mm;color:var(--mute);font-size:8pt;padding-top:4mm;border-top:1px solid var(--line)}",
      ".tm .bot .site{font-weight:700;color:var(--ink);letter-spacing:.04em}",
      ".tm .box{background:var(--panel);border:1px solid var(--line);border-radius:3px;padding:4mm 5mm}",
      ".tm .hl{display:flex;justify-content:space-between;align-items:baseline;border-left:3px solid var(--acc);margin-bottom:6mm}",
      ".tm .kader{margin-bottom:6mm}.tm .kader .small{color:var(--ink)}",
      ".tm .set{flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center}",
      ".tm .course{margin:0 auto 5.5mm;width:100%}",
      ".tm .tight .course{margin-bottom:3.6mm}.tm .tight .dish{margin-bottom:1.2mm}",
      ".tm .course h2{border:0;margin-bottom:1.8mm;padding-bottom:0;display:flex;align-items:center;gap:4mm}",
      ".tm .course h2::before,.tm .course h2::after{content:\"\";flex:1;border-top:1px solid var(--line)}",
      ".tm .dish{margin-bottom:1.8mm}.tm .dish .n{font-size:10.5pt}.tm .dish .d{font-size:9pt}",
      ".tm .sup{color:var(--acc);font-size:9pt}",
      ".tm .note{color:var(--mute);font-style:italic;font-size:8.6pt;margin-top:1mm}",
      ".tm .intro{margin:0 auto 9mm;max-width:130mm}.tm .intro .d{color:var(--ink);font-size:10pt}",
      ".tm .price{display:inline-block;margin:2mm auto 0;padding:2.5mm 7mm;border:1px solid var(--acc);border-radius:3px;font-weight:700;font-size:13pt}",
      ".tm .price small{display:block;color:var(--mute);font-size:8pt;font-weight:400;letter-spacing:.1em;text-transform:uppercase}",
      ".tm .slot{display:inline-block;width:11mm;height:5.2mm;border:1px solid #888;border-radius:2px;background:#fff;vertical-align:-1.4mm;margin-right:2.5mm}",
      ".tm .fld{display:grid;grid-template-columns:1fr 1fr;gap:4mm 8mm;margin-bottom:8mm}",
      ".tm .fld div{display:flex;align-items:flex-end;gap:3mm;font-size:9pt;color:var(--mute)}",
      ".tm .fld div span{flex:1;border-bottom:1px solid #888;height:7mm}",
      ".tm .ord .it .row{justify-content:flex-start}.tm .ord .it .row .p{margin-left:auto}",
      // Order list (2 Dec 2026, Martijn): the description starts under the name (after the box) and stops before the
      // price column (prices there are wider, "€ 19,50 p.p.").
      ".tm .ord .it>.d{padding-left:13.5mm}.tm .ord .it:has(>.row>.p)>.d{padding-right:27mm}",
      ".tm .cols{display:grid;gap:0 11mm;flex:1;align-content:start}",
      ".tm .a4 .cols{gap:0 10mm}",
      ".tm .pair{display:grid;grid-template-columns:1fr 1fr;gap:0 10mm}",
      // Paginakop (14 Dec 2026, Martijn): a heading over the full width; the columns under it start fresh.
      ".tm .pk{font-size:14pt;font-weight:700;line-height:1.1;letter-spacing:.1em;text-transform:uppercase;color:var(--ink);border:0;padding:0;margin:0 0 5mm}",
      ".tm .band+.band .pk{margin-top:3mm}",
      ".tm .band .cols{flex:none}",
      ".tm .band .it{margin-bottom:1.5mm}.tm .band .sec{margin-bottom:5mm}",
      ".tm .small{color:var(--mute);font-size:8.6pt;line-height:1.5}",
      ".tm .sec>.small{margin:-1mm 0 2.5mm}",
      "@page{margin:0}",
    ].join("\n");
  }

  function head(d) {
    var title = str(d.print_title) || str(d.title);
    var sub = str(d.print_sub);
    return '<header class="top"><div class="brand"><svg class="logo" viewBox="0 0 87 32" style="height:11mm" aria-label="Trien"><path d="' + LOGO + '"/></svg><span class="tag">Lunch / Diner / Borrel</span></div>' +
      '<div class="ttl"><h1>' + MARK + esc(title) + "</h1>" + (sub ? '<div class="sub">' + esc(sub) + "</div>" : "") + "</div></header>";
  }
  function foot(d) { return '<footer class="bot"><span>' + esc(str(d.footer) || FOOT) + '</span><span class="site">trien.nl</span></footer>'; }

  // a dish with a price per dish (kaart, bestellijst)
  function item(it, slot) {
    var tip = it.tip ? ' <span class="tip">Tip van de chef</span>' : "";
    var p = str(it.price);
    return '<div class="it"><div class="row"><span class="n">' + (slot ? '<span class="slot"></span>' : "") + esc(str(it.name)) + tip + "</span>" + (p ? '<span class="p">' + esc(p) + "</span>" : "") + "</div>" +
      lines(it.desc).map(function (l) { return '<div class="d">' + esc(l) + "</div>"; }).join("") +
      arr(it.extras).filter(function (x) { return str(x && x.name); }).map(function (x) { return '<div class="x"><span>+ ' + esc(str(x.name)) + '</span><span class="p">' + esc(str(x.price)) + "</span></div>"; }).join("") +
      "</div>";
  }
  function small(s) { var l = lines(s); return l.length ? '<div class="small">' + l.map(esc).join("<br>") + "</div>" : ""; }

  function section(s, d) {
    var items = arr(s.items).filter(function (it) { return it && (str(it.name) || str(it.price)); });
    var h = str(s.title) ? "<h2>" + esc(str(s.title)) + "</h2>" : "";
    var note = str(s.note) ? '<div class="note">' + esc(str(s.note)) + "</div>" : "";
    if (s.style === "uitgelicht") {
      return items.map(function (it) { return '<div class="box hl"><span class="n">' + esc(str(it.name)) + '</span><span class="p">' + esc(str(it.price)) + "</span></div>"; }).join("");
    }
    if (s.style === "kader") {
      return '<div class="box kader">' + h + small(s.text) + items.map(function (it) { return item(it, false); }).join("") + note + "</div>";
    }
    var ord = d.layout === "bestellijst";
    return '<section class="sec' + (ord ? " ord" : "") + '">' + h + small(s.text) + items.map(function (it) { return item(it, ord); }).join("") + note + "</section>";
  }

  // a course of a set menu (centred; a price is a supplement, e.g. "+ 5,00")
  function course(s) {
    var items = arr(s.items).filter(function (it) { return it && str(it.name); });
    return '<section class="course"><h2>' + esc(str(s.title)) + "</h2>" + (lines(s.text).length ? small(s.text) : "") +
      items.map(function (it) {
        var p = str(it.price);
        return '<div class="dish"><div class="n">' + esc(str(it.name)) + (p ? ' <span class="sup">' + esc(p) + "</span>" : "") + "</div>" +
          lines(it.desc).map(function (l) { return '<div class="d">' + esc(l) + "</div>"; }).join("") + "</div>";
      }).join("") + (str(s.note) ? '<div class="note">' + esc(str(s.note)) + "</div>" : "") + "</section>";
  }

  // sections -> pages (break: nieuwe-pagina) -> columns (break: nieuwe-kolom) -> rows (break: naast-vorige = pair)
  // Layout "menu": a short menu gets bigger type (2 Dec 2026, Martijn: "bigger font on this one, but with more rows back
  // to this font"; header and footer always stay the same). fitPages() below MEASURES in the browser (print page,
  // app); this estimate is only the starting size for a caller that doesn't measure. Estimates the height of the page's courses at scale k (mm, from the font sizes and line breaks
  // below) and returns the largest k from 1 to 2.5 (steps of .05) that fills at most 85% of the free height of an A4
  // or A3 page. 1 = the normal size (long menus stay as they were). Sums, not measuring: same result in the print
  // page (pdf), the desktop app and gen.js.
  function fit(list, note, price) {
    var tight = list.length > 5, free = 228;                 // mm between header and footer
    var lineN = 10.5 * 1.25 * 0.3528, lineD = 9 * 1.35 * 0.3528, charW = 9 * 0.5 * 0.3528;
    var rows = function (t, k) { return Math.max(1, Math.ceil(String(t).length * charW * k / 170)); };
    var height = function (k) {
      var mm = 0;
      list.forEach(function (s) {
        mm += 4 + 1.8 + (tight ? 3.6 : 5.5) + lines(s.text).length * lineD + (str(s.note) ? lineD : 0);
        arr(s.items).forEach(function (it) {
          if (!it || !str(it.name)) return;
          mm += rows(str(it.name) + " " + str(it.price), k) * lineN + (tight ? 1.2 : 1.8);
          lines(it.desc).forEach(function (l) { mm += rows(l, k) * lineD; });
        });
      });
      mm += lines(note).length ? lines(note).length * 4.8 + 15 : 0;
      mm += price ? 16 : 0;
      return mm * k;
    };
    for (var k = 2.5; k > 1; k = Math.round((k - 0.05) * 100) / 100) if (height(k) <= free * 0.85) return k;
    return 1;
  }

  // A page is a list of columns; a "paginakop" section starts a band: { head, cols } (heading over the full width,
  // columns under it). A page without one has a single band without head, as before.
  function split(d) {
    var pages = [[[]]];
    arr(d.sections).forEach(function (s, i) {
      if (!s || typeof s !== "object") return;
      var pg = pages[pages.length - 1];
      if (s.break === "nieuwe-pagina" && i > 0) pages.push([[s]]);
      else if (s.break === "nieuwe-kolom" && pg[pg.length - 1].length) pg.push([s]);
      else if (s.style === "paginakop" && pg[pg.length - 1].length) pg.push([s]);
      else pg[pg.length - 1].push(s);
    });
    return pages;
  }
  // columns of one page -> bands: a column starting with a paginakop opens a new band; others join the current one
  function bands(cols) {
    var out = [{ head: null, cols: [] }];
    cols.forEach(function (c) {
      if (c.length && c[0].style === "paginakop") {
        out.push({ head: c[0], cols: [] });
        var rest = c.slice(1);
        if (rest.length) out[out.length - 1].cols.push(rest);
      } else out[out.length - 1].cols.push(c);
    });
    return out.filter(function (b) { return b.head || b.cols.some(function (c) { return c.length; }); });
  }
  function grid(cols, d) {
    var filled = cols.filter(function (c) { return c.length; });
    return filled.length > 1
      ? '<div class="cols" style="grid-template-columns:repeat(' + filled.length + ',1fr)">' + filled.map(function (c) { return "<div>" + column(c, d) + "</div>"; }).join("") + "</div>"
      : column(filled[0] || [], d);
  }
  function column(list, d) {
    var out = "", i = 0;
    while (i < list.length) {
      if (list[i + 1] && list[i + 1].break === "naast-vorige") { out += '<div class="pair">' + section(list[i], d) + section(list[i + 1], d) + "</div>"; i += 2; }
      else { out += section(list[i], d); i += 1; }
    }
    return out;
  }

  function pages(d) {
    d = d || {};
    var cls = a3(d) ? "a3l" : "a4";
    var all = split(d), n = all.length;
    return all.map(function (cols, pi) {
      var body;
      var last = pi === n - 1;
      if (d.layout === "menu") {
        var list = [].concat.apply([], cols);
        var note = pi === 0 && str(d.note) ? '<div class="box intro">' + lines(d.note).map(function (l) { return '<div class="d">' + esc(l) + "</div>"; }).join("") + "</div>" : "";
        var price = last && str(d.price) ? '<div><span class="price">' + (str(d.price_label) ? "<small>" + esc(str(d.price_label)) + "</small>" : "") + esc(str(d.price)) + "</span></div>" : "";
        var k = fit(list, pi === 0 ? d.note : "", last && str(d.price));
        var inner = note + list.map(course).join("") + price;
        body = '<div class="set' + (list.length > 5 ? " tight" : "") + '"><div class="fz" style="zoom:' + k + '">' + inner + "</div></div>";
      } else {
        var intro = "";
        if (pi === 0 && d.layout === "bestellijst") intro = '<div class="box fld"><div>Naam<span></span></div><div>Telefoon<span></span></div><div>Afhaaldatum<span></span></div><div>Bedrag<span></span></div></div>';
        if (pi === 0 && str(d.note)) intro += '<div class="box intro" style="margin:0 0 6mm;max-width:none">' + lines(d.note).map(function (l) { return '<div class="d">' + esc(l) + "</div>"; }).join("") + "</div>";
        var bs = bands(cols);
        body = bs.length === 1 && !bs[0].head
          ? grid(bs[0].cols, d)
          : bs.map(function (b) { return '<div class="band">' + (b.head ? '<h2 class="pk">' + esc(str(b.head.title)) + "</h2>" + small(b.head.text) : "") + grid(b.cols, d) + "</div>"; }).join("");
        body = intro + body;
        if (last && str(d.price)) body += '<div style="text-align:center"><span class="price">' + (str(d.price_label) ? "<small>" + esc(str(d.price_label)) + "</small>" : "") + esc(str(d.price)) + "</span></div>";
      }
      return '<div class="page ' + cls + '">' + ART + head(d) + body + foot(d) + "</div>";
    }).join("");
  }

  function document(d, o) {
    o = o || {};
    var sz = size(d);
    var title = "Trien – " + (str(d && (d.print_title || d.title)) || "menukaart");
    return '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>' + esc(title) + "</title>" +
      "<style>" + css(o.fonts) + "\n@page{size:" + sz.width + " " + sz.height + ";margin:0}html,body{margin:0;background:#fff}</style></head>" +
      '<body><div class="tm' + (o.invert ? " inv" : "") + '">' + pages(d) + "</div></body></html>";
  }

  // Pages whose content runs past the bottom (browser only): shown as a warning in the app.
  // Measured fit for layout "menu" (2 Dec 2026): the largest zoom (1 to 2.5, steps of .05) of the middle
  // block (.fz) whose height is at most 85% of the free space and whose lines fit the width. Header and footer
  // never scale. Call after the fonts have loaded: TrienMenu.fitPages(rootElement).
  // All pages of one card get the same size: the smallest that fits on every page.
  function fitPages(rootEl) {
    var all = [].slice.call((rootEl || root.document).querySelectorAll(".tm .set > .fz")), min = 2.5;
    if (!all.length || !all[0].parentNode.getBoundingClientRect().height) return; // not laid out (hidden): keep the estimate
    all.forEach(function (fz) {
      var room = fz.parentNode.getBoundingClientRect(), best = 1;
      for (var k = 2.5; k >= 1; k = Math.round((k - 0.05) * 100) / 100) {
        fz.style.zoom = k;
        if (fz.getBoundingClientRect().height <= room.height * 0.85 && fz.scrollWidth <= fz.clientWidth + 1) { best = k; break; }
      }
      min = Math.min(min, best);
    });
    all.forEach(function (fz) { fz.style.zoom = min; });
  }

  function overflow(rootEl) {
    var out = [];
    (rootEl || root.document).querySelectorAll(".tm .page").forEach(function (pg, i) {
      var r = pg.getBoundingClientRect(), max = 0;
      pg.querySelectorAll("*").forEach(function (e) { if (!e.closest(".art")) max = Math.max(max, e.getBoundingClientRect().bottom - r.top); });
      var mm = (max - r.height) * 25.4 / 96 / (r.width / pg.offsetWidth || 1);
      if (max > r.height + 1) out.push("pagina " + (i + 1) + ": " + Math.ceil(mm) + " mm te lang");
    });
    return out;
  }

  var api = { css: css, pages: pages, document: document, size: size, overflow: overflow, fitPages: fitPages, esc: esc };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TrienMenu = api;
})(typeof self !== "undefined" ? self : this);
