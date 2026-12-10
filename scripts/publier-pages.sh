#!/bin/sh
# Publie dist/ sur la branche gh-pages d'un dépôt GitHub (GitHub Pages).
# Usage : sh scripts/publier-pages.sh <url-du-depot.git>
set -e
DEPOT="$1"; [ -n "$DEPOT" ] || { echo "usage : $0 <url du dépôt>"; exit 1; }
npm run build
TMP=$(mktemp -d)
cp -R dist/. "$TMP/"
touch "$TMP/.nojekyll"
cd "$TMP"
git init -q -b gh-pages
git add -A
git commit -qm "Publication Boxe Coach $(date +%F)"
git push -f "$DEPOT" gh-pages
echo "Publié. Active Pages sur la branche gh-pages si ce n'est pas déjà fait."
