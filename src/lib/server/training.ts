import {
  addAim, addCheckout, addClock, addFree, CHECKOUT_MAX, CHECKOUT_MIN, CHECKOUT_ROUNDS, isTrainingOver, isTrainingState,
  endFree, FREE_MAX_DARTS, startTraining, trainingScore, trainingVariant, type AimHit, type TrainingRecord, type TrainingState,
} from "../training";
import type { Db } from "./db";
import { UserError, type Me } from "./league";

/** Najwięcej rzutek w Dookoła tarczy, które przyjmiemy (dalej to raczej pomyłka). */
const MAX_CLOCK_DARTS = 500;
/** Trening dłuższy niż tyle nie ma sensownego czasu startu. */
const MAX_TRAINING_MS = 3 * 60 * 60 * 1000;

/** Odtwarza trening od zera (tylko dozwolone ruchy), żeby nie ufać wynikowi z telefonu. */
function replay(raw: unknown, { open = false } = {}): TrainingState {
  if (!isTrainingState(raw)) throw new UserError("Nieprawidłowy trening.");
  let s: TrainingState;
  if (raw.mode === "free") {
    if (raw.darts.length > FREE_MAX_DARTS) throw new UserError("Za dużo rzutek.");
    s = startTraining("free", "20", Math.random, raw.startedAt);
    for (const d of raw.darts) {
      const next = typeof d === "string" ? addFree(s, d) : s;
      if (next === s) throw new UserError("Nieprawidłowa rzutka.");
      s = next;
    }
    if (raw.ended) s = endFree(s);
  } else if (raw.mode === "aim") {
    s = startTraining("aim", raw.target, Math.random, raw.startedAt);
    for (const d of raw.darts) {
      if (!["S", "D", "T", "0"].includes(d as string) || (raw.target === "25" && d === "T"))
        throw new UserError("Nieprawidłowa rzutka.");
      s = addAim(s, d as AimHit);
    }
  } else if (raw.mode === "clock") {
    if (raw.darts.length > MAX_CLOCK_DARTS) throw new UserError("Za dużo rzutek.");
    s = startTraining("clock", "20", Math.random, raw.startedAt);
    for (const d of raw.darts) s = addClock(s, d === true);
  } else {
    const ok =
      raw.targets.length === CHECKOUT_ROUNDS &&
      raw.targets.every((t) => Number.isInteger(t) && t >= CHECKOUT_MIN && t <= CHECKOUT_MAX);
    if (!ok) throw new UserError("Nieprawidłowe końcówki.");
    s = { mode: "checkout", targets: [...raw.targets], results: [], startedAt: raw.startedAt };
    for (const r of raw.results) s = addCheckout(s, r === true);
  }
  if (open && isTrainingOver(s)) throw new UserError("Trening jest już zakończony.");
  if (!open && !isTrainingOver(s)) throw new UserError("Trening nie jest zakończony.");
  return s;
}

/** Zapis zakończonego treningu. Ponowny zapis tego samego id nadpisuje (np. po cofnięciu rzutki). */
export async function saveTraining(db: Db, me: Me, input: { id?: unknown; data?: unknown }): Promise<{ created: boolean }> {
  const id = typeof input.id === "string" ? input.id.slice(0, 64) : "";
  if (!id) throw new UserError("Brak identyfikatora treningu.");
  const s = replay(input.data);
  const now = Date.now();
  const started = now - s.startedAt <= MAX_TRAINING_MS && s.startedAt <= now ? new Date(s.startedAt) : null;
  const { rows } = await db.query("select member_id from trainings where id = $1", [id]);
  if (rows[0] && rows[0].member_id !== me.member.id) throw new UserError("Nie można zapisać tego treningu.", 403);
  await db.query(
    `insert into trainings (id, league_id, member_id, mode, variant, score, data, started_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (id) do update set mode = excluded.mode, variant = excluded.variant,
       score = excluded.score, data = excluded.data, finished_at = now()`,
    [id, me.league.id, me.member.id, s.mode, trainingVariant(s), trainingScore(s), JSON.stringify(s), started],
  );
  // Zakończony trening nie jest już „w toku” – znika też z innych urządzeń.
  await db.query("delete from training_live where member_id = $1 and id = $2", [me.member.id, id]);
  return { created: !rows[0] };
}

