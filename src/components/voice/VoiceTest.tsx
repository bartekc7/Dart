"use client";

import { useEffect, useRef, useState } from "react";
import { fieldLabel } from "@/lib/game/engine";
import { firstMatch, parseConfirm, parseDarts, parseScore } from "@/lib/game/voice";
import { listen, micPermission, onVoiceEvent, useSpeechSupported, useTapMode, type ListenHandle, type VoiceEvent } from "@/lib/voice/listen";
import { say } from "@/lib/speech";

type Entry = { at: string; mode: string; alts: string[]; result: string; error?: string };
type Status = "idle" | "starting" | "listening" | "processing";

const STATUS: Record<Status, string> = {
  idle: "⚪ Gotowy",
  starting: "🟡 Włączam mikrofon…",
  listening: "🔴 Słucham…",
  processing: "🔵 Rozpoznaję…",
};

const PERMISSION: Record<string, string> = {
  granted: "zgoda udzielona",
  denied: "zablokowany",
  prompt: "zapyta przy pierwszym użyciu",
};

const ERROR_TEXT: Record<string, string> = {
  denied: "brak zgody na mikrofon",
  network: "brak internetu",
  unsupported: "przeglądarka nie rozpoznaje mowy",
  early: "puszczono, zanim mikrofon ruszył",
  deaf: "iOS wyciszył mikrofon – zamknij Safari całkiem i otwórz ponownie",
  other: "inny błąd",
};

const time = (t: number) => new Date(t).toLocaleTimeString("pl-PL") + "." + String(t % 1000).padStart(3, "0");

/**
 * Strona testowa: przytrzymaj, powiedz serię i zobacz, co dokładnie usłyszał
 * telefon (wszystkie warianty) i jak to zrozumiała aplikacja. Nic nie zapisuje
 * do gry. „Kopiuj” daje tekst do przesłania, gdy coś jest źle rozumiane.
 */
