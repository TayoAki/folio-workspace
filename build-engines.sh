#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p .engines bin
while read -r app rev; do
  src=".engines/$app"
  if [ ! -d "$src/.git" ]; then
    git init "$src"
    git -C "$src" remote add origin "https://github.com/storytold/$app.git"
  fi
  git -C "$src" fetch --depth 1 origin "$rev" </dev/null
  git -C "$src" checkout --detach "$rev"
  (cd "$src" && cargo build --locked --release -p "$app-cli" </dev/null)
  cp "$src/target/release/$app-cli" bin/
done < engines.lock
