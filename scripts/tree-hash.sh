#!/usr/bin/env bash
# Odcisk zawartości repo: zmiany zapisane i niezapisane oraz nowe pliki, bez ignorowanych.
# Taki sam przed commitem i po nim. Nie rusza prawdziwego indeksu gita.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$(git rev-parse --git-path index)" "$tmp/index"
export GIT_INDEX_FILE="$tmp/index"
git add -A >/dev/null 2>&1
git write-tree
