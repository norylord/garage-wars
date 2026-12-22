#!/bin/sh
# npm run release   проверяет и собирает игру на этом Mac, ставит тег версии из package.json и выкладывает установщики в GitHub Releases.
set -e
cd "$(dirname "$0")/.."
tag="v$(node -p 'require("./package.json").version')"
[ "$(git branch --show-current)" = main ] || { echo "Релиз выпускается из ветки main"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Сначала закоммить изменения"; exit 1; }
[ -z "$(git ls-remote --tags origin "refs/tags/$tag")" ] || { echo "$tag уже выпущен. Новая версия: npm version patch --no-git-tag-version"; exit 1; }
npm run typecheck
npm test
npm run pack
# Тег ставим последним: упавшая сборка не оставит после себя пустую версию.
git push origin main
gh release create "$tag" --target "$(git rev-parse HEAD)" --title "$tag" --generate-notes release/installers/Garage-Wars-Windows-Setup.exe release/installers/Garage-Wars-macOS.dmg
git fetch -q --tags
