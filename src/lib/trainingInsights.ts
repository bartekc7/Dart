/**
 * Podsumowanie po treningu: co poszło dobrze, co źle i jak wypada na tle
 * poprzednich treningów tego samego trybu. Liczone tylko z tego, co trening
 * już zapisuje (TrainingState w kolumnie data) – nic nowego w bazie.
 * Kod bez Reacta – testowany w vitest.
 */
import { fieldValue } from "./game/engine";
import {
  CHECKOUT_MAX, CLOCK_LAST, isTrainingOver, type AimHit, type TrainingRecord, type TrainingState,
} from "./training";

/** Ile poprzednich treningów bierzemy do porównania. */
export const COMPARE_LAST = 10;

/* ───────────── Dookoła tarczy ───────────── */

/** Rzutki zużyte na każde pole (indeks 0 = pole 1, indeks 20 = Bull). Tylko pola już trafione. */
export function clockDartsPerField(darts: boolean[]): number[] {
  const out: number[] = [];
  let n = 0;
  for (const hit of darts) {
    n++;
    if (hit) {
      out.push(n);
      n = 0;
    }
  }
  return out.slice(0, CLOCK_LAST);
}

/** Nazwa pola w Dookoła tarczy: 1–20 albo „Bull”. */
export const clockName = (field: number) => (field === CLOCK_LAST ? "Bull" : String(field));

export interface ClockInsight {
  /** Rzutki na pole 1–21 (indeks 0 = pole 1). */
  perField: number[];
  /** Pola trafione pierwszą rzutką. */
  firstTry: number;
  /** Najmniej rzutek i pola z takim wynikiem (rosnąco). */
  fastest: { darts: number; fields: number[] };
  /** Najwięcej rzutek i pola z takim wynikiem (rosnąco). */
  slowest: { darts: number; fields: number[] };
  /** Średnio rzutek na pole w poprzednich treningach (null, gdy brak) – do drugiego widoku tarczy. */
  history: { count: number; perField: number[] } | null;
  /** Pole, które w poprzednich treningach (od 3) zabierało średnio najwięcej rzutek. */
  habitual: { field: number; avg: number } | null;
}

function extremes(perField: number[], pick: (...xs: number[]) => number) {
  const darts = perField.length ? pick(...perField) : 0;
  return { darts, fields: perField.flatMap((d, i) => (d === darts ? [i + 1] : [])) };
}

const finishedClock = (list: TrainingRecord[], exceptId?: string) =>
  list
    .filter((t) => t.id !== exceptId && t.mode === "clock" && t.data?.mode === "clock" && isTrainingOver(t.data))
    .sort((a, b) => a.finishedAt - b.finishedAt)
    .slice(-COMPARE_LAST)
    .map((t) => clockDartsPerField((t.data as Extract<TrainingState, { mode: "clock" }>).darts));

export function clockInsight(darts: boolean[], previous: TrainingRecord[] = [], exceptId?: string): ClockInsight {
  const perField = clockDartsPerField(darts);
  const past = finishedClock(previous, exceptId);
  const history = past.length
    ? {
        count: past.length,
        perField: Array.from({ length: CLOCK_LAST }, (_, i) => past.reduce((n, p) => n + p[i], 0) / past.length),
      }
    : null;
  let habitual: ClockInsight["habitual"] = null;
  if (history && history.count >= 3) {
    const avg = Math.max(...history.perField);
    // Stały kłopot tylko wtedy, gdy pole wyraźnie odstaje (co najmniej 2 rzutki średnio).
    if (avg >= 2) habitual = { field: history.perField.indexOf(avg) + 1, avg };
  }
  return {
    perField,
    firstTry: perField.filter((d) => d === 1).length,
    fastest: extremes(perField, Math.min),
    slowest: extremes(perField, Math.max),
    history,
    habitual,
  };
}

/** Kolor pola na tarczy: 1 = trafione od razu … 5 = 5 i więcej rzutek. */
export function clockBucket(darts: number): 1 | 2 | 3 | 4 | 5 {
  if (darts < 1.5) return 1;
  if (darts < 2.5) return 2;
  if (darts < 3.5) return 3;
  if (darts < 4.5) return 4;
  return 5;
}

/* ───────────── Celowanie ───────────── */

export interface AimInsight {
  single: number;
  double: number;
  triple: number;
  miss: number;
  /** Skuteczność w kolejnych częściach treningu (po 10 rzutek), w procentach. */
  parts: { from: number; to: number; percent: number }[];
  /** Najdłuższa seria trafień z rzędu. */
  bestStreak: number;
  /** Jak zmieniała się skuteczność: rośnie / spada / równo (różnica pierwszej i ostatniej części od 20 pkt %). */
  shape: "up" | "down" | "flat";
}

