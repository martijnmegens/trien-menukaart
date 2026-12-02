# Trien Menukaart

Desktop app (Mac + Windows) in which Trien edits and prints its menus. The data lives in MMCMS
(repo `martijnmegens/headless-server`, collection `menukaarten` of site `trien`); this app is only an editor.

## Status (30 Nov 2026)
Released: v0.1.3 (30 Nov 2026; offline copy of print.js: descriptions stop at the price column), before that v0.1.2. v0.1.4 (2 Dec 2026): "Afdrukken omgekeerd". v0.1.6 (2 Dec 2026; tag v0.1.5 failed: a broken Cargo.lock): preview measures the type size of short menus (print.js fitPages), printing takes that size.
A tag `v*` makes the GitHub release with .dmg/.msi/.exe; a push to main only builds test installers.
First version 0.1.0 (28 Nov 2026):
Tested on MM-LINUX in Chromium against a local MMCMS (seed of the 6 menus): open all 6, edit, drag, add/remove,
save (PUT), 409 conflict dialog, new menu + delete, overflow warning, pdf step (mocked), print (the printed PDF has
exactly the same words at the same positions as the print page). The Rust part passes `cargo check` on Linux
(sysroot with webkit2gtk dev files in `~/tools/tauri-sysroot`, `. env.sh`); the real build runs first on CI.
Not tested yet: the app on a real Mac/Windows (keychain, print dialog, drag in WKWebView/WebView2).

## Layout
- `src/` the app (plain HTML/CSS/JS, no build step): `app.js` editor + API, `vendor/print.js` offline copy of the
  template (`tools/sync-print.sh` refreshes it and the fonts), `fonts/` DM Sans.
- `src-tauri/` the window: `src/lib.rs` = login in the OS keychain (`login_get/set/clear`) + opener plugin.
  CSP in `tauri.conf.json` (scripts only from the app and trien.martijnmegens.com).
- `.github/workflows/build.yml`: push to main = installers as artifacts; tag `v*` = GitHub release.
- `tools/icon/` icon source (`node render.js`, then `npx tauri icon tools/icon/icon.png -o src-tauri/icons`).
- Test in a browser: `cd src && python3 -m http.server 8200`; without Tauri the login is kept in localStorage.

The MMCMS side is live (headless-server a1b4000):
- Write API with app keys: `GET/PUT /v1/trien/app/items/menukaarten/<slug>`, `POST …/<slug>/pdf`, `GET /v1/trien/app`
  (see DESIGN.md "Write API for apps + print pages and PDF" in headless-server). Header `Authorization: Bearer mk_…`.
  The key "trien-menukaart" (Menukaarten only) exists; Martijn has it. Never put a key in this repo.
- The ONE print template: `https://trien.martijnmegens.com/menukaart/print.js` (`TrienMenu.document(data, {fonts})`,
  `pages()`, `css()`, `size()`, `overflow(el)`), source `frontends/trien/menu/print.js` in headless-server. Load it from
  the site at start (bundled copy only as offline fallback), never fork the layout.
- PUT body `{ data, publish, base }`: fields left out keep their value; `base` = the `ver` you loaded (409 = changed by
  someone else). `pdf` endpoint renders the print page with Cloudflare Browser Run and sets the menu's pdf on the site.

## Plan (agreed, built as 0.1.0)
- Tauri 2. First start: site address (`https://martijnmegens.com`) + app key, stored in the OS keychain.
- Left: the menus. Middle: editor (sections > dishes with name, price, description, tip, extras; drag to reorder,
  add/remove; paper A4 / A3 liggend; kind kaart / menu / bestellijst). Right: live preview with print.js and an
  overflow warning ("pagina 2: 14 mm te lang").
- Buttons: **Afdrukken** (print the preview, page size per menu) and **Opslaan en op de site** (PUT with publish:true,
  then POST pdf).
- Installers by GitHub Actions on macOS + Windows runners (.dmg, .msi), unsigned (macOS: right click > Open once;
  Windows: SmartScreen). Apple developer account only if Martijn wants it.
- Dutch UI, plain words; Trien's staff are not technical.
