/*
 * Wpisywanie wyników głosem: zamiana tego, co rozpoznał telefon
 * („potrójne dwadzieścia, pięć, jeden”, „T20 5 1”, „czterdzieści pięć”),
 * na rzutki albo sumę serii. Czyste funkcje – mikrofon jest w lib/voice.
 *
 * Rozpoznawanie mowy raz zwraca słowa, raz cyfry, a „dwadzieścia, pięć”
 * potrafi skleić w „25”. Dlatego zwracamy wszystkie sensowne odczytania,
 * od najbardziej prawdopodobnego, a ekran pyta, gdy jest ich kilka.
 */

import { DARTS_PER_TURN, dartName, isValidDart, MAX_SCORE_PER_TURN } from "./engine";
import { aimHitFromKey, clockKeys } from "./board";
import type { AimHit, AimTarget } from "../training";

/** Odczytana rzutka: punkty i pole (T20, D8, 5, 25, D25 = bull, 0 = pudło). */
export interface VoiceDart {
  value: number;
  field: string;
}

export interface VoiceDarts {
  darts: VoiceDart[];
  /** Ile liczb trzeba było rozdzielić („25” → 20 + 5); im mniej, tym pewniej. */
  splits: number;
}

/** Sumy serii, których nie da się rzucić trzema rzutkami. */
export const IMPOSSIBLE_SCORES = [163, 166, 169, 172, 173, 175, 176, 178, 179];

export function isPossibleScore(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= MAX_SCORE_PER_TURN && !IMPOSSIBLE_SCORES.includes(n);
}

/* ---------- słownik ---------- */

/** Małe litery, bez polskich znaków, interpunkcja jako osobne słowo „,”. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[,;.!?:/]+/g, " , ")
    .replace(/[-–—+]/g, " , ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Atom liczby: `kind` mówi, z czym może się złączyć („dwadzieścia” + „pięć”). */
type Atom = { value: number; kind: "unit" | "teen" | "ten" | "hundred" | "whole" };

type Token =
  | { t: "num"; atoms: Atom[][] } // możliwe rozkłady na atomy (cyfry „25” = [25] albo [20, 5])
  | { t: "mult"; m: 2 | 3 }
  | { t: "bull" }
  | { t: "outer" }
  | { t: "miss" }
  | { t: "single" } // „pojedyncze” – w grze nic nie zmienia, w Celowaniu = trafione pole celu
  | { t: "sep" };

const UNITS: Record<string, number> = {
  jeden: 1, jedna: 1, jedno: 1, jedynka: 1, jedynke: 1, jedynki: 1,
  dwa: 2, dwie: 2, dwojka: 2, dwojke: 2,
  trzy: 3, trojka: 3, trojke: 3,
  cztery: 4, czworka: 4, czworke: 4,
  piec: 5, piatka: 5, piatke: 5,
  szesc: 6, szostka: 6, szostke: 6,
  siedem: 7, siodemka: 7, siodemke: 7,
  osiem: 8, osemka: 8, osemke: 8,
  dziewiec: 9, dziewiatka: 9, dziewiatke: 9,
};
/** Formy „-ka” („piątka”) to całe pole – nie łączą się z dziesiątkami. */
const WHOLE_FORMS = /(ka|ke|ki)$/;

const TEENS: Record<string, number> = {
  dziesiec: 10, dziesiatka: 10, dziesiatke: 10,
  jedenascie: 11, jedenastka: 11, jedenastke: 11,
  dwanascie: 12, dwunastka: 12, dwunastke: 12,
  trzynascie: 13, trzynastka: 13, trzynastke: 13,
  czternascie: 14, czternastka: 14, czternastke: 14,
  pietnascie: 15, pietnastka: 15, pietnastke: 15,
  szesnascie: 16, szesnastka: 16, szesnastke: 16,
  siedemnascie: 17, siedemnastka: 17, siedemnastke: 17,
  osiemnascie: 18, osiemnastka: 18, osiemnastke: 18,
  dziewietnascie: 19, dziewietnastka: 19, dziewietnastke: 19,
};

const TENS: Record<string, number> = {
  dwadziescia: 20, dwudziestka: 20, dwudziestke: 20, dwudziestki: 20,
  trzydziesci: 30, czterdziesci: 40, piecdziesiat: 50, szescdziesiat: 60,
  siedemdziesiat: 70, osiemdziesiat: 80, dziewiecdziesiat: 90,
};

