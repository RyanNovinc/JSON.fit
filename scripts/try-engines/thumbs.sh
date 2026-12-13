#!/bin/sh
# Small copies of the meal photos the /try/ page draws small (the wall, the mains picker, the day rows):
# try/th/<stem>.webp, 360 px wide (2x a 150-180 px tile). The full photos stay for the result's hero.
# Needs cwebp (brew install webp). Run by build.sh after meal-index.json; only missing or older thumbs are made.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
SITE=$(cd "$HERE/../.." && pwd)
mkdir -p "$SITE/try/th"
node -e '
const m = require(process.argv[1]); const s = new Set();
for (const [k, v] of Object.entries(m)) { if (k === "__files") { for (const x of Object.values(v)) s.add(x); } else if (v && v.i) s.add(v.i); }
console.log([...s].join("\n"));
' "$SITE/try/meal-index.json" | while read -r stem; do
  src="$SITE/images/meals/$stem.webp"; out="$SITE/try/th/$stem.webp"
  [ -f "$src" ] || continue
  if [ ! -f "$out" ] || [ "$src" -nt "$out" ]; then cwebp -quiet -q 74 -resize 360 0 "$src" -o "$out"; fi
done
echo "try/th: $(ls "$SITE/try/th" | wc -l | tr -d ' ') thumbs, $(du -sh "$SITE/try/th" | cut -f1)"
