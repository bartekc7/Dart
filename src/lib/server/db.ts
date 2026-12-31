import { createHash } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { restoreRemovedResults } from "./repair";

/**
 * Połączenie z Postgresem (Neon na produkcji, lokalny Postgres w testach).
 * Adres bierzemy z DATABASE_URL, który ustawia integracja Neon w Vercelu.
 */
export type Db = Pick<Pool, "query">;

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
}

/**
 * Adres z Neon ma `sslmode=require`. Biblioteka pg i tak traktuje go jak
 * `verify-full` (pełne sprawdzanie certyfikatu), ale przy każdym starcie wypisuje
 * długie ostrzeżenie, które zaśmieca listę błędów w Vercelu. Wpisujemy więc
 * `verify-full` jawnie – połączenie działa dokładnie tak samo, bez ostrzeżenia.
 */
export function connectionUrl(url: string): string {
  try {
    const u = new URL(url);
    const mode = u.searchParams.get("sslmode");
    if (mode === "prefer" || mode === "require" || mode === "verify-ca") {
      u.searchParams.set("sslmode", "verify-full");
      return u.toString();
    }
  } catch {
    // Nietypowy adres – zostawiamy bez zmian.
  }
  return url;
}

export class NoDatabaseError extends Error {
  constructor() {
    super("Baza danych nie jest podłączona (brak DATABASE_URL).");
  }
}

export async function getDb(): Promise<Pool> {
  const url = databaseUrl();
  if (!url) throw new NoDatabaseError();
  if (!pool) pool = new Pool({ connectionString: connectionUrl(url), max: 3 });
  schemaReady ??= ensureSchema(pool).catch((e) => {
    schemaReady = null;
    throw e;
  });
  await schemaReady;
  return pool;
}