const HUNDREDS: Record<string, number> = { sto: 100 };

const MULT3 = new Set([
  "potrojne", "potrojna", "potrojny", "potrojnej", "potrojnego", "potrojnie", "potrojnym",
  "triple", "tripel", "tripl", "trypl", "trypel", "tryple", "tripple", "treble", "t",
]);
const MULT2 = new Set([
  "podwojne", "podwojna", "podwojny", "podwojnej", "podwojnego", "podwojnie", "podwojnym",
  "double", "dabl", "dable", "dubel", "dubl", "dobel", "dabel", "debel", "d",
]);
const BULL = new Set(["bull", "bul", "bula", "bulla", "bulls", "bullseye", "byk", "byka", "srodek", "srodka", "bal"]);
const OUTER = new Set(["cwiartka", "cwiartke", "zielone", "zielony", "zielona"]);
const MISS = new Set(["pudlo", "pudla", "pudel", "zero", "nic", "miss", "mis", "aut", "obok", "poza", "out"]);
const SINGLE = new Set(["pojedyncze", "pojedyncza", "pojedynczy", "pojedynczo", "pojedynczej", "single", "singiel", "singla", "singel"]);
const SEPS = new Set([",", "i", "potem", "nastepna", "nastepnie", "dalej", "oraz"]);

function wordAtom(w: string): Atom | null {
  if (w in UNITS) return { value: UNITS[w], kind: WHOLE_FORMS.test(w) ? "whole" : "unit" };
  if (w in TEENS) return { value: TEENS[w], kind: WHOLE_FORMS.test(w) ? "whole" : "teen" };
  if (w in TENS) return { value: TENS[w], kind: WHOLE_FORMS.test(w) ? "whole" : "ten" };
  if (w in HUNDREDS) return { value: HUNDREDS[w], kind: "hundred" };
  return null;
}

/** Cyfry „25” to 25 albo sklejone „20, 5”; „140” to 140 albo 100 + 40. */
function digitAtoms(n: number): Atom[][] {
  const out: Atom[][] = [[{ value: n, kind: "whole" }]];
  if (n > 20 && n < 100 && n % 10 !== 0) out.push([{ value: n - (n % 10), kind: "ten" }, { value: n % 10, kind: "unit" }]);
  return out;
}

/** Tekst → słowa „gramatyki” darta. Nieznane słowa pomijamy (o wyniku i tak decyduje potwierdzenie). */
export function tokenize(text: string): Token[] {
  const words = normalize(text).split(" ").filter(Boolean);
  const tokens: Token[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    // „trzy razy dwadzieścia” / „dwa razy osiem”
    if ((w === "trzy" || w === "dwa") && (next === "razy" || next === "x")) {
      tokens.push({ t: "mult", m: w === "trzy" ? 3 : 2 });
      i++;
      continue;
    }
    // „mały bull”, „pół bulla” = 25
    if ((w === "maly" || w === "pol") && next && BULL.has(next)) {
      tokens.push({ t: "outer" });
      i++;
      continue;
    }
    // „T20”, „d8”, „3x20”, „20x3”
    let m = /^([td])(\d{1,2})$/.exec(w);
    if (m) {
      tokens.push({ t: "mult", m: m[1] === "t" ? 3 : 2 }, { t: "num", atoms: [[{ value: Number(m[2]), kind: "whole" }]] });
      continue;
    }
    m = /^([23])x(\d{1,2})$/.exec(w);
    if (m) {
      tokens.push({ t: "mult", m: Number(m[1]) as 2 | 3 }, { t: "num", atoms: [[{ value: Number(m[2]), kind: "whole" }]] });
      continue;
    }
    const rev = /^(\d{1,2})x([23])$/.exec(w);
    if (rev) {
      tokens.push({ t: "mult", m: Number(rev[2]) as 2 | 3 }, { t: "num", atoms: [[{ value: Number(rev[1]), kind: "whole" }]] });
      continue;
    }
    if (/^\d{1,3}$/.test(w)) {
      tokens.push({ t: "num", atoms: digitAtoms(Number(w)) });
      continue;
    }
    if (SEPS.has(w)) tokens.push({ t: "sep" });
    else if (MULT3.has(w)) tokens.push({ t: "mult", m: 3 });
    else if (MULT2.has(w)) tokens.push({ t: "mult", m: 2 });
    else if (BULL.has(w)) tokens.push({ t: "bull" });
    else if (OUTER.has(w)) tokens.push({ t: "outer" });
    else if (MISS.has(w)) tokens.push({ t: "miss" });
    else if (SINGLE.has(w)) tokens.push({ t: "single" });
    else {
      const a = wordAtom(w);
      // Nieznane słowa („pojedyncze”, „razem”, „yyy”) pomijamy.
      if (a) tokens.push({ t: "num", atoms: [[a]] });
    }
  }
  return tokens;
}

