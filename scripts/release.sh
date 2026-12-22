#!/bin/sh
# npm run release   проверяет и собирает игру на этом Mac, ставит тег версии из package.json и выкладывает архивы в GitHub Releases.
set -e
cd "$(dirname "$0")/.."
tag="v$(node -p 'require("./package.json").version')"
[ "$(git branch --show-current)" = main ] || { echo "Релиз выпускается из ветки main"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Сначала закоммить изменения"; exit 1; }
[ -z "$(git ls-remote --tags origin "refs/tags/$tag")" ] || { echo "$tag уже выпущен. Новая версия: npm version patch --no-git-tag-version"; exit 1; }
npm run typecheck
npm test
npm run pack
cp "release/Garage Wars Windows.zip" release/Garage-Wars-Windows.zip
cp "release/Garage Wars macOS.zip" release/Garage-Wars-macOS.zip
# Тег ставим последним: упавшая сборка не оставит после себя пустую версию.
git push origin main
gh release create "$tag" --target "$(git rev-parse HEAD)" --title "$tag" --generate-notes release/Garage-Wars-Windows.zip release/Garage-Wars-macOS.zip
git fetch -q --tags