/** Tabele tworzą się same przy pierwszym zapytaniu – nie trzeba nic uruchamiać ręcznie. */
export const SCHEMA = `
create table if not exists leagues (
  id text primary key,
  name text not null,
  join_code text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists members (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  name text not null,
  is_organizer boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists members_league_name on members (league_id, lower(name));
create table if not exists devices (
  token_hash text primary key,
  member_id text not null references members(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists claim_tokens (
  token text primary key,
  member_id text not null references members(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);
create table if not exists games (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  target integer not null,
  turns jsonb not null,
  created_by text references members(id) on delete set null,
  finished_at timestamptz not null default now()
);
create index if not exists games_league_finished on games (league_id, finished_at desc);
create table if not exists game_results (
  game_id text not null references games(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  place integer not null,
  primary key (game_id, member_id)
);
create table if not exists live_games (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  state jsonb not null,
  scorer_id text references members(id) on delete set null,
  finished boolean not null default false,
  rev bigint not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists live_games_league on live_games (league_id, updated_at desc);
-- Anulowana gra zostaje jako ślad, żeby spóźniony zapis z telefonu liczącego jej nie wskrzesił.
alter table live_games add column if not exists cancelled boolean not null default false;
-- Potwierdzanie udziału: kto zebrał graczy, kto musi potwierdzić, kto potwierdził/odmówił (null = gra sprzed tej zasady).
alter table live_games add column if not exists lobby jsonb;
alter table leagues add column if not exists entry_mode text not null default 'sum';
-- Kolejność rzucania w nowej grze: manual (wybór/losowanie), ranking (jak w F1), reverse (od najsłabszego).
alter table leagues add column if not exists order_mode text not null default 'reverse';
alter table leagues add column if not exists recovery_hash text;
-- Usunięty gracz, który ma rozegrane gry, zostaje nieaktywny: znika z list, a jego wyniki zostają.
alter table members add column if not exists active boolean not null default true;
-- Czas gry: pierwsza rzutka i ostatnia seria (starsze gry: null).
alter table games add column if not exists started_at timestamptz;
alter table games add column if not exists ended_at timestamptz;
-- Treningi solo: osobno od gier ligowych (nie trafiają do rankingu, statystyk ligi ani osiągnięć).
create table if not exists trainings (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  mode text not null,
  variant text not null default '',
  score real not null,
  data jsonb not null,
  started_at timestamptz,
  finished_at timestamptz not null default now()
);
-- Znak gracza: kolor (numer z lib/colors) albo ikonka. Obecni gracze dostają
-- na stałe kolor, który mieli dotąd (wg kolejności dołączenia) – wygląd się nie zmienia.
alter table members add column if not exists color_idx integer;
alter table members add column if not exists icon text;
update members m set color_idx = (select count(*) from members x where x.league_id = m.league_id and (x.created_at, x.id) < (m.created_at, m.id)) % 10
 where m.color_idx is null and m.icon is null;
create unique index if not exists members_league_icon on members (league_id, icon) where icon is not null;
create index if not exists trainings_member on trainings (member_id, finished_at desc);
-- Trening solo w toku: kopia z telefonu, żeby dało się go dokończyć na innym urządzeniu
-- tego samego gracza. Jeden na gracza; nie liczy się nigdzie, dopóki nie trafi do trainings.
create table if not exists training_live (
  member_id text primary key references members(id) on delete cascade,
  league_id text not null references leagues(id) on delete cascade,
  id text not null,
  data jsonb not null,
  rev integer not null,
  updated_at timestamptz not null default now()
);
-- Gry 1 na 1 (towarzyskie, poza ligą). Profil: gracz ligi (member_id) albo gość spoza ligi.
create table if not exists duel_profiles (
  id text primary key,
  member_id text unique references members(id) on delete set null,
  name text not null,
  color_idx integer,
  icon text,
  created_at timestamptz not null default now()
);
-- Telefony gości (gracz ligi jest rozpoznawany przez devices → members).
create table if not exists duel_devices (
  token_hash text primary key,
  profile_id text not null references duel_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists duels (
  id text primary key,
  inviter_id text not null references duel_profiles(id) on delete cascade,
  rival_id text references duel_profiles(id) on delete cascade,
  target integer not null,
  starter text not null,
  status text not null,
  invite_code text unique,
  state jsonb,
  live jsonb,
  rev bigint not null default 0,
  winner_id text,
  rematch_of text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index if not exists duels_inviter on duels (inviter_id, status);
create index if not exists duels_rival on duels (rival_id, status);
create index if not exists duels_open on duels (status) where status in ('pending', 'active');
create index if not exists duels_rematch on duels (rematch_of) where rematch_of is not null;
-- Rejestr zdarzeń dla panelu admina: kto (liga/gracz/gość/telefon), co i kiedy – bez wyników.
-- Bez kluczy obcych, żeby zapis nigdy nie zawiódł; wpisy starsze niż 90 dni są kasowane.
create table if not exists events (
  id bigserial primary key,
  at timestamptz not null default now(),
  type text not null,
  device text,
  member_id text,
  league_id text,
  profile_id text
);
create index if not exists events_at on events (at desc);
create index if not exists events_league_at on events (league_id, at desc);
create index if not exists events_member_at on events (member_id, at desc);
create index if not exists events_device_type on events (device, type, at desc);
delete from events where at < now() - interval '90 days';
-- Opis akcji admina (np. nazwa usuniętej ligi); zwykłe zdarzenia go nie mają.
alter table events add column if not exists detail text;
-- Błędy serwera dla panelu admina: rodzaj, skrócony komunikat i ścieżka bez identyfikatorów.
create table if not exists server_errors (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null,
  message text not null,
  path text,
  method text,
  source text
);
create index if not exists server_errors_at on server_errors (at desc);
-- Szybsze wyszukiwanie po graczu: wyniki gier (karta gracza, „Twoje ostatnie gry”,
-- statystyki) i telefony gracza (lista graczy, usuwanie).
create index if not exists game_results_member on game_results (member_id);
create index if not exists devices_member on devices (member_id);
-- Nazwy sezonów (kwartałów) nadane przez organizatora; bez nazwy – „Sezon IV 2026”.
create table if not exists season_names (
  league_id text not null references leagues(id) on delete cascade,
  season text not null,
  name text not null,
  primary key (league_id, season)
);
-- Gala końca sezonu: komu wysłano już powiadomienie (raz na ligę i sezon).
create table if not exists gala_push (
  league_id text not null references leagues(id) on delete cascade,
  season text not null,
  sent_at timestamptz not null default now(),
  primary key (league_id, season)
);
-- Powiadomienia o zaproszeniach: zapis telefonu (jeden na urządzenie) i klucze serwera.
create table if not exists push_subs (
  token_hash text primary key,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create table if not exists push_keys (
  id integer primary key,
  public_key text not null,
  private_key text not null
);
-- Komu poszły powiadomienia (panel admina): results = [{memberId, status}], 90 dni.
create table if not exists push_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null,
  league_id text,
  results jsonb not null
);
create index if not exists push_log_at on push_log (at desc);
-- Gry na eliminację (Killer, Przetrwanie): osobno od games, bo ranking, statystyki,
-- osiągnięcia i Gracz miesiąca liczą się ze wszystkich gier w games.
create table if not exists mode_games (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  mode text not null,
  turns jsonb not null,
  created_by text references members(id) on delete set null,
  started_at timestamptz,
  ended_at timestamptz,
  finished_at timestamptz not null default now()
);
create index if not exists mode_games_league_finished on mode_games (league_id, finished_at desc);
create table if not exists mode_results (
  game_id text not null references mode_games(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  place integer not null,
  primary key (game_id, member_id)
);
create index if not exists mode_results_member on mode_results (member_id);
-- Snajper: liczba serii; Wojna drużyn: cel punktowy (w grach na eliminację 0).
alter table mode_games add column if not exists target integer not null default 0;
-- Wojna drużyn: nazwy, kolory i składy drużyn.
alter table mode_games add column if not exists teams jsonb;
-- Turnieje. players: wybrani gracze, a od startu wylosowana kolejność, z której wynika cała drabinka.
-- lobby: potwierdzanie udziału (jak w live_games). Mecze są w mode_games, więc nie trafiają do rankingu.
create table if not exists tournaments (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  target integer not null,
  players jsonb not null,
  lobby jsonb not null,
  created_by text references members(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  cancelled_at timestamptz
);
create index if not exists tournaments_league_finished on tournaments (league_id, finished_at desc);
-- Rodzaj turnieju (TournamentKind): drabinka albo każdy z każdym.
alter table tournaments add column if not exists kind text not null default 'bracket';
-- W lidze trwa jeden turniej naraz.
create unique index if not exists tournaments_one_open on tournaments (league_id) where finished_at is null and cancelled_at is null;
-- Mecz turnieju: który turniej i numer meczu w drabince. Jeden wynik na mecz.
alter table mode_games add column if not exists tournament_id text references tournaments(id) on delete cascade;
alter table mode_games add column if not exists match_no integer;
create unique index if not exists mode_games_match on mode_games (tournament_id, match_no) where tournament_id is not null;
-- Wersja schematu: gdy się zgadza, przy starcie nie trzeba nic zakładać ani naprawiać.
create table if not exists schema_meta (
  key text primary key,
  value text not null
);
`;