/* ---------- rzutki ---------- */

/** Ciąg atomów liczb bez przerw (np. „dwadzieścia” „pięć” „jeden”). */
type Piece = { t: "atoms"; atoms: Atom[] } | Exclude<Token, { t: "num" }>;

/** Rozkłada tokeny na wszystkie warianty (cyfry „25” mogą być sklejone) i łączy sąsiednie liczby w ciągi. */
function pieceVariants(tokens: Token[]): Piece[][] {
  let variants: Piece[][] = [[]];
  for (const tok of tokens) {
    if (tok.t !== "num") {
      variants = variants.map((v) => [...v, tok]);
      continue;
    }
    const next: Piece[][] = [];
    for (const v of variants) {
      for (const atoms of tok.atoms) {
        const last = v.at(-1);
        if (last && last.t === "atoms") next.push([...v.slice(0, -1), { t: "atoms", atoms: [...last.atoms, ...atoms] }]);
        else next.push([...v, { t: "atoms", atoms }]);
      }
    }
    variants = next.slice(0, 64);
  }
  return variants;
}

/**
 * Wszystkie podziały ciągu atomów na kolejne liczby. Dziesiątka łączy się
 * z jednością („dwadzieścia pięć” = 25), ale można je też rozdzielić (20, 5).
 */
function groupings(atoms: Atom[]): { nums: number[]; splits: number }[] {
  if (atoms.length === 0) return [{ nums: [], splits: 0 }];
  const [a, b] = atoms;
  const out: { nums: number[]; splits: number }[] = [];
  for (const rest of groupings(atoms.slice(1))) out.push({ nums: [a.value, ...rest.nums], splits: rest.splits + (b && a.kind === "ten" && b.kind === "unit" ? 1 : 0) });
  if (b && a.kind === "ten" && b.kind === "unit") {
    for (const rest of groupings(atoms.slice(2))) out.push({ nums: [a.value + b.value, ...rest.nums], splits: rest.splits });
  }
  return out;
}

/** Rzutka z liczby bez mnożnika: pole 1–20, 25, 50 (bull) albo pełne dziesiątki 30/40/60 jako punkty (D15, D20, T20). */
function plainDart(n: number): VoiceDart | null {
  if (n === 0) return { value: 0, field: "0" };
  if (n === 50) return { value: 50, field: "D25" };
  if ((n >= 1 && n <= 20) || n === 25) return { value: n, field: String(n) };
  if ((n === 30 || n === 40 || n === 60) && isValidDart(n)) return { value: n, field: n === 60 ? "T20" : dartName(n) };
  return null;
}

function multDart(n: number, m: 2 | 3): VoiceDart | null {
  if (n >= 1 && n <= 20) return { value: n * m, field: `${m === 3 ? "T" : "D"}${n}` };
  if (n === 25 && m === 2) return { value: 50, field: "D25" };
  return null;
}

