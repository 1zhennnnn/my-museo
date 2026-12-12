#!/bin/zsh
# Build the VIVERSE visitor edition: pack the current museum, build the static
# site, make every path relative, zip it for VIVERSE Studio or `viverse-cli`.
#   scripts/viverse/build.sh            → viverse/my-museo-viverse.zip
set -e
cd "${0:A:h}/../.."
node scripts/viverse/export.mjs "$@" 2>&1 | grep -v -e Warning -e Reparsing -e eliminate -e trace-warnings
rm -rf out-viverse
MUSEO_VIVERSE=1 npx next build --turbopack > viverse/build.log 2>&1 || { tail -20 viverse/build.log; exit 1; }
cp -R viverse/public/. out-viverse/
node scripts/viverse/relativize.mjs out-viverse
rm -f viverse/my-museo-viverse.zip
(cd out-viverse && zip -qr ../viverse/my-museo-viverse.zip .)
du -sh out-viverse viverse/my-museo-viverse.zip
