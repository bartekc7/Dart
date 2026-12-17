"use client";

import { useSyncExternalStore } from "react";
import { say } from "../speech";

/*
 * Mikrofon: rozpoznawanie mowy w przeglądarce (Web Speech API, po polsku).
 * iPhone – Safari/WebKit (webkitSpeechRecognition, rozpoznaje Apple),
 * Android – Chrome (rozpoznaje Google, potrzebny internet). Firefox nie ma.
 *
 * Jeden rozpoznawacz na całą wizytę: Safari pyta o mikrofon przy każdym NOWYM
 * obiekcie rozpoznawania, więc tworzymy go raz i używamy przy każdym
 * przytrzymaniu. Na iPhonie dodatkowo nie wolno przerywać rozpoznawania –
 * patrz niżej („tryb dotknij i mów”).
 */

/* Minimalne typy – nie każda wersja TypeScriptu zna SpeechRecognition. */
interface Alt {
  transcript: string;
}
interface Result {
  isFinal: boolean;
  length: number;
  [i: number]: Alt;
}
interface ResultEvent {
  resultIndex: number;
  results: { length: number; [i: number]: Result };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Czy ta przeglądarka umie rozpoznawać mowę. */
export function speechSupported(): boolean {
  return ctor() !== null;
}

/** iPhone/iPad albo Safari na Macu – rozpoznawanie Apple (WebKit). */
function isWebKit(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iP(hone|ad|od)/.test(ua)) return true;
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true;
  return /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Android|Edg|OPR/.test(ua);
}

/** Powód, dla którego nic nie wyszło (do komunikatu na ekranie). */
export type ListenError = "denied" | "network" | "unsupported" | "early" | "deaf" | "other";

export interface ListenHandle {
  /** Koniec mówienia (puszczony przycisk) – wynik przyjdzie w onDone. */
  stop(): void;
  /** Przerwanie bez wyniku. */
  abort(): void;
}

/* ---------- dziennik zdarzeń (strona testowa) ---------- */

export type VoiceEvent = { at: number; name: string; detail?: string };
const subscribers = new Set<(e: VoiceEvent) => void>();
/** Zdarzenia mikrofonu (start, dźwięk, mowa, koniec, błąd…) – do podglądu na stronie testowej. */
export function onVoiceEvent(cb: (e: VoiceEvent) => void): () => void {
  subscribers.add(cb);
  return () => subscribers.delete(cb);
}
function emit(name: string, detail?: string) {
  const e = { at: Date.now(), name, detail };
  subscribers.forEach((cb) => cb(e));
}

/* ---------- jeden rozpoznawacz na wizytę ---------- */

/*
 * iPhone/iPad (iOS 26.6+, WebKit bug 321436): jeśli sesję rozpoznawania
 * przerwie się stop() albo abort(), każda kolejna jest „głucha” (mikrofon
 * świeci, ale wyników brak) aż do zamknięcia Safari. Działa za to: krótka
 * zapowiedź głosowa, start ~0,4 s po jej końcu, continuous=false i sesja
 * kończona wyłącznie przez samo Safari (po ciszy). Dlatego na WebKit
 * („tryb dotknij i mów”) NIGDY nie przerywamy rozpoznawania – „przerwanie”
 * tylko odłącza wynik, a nowe słuchanie czeka na naturalny koniec poprzedniego.
 */

type Session = {
  hold: boolean; // przytrzymaj i mów – słucha aż do stop() (nie na WebKit)
  ready: boolean; // mikrofon faktycznie ruszył (po zgodzie)
  stopped: boolean;
  settled: boolean;
  finals: string[][];
  interim: string;
  fallback?: ReturnType<typeof setTimeout>;
  onInterim?: (text: string) => void;
  onReady?: () => void;
  onDone: (alternatives: string[]) => void;
  onError: (e: ListenError, detail?: string) => void;
};

let rec: Recognition | null = null;
let running = false; // start() wywołany, onend jeszcze nie przyszedł
let hearing = false; // w bieżącym uruchomieniu mikrofon już ruszył (start/audiostart)
let current: Session | null = null; // najnowsze słuchanie
let owner: Session | null = null; // słuchanie, które uruchomiło bieżący start()
let queued: (() => void) | null = null;
let queueTimer: ReturnType<typeof setTimeout> | undefined;

/** Na tym telefonie nie wolno przerywać rozpoznawania (iPhone/iPad, Safari). */
export function tapMode(): boolean {
  return isWebKit();
}
/** tapMode() jako hook – na serwerze false. */
export function useTapMode(): boolean {
  return useSyncExternalStore(noop, tapMode, () => false);
}