function dartsFromPieces(pieces: Piece[], maxDarts: number): VoiceDarts[] {
  const results: VoiceDarts[] = [];
  function walk(i: number, acc: VoiceDart[], splits: number, mult: 2 | 3 | null) {
    if (acc.length > maxDarts || results.length > 200) return;
    if (i === pieces.length) {
      if (mult === null && acc.length > 0) results.push({ darts: acc, splits });
      return;
    }
    const p = pieces[i];
    if (p.t === "sep" || p.t === "single") return walk(i + 1, acc, splits, mult);
    if (p.t === "mult") {
      if (mult !== null) return; // „potrójne podwójne” – bez sensu
      return walk(i + 1, acc, splits, p.m);
    }
    if (p.t === "bull" || p.t === "outer" || p.t === "miss") {
      // Tylko „podwójny bull” ma sens; pudło i 25 bez mnożnika.
      if (mult !== null && !(p.t === "bull" && mult === 2)) return;
      const d = p.t === "bull" ? { value: 50, field: "D25" } : p.t === "outer" ? { value: 25, field: "25" } : { value: 0, field: "0" };
      return walk(i + 1, [...acc, d], splits, null);
    }
    for (const g of groupings(p.atoms)) {
      const darts: VoiceDart[] = [];
      let ok = true;
      g.nums.forEach((n, k) => {
        const d = k === 0 && mult ? multDart(n, mult) : plainDart(n);
        if (!d) ok = false;
        else darts.push(d);
      });
      if (ok) walk(i + 1, [...acc, ...darts], splits + g.splits, null);
    }
  }
  walk(0, [], 0, null);
  return results;
}

const key = (d: VoiceDarts) => d.darts.map((x) => x.field).join(" ");

/**
 * Rzutki z tekstu, od najbardziej prawdopodobnych: najpierw tyle rzutek,
 * ile zostało w serii (`maxDarts`), potem najmniej rozdzielonych liczb.
 */
export function parseDarts(text: string, maxDarts: number = DARTS_PER_TURN): VoiceDarts[] {
  return dartsFromTokens(tokenize(text), maxDarts);
}

function dartsFromTokens(tokens: Token[], maxDarts: number): VoiceDarts[] {
  const seen = new Map<string, VoiceDarts>();
  for (const pieces of pieceVariants(tokens)) {
    for (const r of dartsFromPieces(pieces, maxDarts)) {
      const k = key(r);
      const prev = seen.get(k);
      if (!prev || r.splits < prev.splits) seen.set(k, r);
    }
  }
  return [...seen.values()].sort(
    (a, b) => Number(b.darts.length === maxDarts) - Number(a.darts.length === maxDarts) || a.splits - b.splits || b.darts.length - a.darts.length,
  );
}

/* ---------- suma serii ---------- */

/** Jedna liczba z całego tekstu: „sto czterdzieści”, „45”, „pudło” = 0. null, gdy to nie jedna liczba. */
function wholeNumber(tokens: Token[]): number[] {
  const real = tokens.filter((t) => t.t !== "sep");
  if (real.length === 1 && real[0].t === "miss") return [0];
  if (real.length === 0 || real.some((t) => t.t !== "num")) return [];
  if (tokens.some((t) => t.t === "sep") && real.length > 1) return [];
  const out = new Set<number>();
  for (const pieces of pieceVariants(real)) {
    const p = pieces[0];
    if (pieces.length !== 1 || p.t !== "atoms") continue;
    // setki + dziesiątki + jedności/nastki, każde najwyżej raz i w tej kolejności
    let order = 0;
    let sum = 0;
    let ok = true;
    for (const a of p.atoms) {
      const rank = a.kind === "hundred" ? 1 : a.kind === "ten" ? 2 : a.kind === "unit" || a.kind === "teen" ? 3 : a.kind === "whole" ? (p.atoms.length === 1 ? 3 : 0) : 0;
      if (rank === 0 || rank <= order) ok = false;
      // „sto” + cyfry „40” (rozpoznane jako całość) też się łączy
      order = rank;
      sum += a.value;
    }
    if (!ok && p.atoms.length === 2 && p.atoms[0].kind === "hundred" && p.atoms[1].kind === "whole" && p.atoms[1].value < 100) {
      ok = true;
      sum = 100 + p.atoms[1].value;
    }
    if (ok) out.add(sum);
  }
  return [...out];
}

/**
 * Suma serii z tekstu, od najbardziej prawdopodobnej: najpierw cała fraza
 * jako jedna liczba („czterdzieści pięć” = 45), potem jako rzutki
 * („potrójne dwadzieścia, pięć” = 65). Tylko sumy możliwe do rzucenia.
 */
