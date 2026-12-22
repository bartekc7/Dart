---
name: verify
description: Jak sprawdzić zmianę w Dart, uruchamiając aplikację jak gracz (lokalny Postgres, dane testowe, Playwright, zrzut z telefonu). Użyj przed zgłoszeniem zmiany widocznej dla gracza.
---

# Sprawdzenie zmiany w działającej aplikacji

Działa w sesji chmurowej ze świeżego klonu, bez ekranu i tylko na danych testowych. Nigdy nie łącz się z bazą produkcyjną.

## 1. Baza i serwer

```bash
bash scripts/check.sh --setup    # tylko zależności i Postgres; pełny check.sh raz, na końcu pracy
su postgres -c "createdb dart_dev" 2>/dev/null || true
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/dart_dev
npm run dev > /tmp/dev.log 2>&1 &
echo $! > /tmp/dev.pid
until curl -s -o /dev/null localhost:3000; do sleep 1; done
```

Tabele zakładają się same przy pierwszym zapytaniu.

## 2. Dane testowe

Liga powstaje przez API; urządzenie to ciasteczko `dart_device`.

```bash
curl -s -c /tmp/jar -H 'content-type: application/json' \
  -d '{"leagueName":"Test","playerName":"Ola"}' localhost:3000/api/leagues
for n in Marek Kuba; do
  curl -s -b /tmp/jar -H 'content-type: application/json' -d "{\"name\":\"$n\"}" localhost:3000/api/members
done
TOKEN=$(tail -1 /tmp/jar | cut -f7)
```

- Gra w toku na telefonie liczącym: wstrzyknij stan w `localStorage` pod `dart:game`.
- Gra na żywo dla podglądu: wstaw wiersz SQL-em do `live_games` (`lobby` null, `startedAt` jako liczba ms).
- Ranking i historia: wstaw SQL-em do `games` (id, league_id, target, turns `'[]'`, finished_at) i `game_results`.
- Okno „Co nowego” zasłania ekran – ustaw w `localStorage` `dart:whatsNewSeen` na id najnowszego wpisu z `src/lib/whatsNew.ts`.

## 3. Przejdź zmienioną część jak gracz

Playwright jest zainstalowany (`require('playwright')`, `chromium.launch()` bez opcji). Skrypt trzymaj poza repo (np. `/tmp`):

```js
const { chromium, devices } = require('playwright');
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['iPhone 13'] });   // przy zmianie wyglądu też 'iPhone SE' i tryb jasny
await ctx.addCookies([{ name: 'dart_device', value: TOKEN, domain: 'localhost', path: '/' }]);
const p = await ctx.newPage();
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto('http://localhost:3000/');
await p.screenshot({ path: '/tmp/po-zmianie.png' });
```

Dla każdej zmiany:

1. Przejdź dokładnie ścieżkę, którą zmieniłeś (dotknięcia, wpisanie serii, wynik).
2. Spróbuj czegoś, co powinno się nie udać (np. przekroczenie celu = bust, akcja organizatora z telefonu zwykłego gracza, pusta nazwa) i sprawdź komunikat.
3. Tylko gdy zmiana dotyczy wyglądu: sprawdź mały ekran (iPhone SE) i oba motywy.
4. Pokaż wynik: zrzut ekranu (do `/mnt/project-files/gra/<temat>/`, jeśli jest dostępny) albo wyjście, plus `errors` z konsoli.

Na koniec zatrzymaj tylko swój serwer: `kill "$(cat /tmp/dev.pid)"`.
