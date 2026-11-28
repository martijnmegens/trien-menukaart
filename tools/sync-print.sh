#!/bin/sh
# Refresh the offline copy of the print template from headless-server (the app loads the live one from the site).
set -e
HS=${HS:-$HOME/work/headless-server}
cp "$HS/frontends/trien/menu/print.js" src/vendor/print.js
cp "$HS/frontends/trien/fonts/dmsans-regular-webfont.woff2" "$HS/frontends/trien/fonts/dmsans-bold-webfont.woff2" src/fonts/
echo "print.js + fonts copied from $HS"