export function VoiceTest() {
  const supported = useSpeechSupported();
  const tap = useTapMode(); // iPhone: dotknij i mów, bez przerywania
  const [prime, setPrime] = useState(true); // zapowiedź „Słucham” przed słuchaniem
  const tries = useRef(0);
  const [mode, setMode] = useState<"darts" | "sum" | "yes">("darts");
  const [live, setLive] = useState<string | null>(null);
  const [log, setLog] = useState<Entry[]>([]);
  const [copied, setCopied] = useState(false);
  const h = useRef<ListenHandle | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [lastError, setLastError] = useState<string | null>(null);
  const [events, setEvents] = useState<VoiceEvent[]>([]);
  const [perm, setPerm] = useState("…");

  useEffect(() => {
    const off = onVoiceEvent((e) => setEvents((l) => [e, ...l].slice(0, 40)));
    let alive = true;
    const check = () => micPermission().then((p) => alive && setPerm(p));
    check();
    const t = setInterval(check, 3000);
    return () => {
      alive = false;
      off();
      clearInterval(t);
    };
  }, []);

  function add(e: Omit<Entry, "at">) {
    tries.current += 1;
    setLog((l) => [{ at: `#${tries.current} · ${new Date().toLocaleTimeString("pl-PL")}`, ...e }, ...l].slice(0, 30));
  }

  function understand(alts: string[]): string {
    if (!alts.length) return "nic nie usłyszano";
    if (mode === "darts") {
      const m = firstMatch(alts, (t) => parseDarts(t, 3));
      return m.results.length
        ? m.results.slice(0, 3).map((r) => r.darts.map((d) => fieldLabel(d.field)).join(" · ") + ` = ${r.darts.reduce((a, d) => a + d.value, 0)}`).join("  |  ")
        : "nie zrozumiano";
    }
    if (mode === "sum") {
      const m = firstMatch(alts, parseScore);
      return m.results.length ? m.results.join("  |  ") : "nie zrozumiano";
    }
    const a = alts.map(parseConfirm).find((x) => x !== null);
    return a === true ? "TAK" : a === false ? "NIE" : "ani tak, ani nie";
  }

  function start(hold: boolean) {
    h.current?.abort();
    setLive("");
    setStatus("starting");
    h.current = listen({
      continuous: hold,
      prime: prime ? "Słucham." : undefined,
      onReady: () => setStatus((st) => (st === "starting" ? "listening" : st)),
      onInterim: (t) => setLive(t),
      onDone: (alts) => {
        setLive(null);
        setStatus("idle");
        add({ mode, alts, result: understand(alts) });
      },
      onError: (e, detail) => {
        setLive(null);
        setStatus("idle");
        const err = `${ERROR_TEXT[e] ?? e}${detail ? ` (${detail})` : ""}`;
        setLastError(err);
        add({ mode, alts: [], result: "błąd", error: err });
      },
    });
  }

  /** Jak w grze: telefon pyta na głos, a potem sam (bez dotknięcia) słucha „tak/nie”. */
  function askTest() {
    say("Potrójne dwadzieścia, pięć, jeden. Zostanie dwa. Zapisać?", () => {
      setLive("");
      setStatus("starting");
      const handle = listen({
        continuous: false,
        onReady: () => setStatus((st) => (st === "starting" ? "listening" : st)),
        onInterim: (t) => setLive(t),
        onDone: (alts) => {
          setLive(null);
          setStatus("idle");
          const a = alts.map(parseConfirm).find((x) => x !== null);
          add({ mode: "pytanie", alts, result: a === true ? "TAK" : a === false ? "NIE" : "ani tak, ani nie" });
        },
        onError: (e, detail) => {
          setLive(null);
          setStatus("idle");
          setLastError(`${ERROR_TEXT[e] ?? e}${detail ? ` (${detail})` : ""}`);
          add({ mode: "pytanie", alts: [], result: "błąd – na tym telefonie potwierdzaj dotknięciem", error: `${e}${detail ? ` (${detail})` : ""}` });
        },
      });
      setTimeout(() => handle.stop(), 5000);
    });
  }

  async function copy() {
    const standalone = typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches;
    const text = [
      `Dart – test głosu ${new Date().toLocaleString("pl-PL")}`,
      `Przeglądarka: ${navigator.userAgent}`,
      `Aplikacja z ekranu głównego: ${standalone ? "tak" : "nie"}`,
      `Mikrofon: ${PERMISSION[perm] ?? perm}`,
      `Tryb: ${tap ? `iPhone – dotknij i mów${prime ? ", z zapowiedzią" : ", bez zapowiedzi"}` : "przytrzymaj i mów"}`,
      ...log.map((e) => `[${e.at}] ${e.mode}: ${e.alts.map((a) => `„${a}”`).join(" / ") || "–"} → ${e.result}${e.error ? ` [${e.error}]` : ""}`),
      "Zdarzenia mikrofonu:",
      ...events.map((e) => `${time(e.at)} ${e.name}${e.detail ? ` ${e.detail}` : ""}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  if (!supported)
    return (
      <p className="rounded-2xl bg-red/10 p-4 text-red ring-1 ring-red/40">
        Ta przeglądarka nie rozpoznaje mowy. Na iPhonie użyj Safari (albo aplikacji z ekranu głównego), na Androidzie Chrome.
      </p>
    );

  const release = () => {
    if (status === "listening") setStatus("processing");
    h.current?.stop();
  };

  return (
    <>
      <div role="radiogroup" aria-label="Co sprawdzamy" className="grid grid-cols-3 gap-2">
        {(
          [
            ["darts", "Rzutki"],
            ["sum", "Suma"],
            ["yes", "Tak / nie"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={mode === v}
            onClick={() => setMode(v)}
            className={`min-h-12 rounded-2xl font-semibold ring-1 ${mode === v ? "bg-surface-2 ring-2 ring-cream" : "bg-surface ring-line"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">
        {mode === "darts"
          ? "Powiedz serię, np. „dwa, tripple osiem, double dziewiętnaście”, „bull, pudło, dwadzieścia”."
          : mode === "sum"
            ? "Powiedz sumę serii, np. „czterdzieści pięć”, „sto czterdzieści”."
            : "Powiedz „tak”, „dobrze”, „nie” albo „powtórz”."}
      </p>

      <div aria-live="polite" className="rounded-2xl bg-surface px-3 py-2 text-sm ring-1 ring-line">
        <p className="text-base font-semibold">{STATUS[status]}</p>
        <p className="text-muted">Mikrofon: {PERMISSION[perm] ?? perm}</p>
        <p className="text-muted">
          Tryb: {tap ? "iPhone – dotknij, poczekaj na „Słucham”, powiedz całość (koniec po ciszy)" : "przytrzymaj i mów"}
        </p>
        {lastError && <p className="text-red">Ostatni błąd: {lastError}</p>}
      </div>

      {tap ? (
        <button
          type="button"
          onClick={() => {
            if (status === "idle") start(false);
          }}
          className={`flex min-h-20 select-none flex-col items-center justify-center rounded-2xl px-3 text-white ${
            status !== "idle" ? "bg-red ring-4 ring-red/40" : "bg-green active:scale-95"
          }`}
        >
          <span className="text-xl font-bold">
            {status === "starting" ? "🎤 Chwila…" : status !== "idle" ? "🎤 Słucham… mów" : "🎤 Dotknij i mów"}
          </span>
          <span className="max-w-full truncate text-sm opacity-90">{live || " "}</span>
        </button>
      ) : (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
            start(true);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onContextMenu={(e) => e.preventDefault()}
          className={`flex min-h-20 touch-none select-none flex-col items-center justify-center rounded-2xl px-3 text-white [-webkit-touch-callout:none] ${
            live !== null ? "bg-red ring-4 ring-red/40" : "bg-green active:scale-95"
          }`}
        >
          <span className="text-xl font-bold">
            {status === "starting" ? "🎤 Włączam mikrofon…" : live !== null ? "🎤 Słucham… puść, gdy skończysz" : "🎤 Przytrzymaj i mów"}
          </span>
          <span className="max-w-full truncate text-sm opacity-90">{live || " "}</span>
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        {tap ? (
          <button
            type="button"
            role="switch"
            aria-checked={prime}
            onClick={() => setPrime(!prime)}
            className={`min-h-12 rounded-2xl font-semibold ring-1 ${prime ? "bg-surface-2 ring-2 ring-cream" : "bg-surface ring-line"}`}
          >
            {prime ? "✓ Zapowiedź „Słucham”" : "Bez zapowiedzi"}
          </button>
        ) : (
          <button type="button" onClick={() => start(false)} className="min-h-12 rounded-2xl bg-surface font-semibold ring-1 ring-line active:bg-surface-2">
            Dotknij i mów
          </button>
        )}
        <button type="button" onClick={askTest} className="min-h-12 rounded-2xl bg-surface font-semibold ring-1 ring-line active:bg-surface-2">
          🔊 Pytanie „Zapisać?”
        </button>
      </div>

      <section aria-label="Wyniki" className="flex flex-col gap-2">
        {log.map((e, i) => (
          <div key={i} className="rounded-2xl bg-surface px-3 py-2 ring-1 ring-line">
            <p className="text-xs text-muted">
              {e.at} · {e.mode === "darts" ? "rzutki" : e.mode === "sum" ? "suma" : e.mode === "yes" ? "tak/nie" : e.mode}
            </p>
            {e.alts.length > 0 && (
              <ol className="mt-1 text-sm">
                {e.alts.map((a, j) => (
                  <li key={j} className={j ? "text-muted" : ""}>
                    {j + 1}. „{a}”
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-1 font-mono text-lg font-bold">→ {e.result}</p>
            {e.error && <p className="text-sm text-red">{e.error}</p>}
          </div>
        ))}
        {log.length > 0 && (
          <button type="button" onClick={copy} className="min-h-12 rounded-2xl bg-surface font-semibold ring-1 ring-line">
            {copied ? "✓ Skopiowano" : "📋 Kopiuj wyniki (do wysłania)"}
          </button>
        )}
      </section>

      {events.length > 0 && (
        <details className="rounded-2xl bg-surface px-3 py-2 text-sm ring-1 ring-line">
          <summary className="font-semibold">Zdarzenia mikrofonu ({events.length})</summary>
          <ol className="mt-1 font-mono text-xs">
            {events.map((e, i) => (
              <li key={i} className={e.name === "error" ? "text-red" : "text-muted"}>
                {time(e.at)} {e.name}
                {e.detail ? ` ${e.detail}` : ""}
              </li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
}