/** Treningi gracza (tylko własne – nikt inny ich nie widzi), od najnowszego. */
export async function myTrainings(db: Db, me: Me): Promise<TrainingRecord[]> {
  const { rows } = await db.query(
    `select id, mode, variant, score, data, started_at, finished_at
       from trainings where member_id = $1
      order by finished_at desc limit 500`,
    [me.member.id],
  );
  return rows.map((r) => ({
    id: r.id,
    mode: r.mode,
    variant: r.variant,
    score: Number(r.score),
    data: r.data,
    startedAt: r.started_at ? new Date(r.started_at).getTime() : new Date(r.finished_at).getTime(),
    finishedAt: new Date(r.finished_at).getTime(),
  }));
}

/** Usunięcie własnego treningu. */
export async function deleteTraining(db: Db, me: Me, id: string) {
  await db.query("delete from trainings where id = $1 and member_id = $2", [id, me.member.id]);
}

/* ───────────── Trening w toku (synchronizacja między urządzeniami gracza) ───────────── */

/**
 * Wersja niezakończonego treningu na serwerze. Jeden na gracza – tak jak na telefonie.
 * Nie trafia do historii, rekordów ani statystyk (to robi dopiero saveTraining).
 */
export interface LiveTraining {
  id: string;
  state: TrainingState;
  /** Numer wersji – rośnie przy każdym zapisie, chroni przed nadpisaniem cudzych rzutek. */
  rev: number;
  updatedAt: number;
}

/** Wersja, na której urządzenie oparło swoje zmiany (null = serwer nie miał treningu). */
export type LiveBase = { id: string; rev: number } | null;

function toLive(r: { id: string; data: TrainingState; rev: number; updated_at: Date }): LiveTraining {
  return { id: r.id, state: r.data, rev: Number(r.rev), updatedAt: new Date(r.updated_at).getTime() };
}

export async function getLiveTraining(db: Db, me: Me): Promise<LiveTraining | null> {
  const { rows } = await db.query("select id, data, rev, updated_at from training_live where member_id = $1", [me.member.id]);
  return rows[0] ? toLive(rows[0]) : null;
}

function readBase(raw: unknown): LiveBase {
  if (raw === null || raw === undefined) return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.id !== "string" || !Number.isInteger(b.rev)) throw new UserError("Nieprawidłowa wersja treningu.");
  return { id: b.id, rev: b.rev as number };
}

/**
 * Zapis treningu w toku. Przechodzi tylko, gdy serwer nadal ma wersję `base`, na której
 * urządzenie pracowało – inaczej zwraca aktualną wersję z serwera (konflikt), nic nie nadpisując.
 */
export async function putLiveTraining(
  db: Db,
  me: Me,
  input: { id?: unknown; data?: unknown; base?: unknown },
): Promise<{ ok: true; rev: number } | { ok: false; server: LiveTraining | null }> {
  const id = typeof input.id === "string" ? input.id.slice(0, 64) : "";
  if (!id) throw new UserError("Brak identyfikatora treningu.");
  const s = replay(input.data, { open: true });
  const base = readBase(input.base);
  const data = JSON.stringify(s);
  // Trening o tym id zapisany już jako zakończony należy do gracza – nie wskrzeszamy cudzego id.
  const owner = await db.query("select member_id from trainings where id = $1", [id]);
  if (owner.rows[0] && owner.rows[0].member_id !== me.member.id) throw new UserError("Nie można zapisać tego treningu.", 403);
  const res = base
    ? await db.query(
        `update training_live set id = $2, data = $3, rev = rev + 1, updated_at = now()
          where member_id = $1 and id = $4 and rev = $5 returning rev`,
        [me.member.id, id, data, base.id, base.rev],
      )
    : await db.query(
        `insert into training_live (member_id, league_id, id, data, rev) values ($1, $2, $3, $4, 1)
         on conflict (member_id) do nothing returning rev`,
        [me.member.id, me.league.id, id, data],
      );
  if (res.rows[0]) return { ok: true, rev: Number(res.rows[0].rev) };
  return { ok: false, server: await getLiveTraining(db, me) };
}

/** Przerwanie / odrzucenie treningu: kasuje wersję z serwera (tylko ten trening, nie nowszy z innego urządzenia). */
export async function deleteLiveTraining(db: Db, me: Me, id: string) {
  await db.query("delete from training_live where member_id = $1 and id = $2", [me.member.id, id]);
}
