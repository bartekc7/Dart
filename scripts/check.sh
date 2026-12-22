#!/usr/bin/env bash
# Kontrole, które muszą przejść przed PR: lint, wszystkie testy (także serwerowe
# na prawdziwym Postgresie) i build. Działa na świeżym klonie (Ubuntu), w sesji
# chmurowej i w CI. Uruchamia wszystko, na końcu wypisuje, co nie przeszło.
# `--setup` tylko instaluje zależności i startuje Postgresa (bez kontroli).
set -u
cd "$(dirname "$0")/.."

# Odcisk sprawdzanego kodu; po udanej kontroli hook Stop nie powtarza jej dla tego samego.
tree=$(bash scripts/tree-hash.sh 2>/dev/null || true)

failed=()
step() {
  local name="$1"; shift
  echo "▶ $name"
  if ! "$@"; then failed+=("$name"); fi
}

# Zależności tylko wtedy, gdy ich brak albo lockfile jest nowszy.
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  step "npm ci" npm ci --no-audit --no-fund
fi

# Testy serwera potrzebują Postgresa. CI podaje TEST_DATABASE_URL, lokalnie
# (sesja chmurowa) uruchamiamy klaster z pakietu, jeśli jest zainstalowany.
if [ -z "${TEST_DATABASE_URL:-}" ] && command -v pg_ctlcluster >/dev/null 2>&1; then
  if ! pg_isready -q -h localhost -p 5432; then
    (service postgresql start || pg_ctlcluster 16 main start) >/dev/null 2>&1
    for _ in $(seq 1 20); do pg_isready -q -h localhost -p 5432 && break; sleep 0.5; done
  fi
  if pg_isready -q -h localhost -p 5432; then
    su postgres -c "psql -qc \"alter user postgres password 'postgres'\"" >/dev/null 2>&1
    su postgres -c "createdb dart_test" >/dev/null 2>&1 || true
    export TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/dart_test
  fi
fi
if [ -z "${TEST_DATABASE_URL:-}" ]; then
  echo "⚠ Brak Postgresa (TEST_DATABASE_URL) – testy serwera zostaną pominięte, CI je uruchomi."
fi

if [ "${1:-}" = "--setup" ]; then
  [ ${#failed[@]} -eq 0 ] || { echo "✗ Nie przeszło: ${failed[*]}"; exit 1; }
  echo "✓ Środowisko gotowe (bez kontroli)."
  exit 0
fi

step "lint" npm run lint --silent
step "testy" npm test --silent
step "build" npm run build --silent

echo
if [ ${#failed[@]} -eq 0 ]; then
  if [ -z "${TEST_DATABASE_URL:-}" ]; then
    echo "⚠ Lint, build i testy bez bazy przeszły, ale TESTY SERWERA POMINIĘTO (brak TEST_DATABASE_URL)."
    exit 0
  fi
  echo "✓ Wszystkie kontrole przeszły."
  if [ -n "$tree" ]; then echo "$tree" > "$(git rev-parse --git-path check-ok)"; fi
  exit 0
fi
echo "✗ Nie przeszło: ${failed[*]}"
exit 1