export function parseScore(text: string): number[] {
  const tokens = tokenize(text);
  const out: number[] = [];
  for (const n of wholeNumber(tokens)) if (isPossibleScore(n) && !out.includes(n)) out.push(n);
  if (tokens.some((t) => t.t === "mult" || t.t === "bull" || t.t === "outer" || t.t === "sep" || t.t === "miss") || out.length === 0) {
    for (const r of parseDarts(text, DARTS_PER_TURN)) {
      const n = r.darts.reduce((a, d) => a + d.value, 0);
      if (isPossibleScore(n) && !out.includes(n)) out.push(n);
    }
  }
  return out;
}

/* ---------- warianty rozpoznania ---------- */

/** Pierwszy wariant rozpoznania, z którego coś wychodzi – i to, co z niego wyszło. */
export function firstMatch<T>(alternatives: string[], parse: (text: string) => T[]): { heard: string; results: T[] } {
  for (const heard of alternatives) {
    const results = parse(heard);
    if (results.length) return { heard, results };
  }
  return { heard: alternatives[0] ?? "", results: [] };
}

/* ---------- potwierdzenie ---------- */

const YES = new Set(["tak", "dobrze", "zapisz", "zapisuj", "ok", "okej", "okay", "zgadza", "jasne", "potwierdzam", "pewnie", "yes", "tag"]);
const NO = new Set(["nie", "powtorz", "zle", "jeszcze", "anuluj"]);

/** „tak” → true, „nie / powtórz” → false, cokolwiek innego → null. */
export function parseConfirm(text: string): boolean | null {
  const words = normalize(text).split(" ");
  const yes = words.some((w) => YES.has(w));
  const no = words.some((w) => NO.has(w));
  if (yes && !no) return true;
  if (no && !yes) return false;
  return null;
}

/* ---------- czytanie na głos ---------- */

const SAY_UNITS = ["zero", "jeden", "dwa", "trzy", "cztery", "pięć", "sześć", "siedem", "osiem", "dziewięć", "dziesięć", "jedenaście", "dwanaście", "trzynaście", "czternaście", "piętnaście", "szesnaście", "siedemnaście", "osiemnaście", "dziewiętnaście"];
const SAY_TENS = ["", "", "dwadzieścia", "trzydzieści", "czterdzieści", "pięćdziesiąt", "sześćdziesiąt", "siedemdziesiąt", "osiemdziesiąt", "dziewięćdziesiąt"];

/** Liczba słownie (0–199) – syntezator czyta cyfry różnie, słowa zawsze tak samo. */
export function numberWords(n: number): string {
  if (n >= 100) return n === 100 ? "sto" : `sto ${numberWords(n - 100)}`;
  if (n < 20) return SAY_UNITS[n];
  return n % 10 ? `${SAY_TENS[Math.floor(n / 10)]} ${SAY_UNITS[n % 10]}` : SAY_TENS[n / 10];
}

/** Rzutka do przeczytania: „potrójne dwadzieścia”, „bull”, „pudło”. */
export function dartWords(field: string): string {
  if (field === "0") return "pudło";
  if (field === "D25") return "bull";
  const m = /^([DT]?)(\d+)$/.exec(field);
  if (!m) return field;
  const n = numberWords(Number(m[2]));
  return m[1] === "T" ? `potrójne ${n}` : m[1] === "D" ? `podwójne ${n}` : n;
}

/* ---------- seria z głosu ---------- */

export interface VoiceSeries {
  /** Rzutki z głosu, które się liczą (po zejściu do 0 albo przekroczeniu dalszych już nie ma). */
  counted: VoiceDart[];
  /** Ile powiedzianych rzutek odpadło (rzucone po końcu serii). */
  dropped: number;
  /** Suma całej serii: rzutki wpisane wcześniej ręcznie + z głosu. */
  total: number;
  /** Ile zostanie graczowi (przy przekroczeniu – tyle co przed serią). */
  left: number;
  bust: boolean;
  finished: boolean;
  /** true: seria zamknięta (3 rzutki, zejście do 0 albo przekroczenie) – zapisujemy; false: czekamy na kolejne rzutki. */
  complete: boolean;
}

/**
 * Co się stanie z serią po dopisaniu rzutek z głosu do rzutek już wpisanych
 * (`pending`), gdy graczowi zostało `remaining` przed serią.
 */
