import { TOURNAMENT_KINDS, type TournamentKind } from "../game/tournament";
import { gameTitle } from "../game/modes";
import type { GameState } from "../game/types";
import { generateVAPIDKeys, sendNotification } from "web-push";
import type { Db } from "./db";
import { recordError } from "./errors";
import { requireProfile } from "./duels";
import { hashToken, UserError } from "./league";

/*
 * Powiadomienia o zaproszeniu do gry (Web Push), także na zablokowany telefon.
 * - Telefon włącza je sam w Opcjach; jeden zapis na urządzenie (push_subs).
 * - Do kogo należy telefon, sprawdzamy dopiero przy wysyłce (devices / duel_devices),
 *   więc przypisanie telefonu innemu graczowi albo usunięcie gracza działa od razu.
 * - Klucze serwera (VAPID) powstają same przy pierwszym użyciu i zostają w bazie.
 *   Ich zmiana unieważnia wszystkie zapisy telefonów.
 */

export interface PushMessage {
  title: string;
  body: string;
  /** Ekran otwierany po dotknięciu. */
  url: string;
  /** Nowe powiadomienie z tym samym tagiem zastępuje poprzednie. */
  tag: string;
  /** Jak długo ma sens dostarczać je telefonowi bez zasięgu. */
  ttlSeconds: number;
}

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export type PushKind = "gala" | "gra" | "1na1" | "turniej";
/** ok = usługa powiadomień (Apple, Google) przyjęła wiadomość; gone = telefon już wypisany. */
export type PushStatus = "ok" | "failed" | "gone";
export const PUSH_LOG_KEEP_DAYS = 90;

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

/** Wysyłka jednej wiadomości; błąd z `statusCode` 404/410 = telefon wypisany. Podmieniana w testach. */
export type PushSender = (sub: PushSub, msg: PushMessage, keys: VapidKeys) => Promise<unknown>;

/** Kontakt wymagany przez Apple i Google w podpisie wiadomości: adres aplikacji. */
const SUBJECT = "https://dart-orcin.vercel.app";

const sendWebPush: PushSender = (sub, { ttlSeconds, ...payload }, keys) =>
  sendNotification(sub, JSON.stringify(payload), {
    vapidDetails: { subject: SUBJECT, ...keys },
    TTL: ttlSeconds,
    urgency: "high",
    timeout: 8000,
  });

async function vapidKeys(db: Db): Promise<VapidKeys> {
  const read = async () =>
    (await db.query(`select public_key as "publicKey", private_key as "privateKey" from push_keys where id = 1`)).rows[0] as
      | VapidKeys
      | undefined;
  const existing = await read();
  if (existing) return existing;
  const fresh = generateVAPIDKeys();
  // Dwa telefony naraz: wygrywa pierwszy zapis, drugi go odczyta.
  await db.query("insert into push_keys (id, public_key, private_key) values (1, $1, $2) on conflict (id) do nothing", [
    fresh.publicKey,
    fresh.privateKey,
  ]);
  return (await read())!;
}

/** Klucz publiczny, którym telefon zapisuje się na powiadomienia. */
export async function pushPublicKey(db: Db): Promise<string> {
  return (await vapidKeys(db)).publicKey;
}

/**
 * Tylko prawdziwe serwery powiadomień (Google, Apple, Mozilla, Microsoft) – adres podaje
 * telefon, a serwer wysyła pod niego żądania.
 */
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

function parseSub(raw: Record<string, unknown>): PushSub {
  const bad = new UserError("Ta przeglądarka nie obsługuje powiadomień.");
  const { endpoint } = raw;
  const { p256dh, auth } = (raw.keys ?? {}) as { p256dh?: unknown; auth?: unknown };
  if (typeof endpoint !== "string" || endpoint.length > 2000 || !URL.canParse(endpoint)) throw bad;
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.port || !PUSH_HOSTS.test(url.hostname)) throw bad;
  if (typeof p256dh !== "string" || !/^[\w-]{87}=?$/.test(p256dh)) throw bad;
  if (typeof auth !== "string" || !/^[\w-]{22}(==)?$/.test(auth)) throw bad;
  return { endpoint, keys: { p256dh, auth } };
}

export async function savePushSub(db: Db, token: string | undefined, raw: Record<string, unknown>) {
  await requireProfile(db, token);
  const sub = parseSub(raw);
  const hash = hashToken(token!);
  // Ten sam telefon po wyczyszczeniu ciasteczek: stary zapis znika, żeby nie dostawał podwójnie.
  await db.query("delete from push_subs where endpoint = $1 and token_hash <> $2", [sub.endpoint, hash]);
  await db.query(
    `insert into push_subs (token_hash, endpoint, p256dh, auth) values ($1, $2, $3, $4)
     on conflict (token_hash) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth`,
    [hash, sub.endpoint, sub.keys.p256dh, sub.keys.auth],
  );
}

export async function removePushSub(db: Db, token: string | undefined) {
  if (token) await db.query("delete from push_subs where token_hash = $1", [hashToken(token)]);
}

/**
 * Wysyła na podane telefony i zapisuje w push_log, komu się udało.
 * Nie rzuca: brak powiadomienia nie może zepsuć zaproszenia.
 */