/**
 * Odcisk schematu (i naprawy). Zmienia się sam przy każdej zmianie SCHEMA albo REPAIR_VERSION,
 * więc nowe tabele i kolumny zawsze zostaną założone – nie trzeba pamiętać o numerze wersji.
 */
const REPAIR_VERSION = "1";
export const SCHEMA_VERSION = createHash("sha256").update(SCHEMA).update(REPAIR_VERSION).digest("hex").slice(0, 16);

/** Czy baza ma już aktualny schemat (dwa szybkie zapytania zamiast kilkudziesięciu poleceń). */
async function schemaIsCurrent(db: Db): Promise<boolean> {
  // Bez błędu „brak tabeli”, bo ten przerwałby transakcję, w której sprawdzamy drugi raz.
  const { rows: meta } = await db.query("select to_regclass('schema_meta') is not null as ok");
  if (!meta[0]?.ok) return false; // pierwsze uruchomienie albo pusta baza – zakładamy wszystko
  const { rows } = await db.query("select value from schema_meta where key = 'schema'");
  return rows[0]?.value === SCHEMA_VERSION;
}

/**
 * Stały klucz blokady doradczej na zakładanie tabel. Kilka świeżo uruchomionych
 * funkcji naraz (aplikacja przy starcie wysyła kilka żądań równolegle) robiło
 * `alter table …` jednocześnie i Postgres zgłaszał „deadlock detected” – telefon
 * pokazywał wtedy „Nie udało się wczytać ligi”. Z blokadą robią to po kolei.
 */
export const SCHEMA_LOCK_KEY = 4_771_501;

/** Błędy, po których to samo zapytanie zwykle udaje się chwilę później. */
const TRANSIENT_CODES = new Set(["40P01", "40001", "55P03", "57P01", "08006", "08003"]);

export function isTransientDbError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && TRANSIENT_CODES.has(code);
}

export async function ensureSchema(db: Pool, delays: number[] = [150, 400, 900]) {
  if (await schemaIsCurrent(db)) return;
  for (let attempt = 0; ; attempt++) {
    try {
      // Zakładanie tabel, naprawa wyników i wpis wersji w jednej transakcji pod blokadą.
      // Naprawa (czyta games/live_games/game_results) poza blokadą ścierała się z `alter table`
      // innej funkcji i Postgres zgłaszał „deadlock detected”.
      await inTransaction(db, async (c) => {
        await c.query(`select pg_advisory_xact_lock(${SCHEMA_LOCK_KEY})`);
        // Ktoś mógł skończyć, kiedy czekaliśmy na blokadę.
        if (await schemaIsCurrent(c)) return;
        await c.query(SCHEMA);
        await restoreRemovedResults(c);
        await c.query(
          `insert into schema_meta (key, value) values ('schema', $1)
           on conflict (key) do update set value = excluded.value`,
          [SCHEMA_VERSION],
        );
      });
      return;
    } catch (e) {
      const wait = delays[attempt];
      if (wait === undefined || !isTransientDbError(e)) throw e;
      await new Promise((r) => setTimeout(r, wait + Math.random() * wait));
    }
  }
}

export async function inTransaction<T>(db: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query("begin");
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