function recognizer(): Recognition | null {
  if (rec) return rec;
  const Ctor = ctor();
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = "pl-PL";
  r.interimResults = true;
  r.maxAlternatives = 5;
  r.onstart = () => {
    emit("start");
    hearing = true;
    markReady();
  };
  r.onaudiostart = () => {
    emit("audiostart");
    hearing = true;
    markReady();
  };
  r.onspeechstart = () => emit("speechstart");
  r.onspeechend = () => emit("speechend");
  r.onresult = (e) => {
    const s = owner;
    let live = "";
    let last = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) {
        const alts: string[] = [];
        for (let j = 0; j < res.length; j++) alts.push(res[j].transcript);
        if (s) s.finals[i] = alts;
        last = alts[0] ?? "";
      } else live += res[0]?.transcript ?? "";
    }
    emit("result", last ? `„${last}”` : live ? `(…) ${live}` : undefined);
    if (!s || s.settled) return;
    const heard = [...s.finals.filter(Boolean).map((f) => f[0]), live].join(" ").replace(/\s+/g, " ").trim();
    if (heard) s.interim = heard;
    s.onInterim?.(heard);
  };
  r.onerror = (e) => {
    emit("error", e.error + (e.message ? `: ${e.message}` : ""));
    const s = owner;
    if (!s || s.settled) return;
    if (e.error === "aborted" || e.error === "no-speech") return; // onend zdecyduje
    if (e.error === "not-allowed" || e.error === "service-not-allowed") fail(s, "denied", e.error);
    else if (e.error === "network") fail(s, "network", e.error);
    else if (e.error === "audio-capture") fail(s, tapMode() ? "deaf" : "other", e.error + (e.message ? `: ${e.message}` : ""));
    // Inne – onend zakończy tym, co jest.
  };
  r.onend = () => {
    emit("end");
    running = false;
    hearing = false;
    const s = owner;
    owner = null;
    if (s && !s.settled) finish(s);
    runQueued();
  };
  rec = r;
  return r;
}

function markReady() {
  const s = owner;
  if (!s || s.ready) return;
  s.ready = true;
  s.onReady?.();
}

function runQueued() {
  clearTimeout(queueTimer);
  const q = queued;
  queued = null;
  q?.();
}

function settle(s: Session) {
  s.settled = true;
  clearTimeout(s.fallback);
}

function finish(s: Session) {
  if (s.settled) return;
  settle(s);
  const alts: string[] = [];
  const parts = s.finals.filter(Boolean);
  if (parts.length) {
    const most = Math.max(...parts.map((f) => f.length));
    for (let j = 0; j < most; j++) alts.push(parts.map((f) => f[j] ?? f[0]).join(" ").replace(/\s+/g, " ").trim());
  }
  // iPhone potrafi skończyć bez wyniku „final” – bierzemy ostatni podgląd.
  if (!alts.length && s.interim.trim()) alts.push(s.interim.trim());
  s.onDone([...new Set(alts.filter(Boolean))]);
}

function fail(s: Session, e: ListenError, detail?: string) {
  if (s.settled) return;
  settle(s);
  s.onError(e, detail);
}

function begin(s: Session) {
  const r = recognizer();
  if (!r) return fail(s, "unsupported");
  if (s.settled) return;
  if (running && tapMode()) return adopt(s);
  if (running) return afterCurrent(s);
  r.continuous = s.hold && !tapMode();
  try {
    r.start();
    running = true;
    owner = s;
    emit("start()", r.continuous ? "ciągłe" : "do ciszy");
  } catch (err) {
    // „already started” – poprzednie słuchanie jeszcze trwa.
    emit("start() odrzucone", String(err));
    running = true;
    afterCurrent(s);
  }
}

/**
 * iPhone: rozpoznawanie jeszcze trwa (np. odłączone wcześniejsze słuchanie,
 * którego nie wolno przerwać) – nowe słuchanie je przejmuje i dostaje to,
 * co teraz zostanie powiedziane. Bez tego wypowiedź trafiała do starego.
 */
function adopt(s: Session) {
  clearTimeout(queueTimer);
  queued = null;
  owner = s;
  emit("przejęte", hearing ? "trwające słuchanie" : "słuchanie w trakcie startu");
  if (hearing) markReady();
}

/**
 * Uruchom `s`, gdy skończy się bieżące słuchanie. Poza iPhonem przerywamy je
 * od razu; na iPhonie czekamy na naturalny koniec (przerwanie ogłusza),
 * a przerywamy dopiero awaryjnie po 15 s.
 */
