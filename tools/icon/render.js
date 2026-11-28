// Renders tools/icon/icon.svg to a 1024 px PNG (then: npx tauri icon tools/icon/icon.png).
const { chromium } = require(process.env.HOME + "/tools/pw/node_modules/playwright");
const fs = require("fs");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  await p.setContent('<style>html,body{margin:0;background:transparent}</style>' + fs.readFileSync(__dirname + "/icon.svg", "utf8"));
  await p.screenshot({ path: __dirname + "/icon.png", omitBackground: true });
  await b.close();
})();
