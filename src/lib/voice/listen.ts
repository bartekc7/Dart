"use client";

import { useSyncExternalStore } from "react";

/*
 * Mikrofon: rozpoznawanie mowy w przeglądarce (Web Speech API, po polsku).
 * iPhone – Safari/WebKit (webkitSpeechRecognition, rozpoznaje Apple),
 * Android – Chrome (rozpoznaje Google, potrzebny internet). Firefox nie ma.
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
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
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

/** Powód, dla którego nic nie wyszło (do komunikatu na ekranie). */
export type ListenError = "denied" | "network" | "unsupported" | "other";

export interface ListenHandle {
  /** Koniec mówienia (puszczony przycisk) – wynik przyjdzie w onDone. */
  stop(): void;
  /** Przerwanie bez wyniku. */
  abort(): void;
}

/**
 * Słucha po polsku. onDone dostaje warianty rozpoznania (najlepszy pierwszy;
 * pusta lista = nic nie usłyszano). Zawsze kończy się dokładnie jednym
 * wywołaniem onDone albo onError (abort – żadnym).
 */
export function listen(opts: {
  /** true: słucha aż do stop() (przytrzymaj i mów); false: kończy po ciszy. */
  continuous: boolean;
  onInterim?: (text: string) => void;
  onDone: (alternatives: string[]) => void;
  onError: (e: ListenError, detail?: string) => void;
}): ListenHandle {
  const Ctor = ctor();
  if (!Ctor) {
    opts.onError("unsupported");
    return { stop() {}, abort() {} };
  }
  const r = new Ctor();
  r.lang = "pl-PL";
  r.continuous = opts.continuous;
  r.interimResults = true;
  r.maxAlternatives = 5;

  // Kawałki wypowiedzi (przy dłuższym mówieniu przychodzi ich kilka), każdy z wariantami.
  const finals: string[][] = [];
  let interim = "";
  let settled = false;
  let aborted = false;
  let fallback: ReturnType<typeof setTimeout> | undefined;

  function finish() {
    if (settled) return;
    settled = true;
    clearTimeout(fallback);
    if (aborted) return;
    const alts: string[] = [];
    if (finals.length) {
      const most = Math.max(...finals.map((f) => f.length));
      for (let j = 0; j < most; j++) alts.push(finals.map((f) => f[j] ?? f[0]).join(" ").trim());
    }
    // iPhone potrafi skończyć bez wyniku „final” – bierzemy ostatni podgląd.
    if (!alts.length && interim.trim()) alts.push(interim.trim());
    opts.onDone([...new Set(alts.filter(Boolean))]);
  }

  r.onresult = (e) => {
    let live = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) {
        const alts: string[] = [];
        for (let j = 0; j < res.length; j++) alts.push(res[j].transcript);
        finals[i] = alts;
      } else live += res[0]?.transcript ?? "";
    }
    const heard = [...finals.filter(Boolean).map((f) => f[0]), live].join(" ").replace(/\s+/g, " ").trim();
    if (heard) interim = heard;
    opts.onInterim?.(heard);
  };
  r.onerror = (e) => {
    if (settled) return;
    if (e.error === "aborted") return;
    if (e.error === "no-speech") return finish();
    settled = true;
    clearTimeout(fallback);
    if (aborted) return;
    if (e.error === "not-allowed" || e.error === "service-not-allowed") opts.onError("denied", e.error);
    else if (e.error === "network") opts.onError("network", e.error);
    else opts.onError("other", e.error);
  };
  r.onend = finish;

  try {
    r.start();
  } catch (err) {
    settled = true;
    opts.onError("other", String(err));
  }

  return {
    stop() {
      try {
        r.stop();
      } catch {}
      // Gdyby przeglądarka nie zgłosiła końca – kończymy sami tym, co mamy.
      clearTimeout(fallback);
      fallback = setTimeout(finish, 2500);
    },
    abort() {
      aborted = true;
      clearTimeout(fallback);
      settled = true;
      try {
        r.abort();
      } catch {}
    },
  };
}

const noop = () => () => {};
/** speechSupported() jako hook – na serwerze (i przy hydratacji) false. */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(noop, speechSupported, () => false);
}
