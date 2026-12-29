# Dart – licznik punktów

Prosta aplikacja webowa do prowadzenia rozgrywek w darta „do równego” (np. 101).
Projektowana pod telefon: duże przyciski, ciemny motyw, jedna kolumna.

## Uruchomienie lokalnie

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # testy (bez bazy pomija testy serwera)
npm run build   # build produkcyjny
```

Ligi i ranking potrzebują Postgresa w zmiennej `DATABASE_URL` (albo `POSTGRES_URL`).
Tabele zakładają się same przy pierwszym zapytaniu. Testy bazy uruchomisz tak:

```bash
TEST_DATABASE_URL=postgres://... npm test
```

Wszystkie kontrole naraz, tak jak w CI (lint, testy, build): `bash scripts/check.sh`.

## Ligi

- **Załóż ligę**: nazwa ligi + Twoja nazwa. Zakładający zostaje organizatorem.
- **Zaproszenie**: link `/dolacz/KOD` lub kod QR z ekranu „Liga”. Nowy gracz podaje tylko nazwę.
- **Bez kont i haseł**: telefon dostaje losowy identyfikator w ciasteczku, więc przy kolejnym
  wejściu liga otwiera się sama.
- **Nowy telefon**: organizator dotyka gracza i wysyła mu link „Nowy telefon” (działa raz, 48 h).
- Organizator może dodać gracza bez telefonu i przekazać rolę organizatora.
- Gry i ranking są wspólne dla całej ligi. Ranking liczy wszystkie gry bieżącego sezonu (kwartału);
  poprzednie sezony zostają do wglądu.

## Podgląd na żywo

Punkty wpisuje jeden telefon (ten, który rozpoczął grę). Po każdej serii wysyła
stan gry do bazy (`live_games`). Pozostali gracze widzą na starcie baner „Trwa gra”
albo „Twoja kolej!”, a po dotknięciu podgląd `/na-zywo/[id]`. Telefony pytają
serwer co ok. 1,5 s, gdy trwa gra, i co ok. 10 s, gdy nic się nie dzieje (po błędach rzadziej),
i tylko wtedy, gdy ekran jest włączony. Po końcu gry podgląd
pokazuje klasyfikację, a start ranking i „Twoje ostatnie gry”.

W grze ligowej i meczu turniejowym podgląd pokazuje kursy na wygraną (`src/lib/game/odds.ts`).
Telefon pobiera raz wcześniejsze serie ligi (`/api/odds`) i po każdej serii sam dogrywa grę
wiele razy do końca. Poniżej 30 serii w lidze kursów nie ma.

## Pozostałe funkcje

- **Powiadomienia o zaproszeniu** (Opcje › Powiadomienia): Web Push dla gry ligowej i 1 na 1, także na zablokowany telefon.
  Klucze serwera powstają same i są w bazie (`push_keys`). Na iPhonie Dart musi być na ekranie początkowym (iOS 16.4+).
- **1 na 1** (`/1na1`): pojedynki poza ligą, każdy wpisuje rzuty na swoim telefonie. Osobne statystyki, bez wpływu na ranking.
- **Killer i Przetrwanie** (wybór na ekranie „Nowa gra”): gry na eliminację dla 3 i więcej osób. Osobne tabele (`mode_games`), widoczne w historii, bez wpływu na ranking i statystyki.
- **Snajper** (tamże): 5, 7 albo 10 serii w wylosowane pole, to samo dla wszystkich. Pola wynikają z identyfikatora gry, więc nie są nigdzie zapisywane.
- **Wojna drużyn** (tamże): od 4 osób, parzyście. Wylosowane drużyny schodzą wspólnie do zera z 201–501. Składy są w `mode_games.teams`, wynik poza rankingiem.
- **Turkish Tournament** (tamże): 3–20 osób, 10 żyć i wylosowany numer (wynika z identyfikatora gry). Liczący odejmuje życia przyciskami, a nie wpisuje rzutek. Poza rankingiem.
- **Turniej** (tamże): drabinka albo „Każdy z każdym” od 3 osób, jeden naraz w lidze, ekran `/turniej/[id]`. Terminarz wynika z wylosowanej kolejności graczy (`tournaments`) i zapisanych meczów (`mode_games.tournament_id`), więc nie ma osobnego zapisu. Bez wpływu na ranking.
- **Trening solo** (`/trening`): swobodny, Celowanie, Dookoła tarczy, Kończenie. Wyniki widzi tylko gracz.
- **Sezony, statystyki i historia** (`/sezony`, `/statystyki`, `/historia`), karta gracza z formą i osiągnięciami (`/gracz/[id]`).
- **Panel admina** (`/admin`): rejestr zdarzeń, błędy i nieaktywne ligi. Wymaga zmiennej `ADMIN_KEY` (co najmniej 12 znaków), wejście przez `/admin?zaloguj`.

## Struktura

| Ścieżka | Co tam jest |
| --- | --- |
| `src/app/` | Ekrany (Next.js App Router): start `/`, gra `/gra`, liga `/liga`, dołączanie `/dolacz/[kod]`, nowy telefon `/przypisz/[token]`, API w `src/app/api/` |
| `src/components/league/` | Ekrany ligi: zakładanie, dołączanie, panel organizatora |
| `src/lib/server/` | Baza (schemat, zapytania) i logika ligi po stronie serwera |
| `src/components/game/` | Ekrany gry: ustawienia, rozgrywka z klawiaturą, klasyfikacja |
| `src/components/live/`, `duel/`, `training/`, `admin/` | Podgląd na żywo, 1 na 1, treningi, panel admina |
| `src/components/ui/` | Wspólne elementy UI (przyciski, nagłówek) |
| `src/lib/game/` | Logika gry niezależna od UI: kolejka, „zostało X”, przekroczenie = seria się nie liczy, gra do ostatniego miejsca, historia i ranking |

Logika w `src/lib/game` nie zależy od Reacta ani bazy, więc używają
jej i ekrany, i serwer.

## Wdrożenie na Vercel

1. Wejdź na https://vercel.com/new i zaimportuj repozytorium `bartekc7/Dart`.
2. Vercel sam rozpozna Next.js, nie trzeba nic zmieniać. Kliknij **Deploy**.
3. Każdy pull request dostanie własny podgląd, a merge do `main` wdroży wersję produkcyjną.

### Podłączenie bazy (jednorazowo)

1. Vercel → projekt **dart** → zakładka **Storage** → **Create Database** → **Neon** → **Continue**.
2. Wybierz region (np. Frankfurt), zatwierdź i przy pytaniu o projekt zaznacz **dart**
   (wszystkie środowiska). Vercel sam doda `DATABASE_URL`.
3. Zakładka **Deployments** → przy najnowszym wdrożeniu **⋯ → Redeploy**.
