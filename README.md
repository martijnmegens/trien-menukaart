# Trien Menukaart

Desktop app (Mac + Windows) in which Trien edits and prints its menus. The data lives in MMCMS
(repo `martijnmegens/headless-server`, collection `menukaarten` of site `trien`); this app is only an editor.

## Status (28 Nov 2026)
Empty: the app is still to be built (step 6 of `docs/project/trien-menukaarten.md` in headless-server).
The MMCMS side is live (headless-server a1b4000):
- Write API with app keys: `GET/PUT /v1/trien/app/items/menukaarten/<slug>`, `POST …/<slug>/pdf`, `GET /v1/trien/app`
  (see DESIGN.md "Write API for apps + print pages and PDF" in headless-server). Header `Authorization: Bearer mk_…`.
  The key "trien-menukaart" (Menukaarten only) exists; Martijn has it. Never put a key in this repo.
- The ONE print template: `https://trien.martijnmegens.com/menukaart/print.js` (`TrienMenu.document(data, {fonts})`,
  `pages()`, `css()`, `size()`, `overflow(el)`), source `frontends/trien/menu/print.js` in headless-server. Load it from
  the site at start (bundled copy only as offline fallback), never fork the layout.
- PUT body `{ data, publish, base }`: fields left out keep their value; `base` = the `ver` you loaded (409 = changed by
  someone else). `pdf` endpoint renders the print page with Cloudflare Browser Run and sets the menu's pdf on the site.

## To build (agreed plan)
- Tauri 2. First start: site address (`https://martijnmegens.com`) + app key, stored in the OS keychain.
- Left: the menus. Middle: editor (sections > dishes with name, price, description, tip, extras; drag to reorder,
  add/remove; paper A4 / A3 liggend; kind kaart / menu / bestellijst). Right: live preview with print.js and an
  overflow warning ("pagina 2: 14 mm te lang").
- Buttons: **Afdrukken** (print the preview, page size per menu) and **Opslaan en op de site** (PUT with publish:true,
  then POST pdf).
- Installers by GitHub Actions on macOS + Windows runners (.dmg, .msi), unsigned (macOS: right click > Open once;
  Windows: SmartScreen). Apple developer account only if Martijn wants it.
- Dutch UI, plain words; Trien's staff are not technical.
