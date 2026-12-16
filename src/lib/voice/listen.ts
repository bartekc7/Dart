"use client";

import { useSyncExternalStore } from "react";

/*
 * Mikrofon: rozpoznawanie mowy w przeglądarce (Web Speech API, po polsku).
 * iPhone – Safari/WebKit (webkitSpeechRecognition, rozpoznaje Apple),
 * Android – Chrome (rozpoznaje Google, potrzebny internet). Firefox nie ma.
 *
 * Jeden rozpoznawacz na całą wizytę: Safari pyta o mikrofon przy każdym NOWYM
 * obiekcie rozpoznawania, więc tworzymy go raz i używamy przy każdym
 * przytrzymaniu. Na iPhonie tryb „continuous” bywa zawodny (pierwsza próba
 * działa, kolejne nic nie słyszą) – tam słuchamy krótkimi odcinkami i
 * uruchamiamy rozpoznawanie od nowa, dopóki przycisk jest wciśnięty.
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
export type ListenError = "denied" | "network" | "unsupported" | "early" | "other";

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

type Session = {
  hold: boolean; // przytrzymaj i mów – słucha aż do stop()
  loop: boolean; // WebKit: odcinki uruchamiane od nowa, póki trzymany
  ready: boolean; // mikrofon faktycznie ruszył (po zgodzie)
  stopped: boolean;
  settled: boolean;
  finals: string[][];
  base: number; // przesunięcie wyników bieżącego odcinka
  interim: string;
  fallback?: ReturnType<typeof setTimeout>;
  restart?: ReturnType<typeof setTimeout>;
  onInterim?: (text: string) => void;
  onReady?: () => void;
  onDone: (alternatives: string[]) => void;
  onError: (e: ListenError, detail?: string) => void;
};

let rec: Recognition | null = null;
let running = false; // start() wywołany, onend jeszcze nie przyszedł
let current: Session | null = null; // najnowsze słuchanie
let owner: Session | null = null; // słuchanie, które uruchomiło bieżący start()
let queued: (() => void) | null = null;
let queueTimer: ReturnType<typeof setTimeout> | undefined;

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
    markReady();
  };
  r.onaudiostart = () => {
    emit("audiostart");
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
        if (s) s.finals[s.base + i] = alts;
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
    else if (e.error === "audio-capture") fail(s, "other", e.error);
    // Inne (np. „language-not-supported” w środku odcinka) – onend zakończy tym, co jest.
  };
  r.onend = () => {
    emit("end");
    running = false;
    const s = owner;
    owner = null;
    if (s && !s.settled) {
      if (s.loop && !s.stopped && s.ready) {
        // iPhone: kolejny odcinek, póki przycisk wciśnięty.
        s.base = s.finals.length;
        s.restart = setTimeout(() => {
          if (current === s && !s.settled && !s.stopped) begin(s);
          else if (current === s) finish(s);
        }, 250);
      } else finish(s);
    }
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
  clearTimeout(s.restart);
}

function finish(s: Session) {
  if (s.settled) return;
  settle(s);
  const alts: string[] = [];
  if (s.finals.length) {
    const parts = s.finals.filter(Boolean);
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
  r.continuous = s.hold && !s.loop;
  try {
    r.start();
    running = true;
    owner = s;
    emit("start()", s.loop ? "odcinek" : s.hold ? "ciągłe" : "do ciszy");
  } catch (err) {
    // „already started” – poprzednie słuchanie jeszcze się kończy: przerwij i spróbuj po onend.
    emit("start() odrzucone", String(err));
    try {
      r.abort();
    } catch {}
    later(() => {
      if (current === s && !s.settled) {
        try {
          r.start();
          running = true;
          owner = s;
        } catch (e2) {
          fail(s, "other", String(e2));
        }
      }
    });
  }
}

/** Uruchom po zakończeniu bieżącego słuchania (albo najpóźniej po 1 s). */
function later(fn: () => void) {
  queued = fn;
  clearTimeout(queueTimer);
  queueTimer = setTimeout(() => {
    running = false;
    runQueued();
  }, 1000);
}

/**
 * Słucha po polsku. onDone dostaje warianty rozpoznania (najlepszy pierwszy;
 * pusta lista = nic nie usłyszano). Zawsze kończy się dokładnie jednym
 * wywołaniem onDone albo onError (abort – żadnym). Nowe słuchanie przerywa
 * poprzednie.
 */
export function listen(opts: {
  /** true: słucha aż do stop() (przytrzymaj i mów); false: kończy po ciszy. */
  continuous: boolean;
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
  const s: Session = {
    hold: opts.continuous,
    loop: opts.continuous && isWebKit(),
    ready: false,
    stopped: false,
    settled: false,
    finals: [],
    base: 0,
    interim: "",
    onInterim: opts.onInterim,
    onReady: opts.onReady,
    onDone: opts.onDone,
    onError: opts.onError,
  };
  current = s;
  if (running) {
    try {
      r.abort();
    } catch {}
    later(() => {
      if (current === s && !s.settled) begin(s);
    });
  } else begin(s);

  return {
    stop() {
      if (s.settled || s.stopped) return;
      s.stopped = true;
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
      } else finish(s); // między odcinkami
    },
    abort() {
      if (s.settled) return;
      settle(s);
      if (owner === s && running) {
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