function afterCurrent(s: Session) {
  const r = recognizer();
  queued = () => {
    if (current === s && !s.settled) begin(s);
  };
  clearTimeout(queueTimer);
  if (!tapMode()) {
    try {
      r?.abort();
    } catch {}
  }
  queueTimer = setTimeout(
    () => {
      emit("koniec awaryjny", "poprzednie słuchanie się nie skończyło");
      try {
        r?.abort();
      } catch {}
      running = false;
      owner = null;
      runQueued();
    },
    tapMode() ? 15000 : 1000,
  );
}

/**
 * Słucha po polsku. onDone dostaje warianty rozpoznania (najlepszy pierwszy;
 * pusta lista = nic nie usłyszano). Zawsze kończy się dokładnie jednym
 * wywołaniem onDone albo onError (abort – żadnym). Nowe słuchanie zastępuje
 * poprzednie.
 */
export function listen(opts: {
  /** true: słucha aż do stop() (przytrzymaj i mów); false: kończy po ciszy. Na iPhonie zawsze po ciszy. */
  continuous: boolean;
  /** iPhone: krótka zapowiedź („Słucham”) czytana przed startem – obejście błędu iOS. */
  prime?: string;
  onInterim?: (text: string) => void;
  /** Mikrofon ruszył (po ewentualnej zgodzie) – można mówić. */
  onReady?: () => void;
  onDone: (alternatives: string[]) => void;
  onError: (e: ListenError, detail?: string) => void;
}): ListenHandle {
  const r = recognizer();
  if (!r) {
    opts.onError("unsupported");
    return { stop() {}, abort() {} };
  }
  const prev = current;
  if (prev && !prev.settled) settle(prev); // po cichu – nowe słuchanie zastępuje stare
  const gentle = tapMode();
  const s: Session = {
    hold: opts.continuous && !gentle,
    ready: false,
    stopped: false,
    settled: false,
    finals: [],
    interim: "",
    onInterim: opts.onInterim,
    onReady: opts.onReady,
    onDone: opts.onDone,
    onError: opts.onError,
  };
  current = s;
  // Zapowiedź tylko, gdy nic nie słucha – inaczej mikrofon usłyszałby „Słucham”.
  if (gentle && opts.prime && !running) {
    emit("zapowiedź", opts.prime);
    say(opts.prime, () => setTimeout(() => begin(s), 400));
  } else begin(s);

  return {
    stop() {
      if (s.settled || s.stopped) return;
      s.stopped = true;
      if (gentle) {
        // iPhone: nie przerywamy – wynik przyjdzie po ciszy; zapas, gdyby nie przyszedł.
        s.fallback = setTimeout(() => finish(s), 10000);
        return;
      }
      if (!s.ready) {
        // Puszczone, zanim mikrofon ruszył (np. palec poszedł do okienka zgody).
        settle(s);
        try {
          if (owner === s && running) r.abort();
        } catch {}
        s.onError("early");
        return;
      }
      if (owner === s && running) {
        try {
          r.stop();
        } catch {}
        // Gdyby przeglądarka nie zgłosiła końca – kończymy sami tym, co mamy.
        s.fallback = setTimeout(() => finish(s), 2500);
      } else finish(s);
    },
    abort() {
      if (s.settled) return;
      settle(s);
      if (!gentle && owner === s && running) {
        try {
          r.abort();
        } catch {}
      }
    },
  };
}

const noop = () => () => {};
/** speechSupported() jako hook – na serwerze (i przy hydratacji) false. */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(noop, speechSupported, () => false);
}

/** Stan zgody na mikrofon (jeśli przeglądarka to mówi) – do strony testowej. */
export async function micPermission(): Promise<string> {
  try {
    const p = await navigator.permissions.query({ name: "microphone" as PermissionName });
    return p.state;
  } catch {
    return "nieznany";
  }
}

/**
 * Prośba o mikrofon „na zapas” (np. przy włączaniu głosu w Opcjach): uruchamia
 * rozpoznawanie i przerywa je, gdy tylko mikrofon ruszy. Okienko zgody
 * wyskakuje wtedy w spokojnym momencie, a nie w trakcie przytrzymania.
 * Wywołuj z dotknięcia (Safari wymaga gestu).
 */
export function warmUpMic(): Promise<"ok" | ListenError> {
  return new Promise((resolve) => {
    let done = false;
    const end = (v: "ok" | ListenError) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(v);
    };
    const h = listen({
      continuous: false,
      onReady: () => {
        h.abort();
        end("ok");
      },
      onDone: () => end("ok"),
      onError: (e) => end(e),
    });
    // Okienko zgody czeka na człowieka – dajemy mu czas.
    const timer = setTimeout(() => {
      h.abort();
      end("other");
    }, 30000);
  });
}