export function aimInsight(darts: AimHit[]): AimInsight {
  const parts: AimInsight["parts"] = [];
  for (let i = 0; i < darts.length; i += 10) {
    const part = darts.slice(i, i + 10);
    parts.push({ from: i + 1, to: i + part.length, percent: Math.round((part.filter((d) => d !== "0").length / part.length) * 100) });
  }
  let bestStreak = 0;
  let run = 0;
  for (const d of darts) {
    run = d === "0" ? 0 : run + 1;
    bestStreak = Math.max(bestStreak, run);
  }
  const diff = parts.length > 1 ? parts[parts.length - 1].percent - parts[0].percent : 0;
  return {
    single: darts.filter((d) => d === "S").length,
    double: darts.filter((d) => d === "D").length,
    triple: darts.filter((d) => d === "T").length,
    miss: darts.filter((d) => d === "0").length,
    parts,
    bestStreak,
    shape: diff >= 20 ? "up" : diff <= -20 ? "down" : "flat",
  };
}

/* ───────────── Kończenie ───────────── */

/** Przedziały końcówek: łatwe (jedna rzutka), średnie, trudne. */
export const CHECKOUT_RANGES = [
  { from: 2, to: 20, label: "2–20" },
  { from: 21, to: 40, label: "21–40" },
  { from: 41, to: CHECKOUT_MAX, label: `41–${CHECKOUT_MAX}` },
] as const;

export interface CheckoutInsight {
  ranges: { label: string; made: number; total: number }[];
  /** Najwyższa udana końcówka (0, gdy żadna). */
  bestMade: number;
  /** Nieudane końcówki, od najniższej (to te warto poćwiczyć). */
  missed: number[];
}

export function checkoutInsight(targets: number[], results: boolean[]): CheckoutInsight {
  const done = targets.slice(0, results.length);
  return {
    ranges: CHECKOUT_RANGES.map((r) => {
      const idx = done.flatMap((t, i) => (t >= r.from && t <= r.to ? [i] : []));
      return { label: r.label, made: idx.filter((i) => results[i]).length, total: idx.length };
    }),
    bestMade: done.reduce((m, t, i) => (results[i] ? Math.max(m, t) : m), 0),
    missed: done.filter((_, i) => !results[i]).sort((a, b) => a - b),
  };
}

/* ───────────── Swobodny ───────────── */

export interface FreeInsight {
  /** Trafienia w pola (klucze jak „T20”, „5”, „D25”), bez pudeł – do karty trafień. */
  hits: Record<string, number>;
  /** Najczęstsze pola (do 3), od najczęstszego. */
  top: { key: string; n: number }[];
  /** Ulubiony sektor (liczba 1–20 albo 25), czyli suma pojedynczych, double i triple. */
  sector: { n: number; share: number } | null;
  triples: number;
  doubles: number;
  misses: number;
}

export function freeInsight(darts: string[]): FreeInsight {
  const hits: Record<string, number> = {};
  const sectors: Record<string, number> = {};
  let misses = 0;
  for (const d of darts) {
    if (!fieldValue(d)) {
      misses++;
      continue;
    }
    hits[d] = (hits[d] ?? 0) + 1;
    const n = d.replace(/^[DT]/, "");
    sectors[n] = (sectors[n] ?? 0) + 1;
  }
  const top = Object.entries(hits)
    .map(([key, n]) => ({ key, n }))
    .sort((a, b) => b.n - a.n || (fieldValue(b.key) ?? 0) - (fieldValue(a.key) ?? 0))
    .slice(0, 3);
  const best = Object.entries(sectors).sort((a, b) => b[1] - a[1])[0];
  return {
    hits,
    top,
    sector: best && darts.length ? { n: Number(best[0]), share: Math.round((best[1] / darts.length) * 100) } : null,
    triples: darts.filter((d) => d.startsWith("T")).length,
    doubles: darts.filter((d) => d.startsWith("D")).length,
    misses,
  };
}

/* ───────────── Porównanie z poprzednimi ───────────── */

export interface Comparison {
  /** Ile poprzednich treningów (najwyżej COMPARE_LAST). */
  count: number;
  avg: number;
  /** Różnica: ten wynik minus średnia (dodatnia = większa liczba). */
  diff: number;
  better: boolean;
}

/** Wynik tego treningu na tle średniej z poprzednich (tego samego trybu i wariantu). */
export function compareToPrevious(
  list: TrainingRecord[],
  t: { id: string; mode: TrainingRecord["mode"]; variant: string; score: number },
  lowerIsBetter: boolean,
): Comparison | null {
  const prev = list
    .filter((x) => x.id !== t.id && x.mode === t.mode && x.variant === t.variant)
    .sort((a, b) => a.finishedAt - b.finishedAt)
    .slice(-COMPARE_LAST);
  if (!prev.length) return null;
  const avg = prev.reduce((n, x) => n + x.score, 0) / prev.length;
  const diff = t.score - avg;
  return { count: prev.length, avg, diff, better: lowerIsBetter ? diff < 0 : diff > 0 };
}