export function planSeries(remaining: number, pending: number[], darts: VoiceDart[]): VoiceSeries {
  let total = pending.reduce((a, b) => a + b, 0);
  const counted: VoiceDart[] = [];
  for (const d of darts) {
    if (pending.length + counted.length >= DARTS_PER_TURN || total >= remaining) break;
    counted.push(d);
    total += d.value;
  }
  const bust = total > remaining;
  const finished = total === remaining;
  return {
    counted,
    dropped: darts.length - counted.length,
    total,
    left: bust ? remaining : remaining - total,
    bust,
    finished,
    complete: bust || finished || pending.length + counted.length >= DARTS_PER_TURN,
  };
}

/** Seria (sumą) z głosu: przekroczenie i zejście do 0 jak w engine. */
export function planScore(remaining: number, score: number): { left: number; bust: boolean; finished: boolean } {
  const bust = score > remaining;
  return { left: bust ? remaining : remaining - score, bust, finished: score === remaining };
}

/* ---------- treningi ---------- */

/**
 * Celowanie: rzutki serii jako trafienia celu (S/D/T/pudło). Oprócz pól
 * („T20, 20, pudło”) wystarczy sam mnożnik: „potrójna, pudło, pojedyncza”
 * (cel jest znany). Inne pole niż cel = pudło. Od najbardziej prawdopodobnych.
 */
export function parseAim(text: string, target: AimTarget, maxDarts: number = DARTS_PER_TURN): AimHit[][] {
  const t = Number(target);
  const tokens: Token[] = [];
  const raw = tokenize(text);
  raw.forEach((tok, i) => {
    const next = raw[i + 1];
    if (tok.t === "single") {
      if (next?.t !== "num") tokens.push({ t: "num", atoms: [[{ value: t, kind: "whole" }]] });
      return;
    }
    tokens.push(tok);
    if (tok.t === "mult" && next?.t !== "num") tokens.push({ t: "num", atoms: [[{ value: t, kind: "whole" }]] });
  });
  const out: AimHit[][] = [];
  for (const r of dartsFromTokens(tokens, maxDarts)) {
    const hits = r.darts.map((d) => aimHitFromKey(target, d.field));
    if (!out.some((o) => o.join() === hits.join())) out.push(hits);
  }
  return out;
}

const HIT_WORDS = new Set(["trafiona", "trafione", "trafiony", "trafilem", "trafil", "trafila", "jest", "tak", "hit", "siedzi", "weszla", "dobra"]);
const MISS_WORDS = new Set(["pudlo", "pudla", "pudel", "nie", "obok", "miss", "mis", "zero", "nic", "aut", "zla"]);

/**
 * Dookoła tarczy: kolejne rzutki jako trafione/pudło – słowami („trafiona,
 * pudło, pudło”) albo polami („pięć, siedemnaście”), liczone od pola `field`
 * (po trafieniu cel przesuwa się dalej). Pusta lista = nie zrozumiano.
 */
export function parseClock(text: string, field: number, last: number, maxDarts: number = DARTS_PER_TURN): boolean[] {
  const words = normalize(text).split(" ").filter((w) => w && w !== ",");
  const said = words.filter((w) => HIT_WORDS.has(w) || MISS_WORDS.has(w)).map((w) => HIT_WORDS.has(w));
  if (said.length && said.length <= maxDarts && said.length === words.filter((w) => !["i", "a", "no", "potem"].includes(w)).length) return said;
  const r = parseDarts(text, maxDarts)[0];
  if (!r) return said.length && said.length <= maxDarts ? said : [];
  const out: boolean[] = [];
  let f = field;
  for (const d of r.darts) {
    const hit = clockKeys(f, last).includes(d.field);
    out.push(hit);
    if (hit) f++;
  }
  return out;
}

/** Kończenie: „udało się / tak” → true, „nie / pudło / nie udało się” → false, inaczej null. */
export function parseCheckoutResult(text: string): boolean | null {
  const words = normalize(text).split(" ");
  if (words.some((w) => w === "nie" || w === "pudlo" || w === "nieudane" || w === "nieudany" || w === "porazka")) return false;
  if (words.some((w) => ["udalo", "udane", "udany", "tak", "jest", "trafione", "trafiona", "zrobione", "skonczone", "skonczylem", "koniec", "dobrze", "zaliczone"].includes(w)))
    return true;
  return null;
}
