#!/usr/bin/env bash
# Kontrole, które muszą przejść przed PR: lint, wszystkie testy (także serwerowe
# na prawdziwym Postgresie) i build. Działa na świeżym klonie (Ubuntu), w sesji
# chmurowej i w CI. Uruchamia wszystko, na końcu wypisuje, co nie przeszło.
set -u
cd "$(dirname "$0")/.."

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

step "lint" npm run lint --silent
step "testy" npm test --silent
step "build" npm run build --silent

echo
if [ ${#failed[@]} -eq 0 ]; then
  echo "✓ Wszystkie kontrole przeszły."
  exit 0
fi
echo "✗ Nie przeszło: ${failed[*]}"
exit 1