async function sendTo(
  db: Db,
  tokenHashes: string[],
  msg: PushMessage,
  send: PushSender,
  log: { kind: PushKind; leagueId?: string },
) {
  const { rows } = await db.query(
    `select s.endpoint, s.p256dh, s.auth, d.member_id
       from push_subs s left join devices d on d.token_hash = s.token_hash
      where s.token_hash = any($1)`,
    [tokenHashes],
  );
  const keys = rows.length ? await vapidKeys(db) : undefined;
  const results = await Promise.all(
    rows.map(async (r): Promise<{ memberId: string | null; status: PushStatus }> => {
      const memberId: string | null = r.member_id ?? null;
      try {
        await send({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, msg, keys!);
        return { memberId, status: "ok" };
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // Aplikacja odinstalowana albo zgoda cofnięta – ten zapis już nigdy nie zadziała.
        if (status === 404 || status === 410) {
          await db.query("delete from push_subs where endpoint = $1", [r.endpoint]);
          return { memberId, status: "gone" };
        }
        const reason = status ? `status ${status}` : ((e as { code?: string }).code ?? (e as Error).message);
        await recordError(db, { error: new Error(`Powiadomienie: ${new URL(r.endpoint).hostname}, ${reason}`), source: "push" });
        return { memberId, status: "failed" };
      }
    }),
  );
  // Zaproszenie, na które nie było żadnego telefonu, nie jest warte wpisu; gala jest (raz na sezon).
  if (!results.length && log.kind !== "gala") return;
  try {
    await db.query("insert into push_log (kind, league_id, results) values ($1, $2, $3)", [
      log.kind,
      log.leagueId ?? null,
      JSON.stringify(results),
    ]);
  } catch (e) {
    console.warn("Powiadomienia: nie udało się zapisać wysyłki", e);
  }
}

/** Zaproszenie do gry ligowej – na telefony wskazanych graczy. */
export async function notifyGameInvite(db: Db, gameId: string, memberIds: string[], send: PushSender = sendWebPush) {
  if (!memberIds.length) return;
  const { rows } = await db.query(
    `select g.state, m.name as by_name from live_games g left join members m on m.id = g.lobby->>'by'
      where g.id = $1 and not g.cancelled`,
    [gameId],
  );
  if (!rows[0]) return;
  const { players, settings, mode } = rows[0].state as GameState;
  const { rows: devices } = await db.query("select token_hash from devices where member_id = any($1)", [memberIds]);
  await sendTo(
    db,
    devices.map((d) => d.token_hash),
    {
      title: `🎯 ${rows[0].by_name ?? "Liga"} zaprasza Cię do gry`,
      body: `${gameTitle(mode, settings.target)}: ${players.map((p) => p.name).join(", ")}`,
      url: `/na-zywo/${encodeURIComponent(gameId)}`,
      tag: `gra-${gameId}`,
      ttlSeconds: 30 * 60,
    },
    send,
    { kind: "gra" },
  );
}

/** Koniec sezonu (gala) – na telefony wszystkich aktywnych graczy ligi. Bez nazwisk, żeby nie psuć niespodzianki. */
export async function notifyGala(db: Db, leagueId: string, season: string, label: string, send: PushSender = sendWebPush) {
  const { rows: devices } = await db.query(
    "select d.token_hash from devices d join members m on m.id = d.member_id where m.league_id = $1 and m.active",
    [leagueId],
  );
  await sendTo(
    db,
    devices.map((d) => d.token_hash),
    {
      title: "🥁 Werble… mamy wyniki!",
      body: `${label}: koniec walki. Ktoś otwiera szampana, ktoś szuka wymówek. Sprawdź, kto.`,
      url: "/",
      tag: `gala-${season}`,
      ttlSeconds: 8 * 60 * 60,
    },
    send,
    { kind: "gala", leagueId },
  );
}

/** Zaproszenie do turnieju – na telefony wskazanych graczy. */
export async function notifyTournamentInvite(db: Db, id: string, memberIds: string[], send: PushSender = sendWebPush) {
  const { rows } = await db.query(
    "select t.kind, t.target, m.name as by_name from tournaments t left join members m on m.id = t.created_by where t.id = $1 and t.cancelled_at is null",
    [id],
  );
  if (!rows[0]) return;
  const { rows: devices } = await db.query("select token_hash from devices where member_id = any($1)", [memberIds]);
  await sendTo(
    db,
    devices.map((d) => d.token_hash),
    {
      title: `🏆 ${rows[0].by_name ?? "Liga"} zaprasza Cię do turnieju`,
      body: `${TOURNAMENT_KINDS[rows[0].kind as TournamentKind].name}, mecze do ${rows[0].target}. Potwierdź udział.`,
      url: `/turniej/${encodeURIComponent(id)}`,
      tag: `turniej-${id}`,
      ttlSeconds: 24 * 60 * 60,
    },
    send,
    { kind: "turniej" },
  );
}

/** Zaproszenie 1 na 1 – na telefony rywala (gracza ligi albo gościa). */
export async function notifyDuelInvite(db: Db, duelId: string, send: PushSender = sendWebPush) {
  const { rows } = await db.query(
    `select d.target, d.rival_id, r.member_id, i.name as by_name
       from duels d join duel_profiles i on i.id = d.inviter_id join duel_profiles r on r.id = d.rival_id
      where d.id = $1 and d.status = 'pending'`,
    [duelId],
  );
  const d = rows[0];
  if (!d) return;
  const { rows: devices } = d.member_id
    ? await db.query("select token_hash from devices where member_id = $1", [d.member_id])
    : // Telefon gościa, który dołączył potem do ligi, należy już do gracza ligi.
      await db.query(
        `select token_hash from duel_devices x where profile_id = $1
            and not exists (select 1 from devices y where y.token_hash = x.token_hash)`,
        [d.rival_id],
      );
  await sendTo(
    db,
    devices.map((x) => x.token_hash),
    {
      title: `🎯 ${d.by_name} zaprasza Cię na 1 na 1`,
      body: `Gra do ${d.target}. Zaproszenie jest ważne 10 minut.`,
      url: `/1na1/${duelId}`,
      tag: `1na1-${duelId}`,
      ttlSeconds: 10 * 60,
    },
    send,
    { kind: "1na1" },
  );
}
