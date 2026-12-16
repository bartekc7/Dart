"use client";

import { useEffect, useRef, useState } from "react";
import { DARTS_PER_TURN, fieldLabel } from "@/lib/game/engine";
import {
  dartWords,
  firstMatch,
  numberWords,
  parseConfirm,
  parseDarts,
  parseScore,
  planScore,
  planSeries,
  type VoiceDart,
  type VoiceDarts,
} from "@/lib/game/voice";
import { useVoiceConfirm } from "@/lib/game/storage";
import { listen, type ListenError, type ListenHandle } from "@/lib/voice/listen";
import { say, stopSaying } from "@/lib/speech";

type Option = { kind: "darts"; darts: VoiceDarts } | { kind: "score"; score: number };

type Phase =
  | { p: "idle" }
  | { p: "listening"; text: string; hold: boolean }
  | { p: "confirm"; heard: string; option: Option }
  | { p: "choose"; heard: string; options: Option[] }
  | { p: "unknown"; heard: string }
  | { p: "error"; error: ListenError; detail?: string };

const ERRORS: Record<ListenError, string> = {
  denied:
    "Brak dostępu do mikrofonu. iPhone: Ustawienia › Aplikacje › Safari › Mikrofon (oraz włączone Dyktowanie). Android: kłódka przy adresie › Mikrofon › Zezwól.",
  network: "Brak internetu – rozpoznawanie mowy go potrzebuje. Wpisz serię ręcznie.",
  unsupported: "Ta przeglądarka nie rozpoznaje mowy. Na iPhonie użyj Safari, na Androidzie Chrome.",
  other: "Mikrofon nie zadziałał. Spróbuj jeszcze raz albo wpisz ręcznie.",
};

/**
 * Wpisywanie serii głosem na telefonie, który liczy grę: przytrzymaj przycisk,
 * powiedz serię („dwa, tripple osiem, double dziewiętnaście” albo w trybie sumy
 * „czterdzieści pięć”), puść. Aplikacja pyta „dobrze usłyszałem?” i zapisuje
 * dopiero po „Tak” (dotknięciem albo słowem „tak”). Zapis idzie dokładnie tą
 * samą drogą co z klawiatury, a klawiatura zostaje pod spodem.
 */
export function VoiceEntry({
  mode,
  player,
  remaining,
  pending,
  onDarts,
  onScore,
  onManual,
}: {
  mode: "sum" | "darts";
  player: string;
  /** Ile zostało graczowi przed serią. */
  remaining: number;
  /** Punkty rzutek tej serii wpisanych już ręcznie (tryb rzutek). */
  pending: number[];
  onDarts: (darts: VoiceDart[]) => void;
  onScore: (score: number) => void;
  /** „⌨️ Ręcznie” – do końca gry bez głosu. */
  onManual: () => void;
}) {
  const [phase, setPhase] = useState<Phase>({ p: "idle" });
  const [askVoice] = useVoiceConfirm();
  const [voiceAsk, setVoiceAsk] = useState(false); // telefon czeka na „tak/nie”
  const [fails, setFails] = useState(0);
  const handle = useRef<ListenHandle | null>(null);
  const confirmHandle = useRef<ListenHandle | null>(null);
  const maxDarts = DARTS_PER_TURN - pending.length;

  // Zamknięcie ekranu (i zmiana gracza – ekran gry daje nowy `key`) przerywa słuchanie.
  useEffect(
    () => () => {
      handle.current?.abort();
      confirmHandle.current?.abort();
      stopSaying();
    },
    [],
  );

  function stopConfirmListening() {
    confirmHandle.current?.abort();
    confirmHandle.current = null;
    setVoiceAsk(false);
  }

  function close() {
    stopConfirmListening();
    stopSaying();
    setPhase({ p: "idle" });
  }

  /** Start słuchania serii: przytrzymanie (hold) albo „Powtórz” (kończy się samo po ciszy). */
  function start(hold: boolean) {
    stopConfirmListening();
    stopSaying();
    handle.current?.abort();
    vibrate(15);
    setPhase({ p: "listening", text: "", hold });
    handle.current = listen({
      continuous: hold,
      onInterim: (text) => setPhase((ph) => (ph.p === "listening" ? { ...ph, text } : ph)),
      onDone: (alts) => {
        handle.current = null;
        understand(alts);
      },
      onError: (error, detail) => {
        handle.current = null;
        setPhase({ p: "error", error, detail });
      },
    });
  }

  function release() {
    if (phase.p !== "listening" || !phase.hold) return;
    handle.current?.stop();
  }

  function understand(alts: string[]) {
    let heard: string;
    let options: Option[];
    if (mode === "darts") {
      const m = firstMatch(alts, (t) => parseDarts(t, maxDarts));
      heard = m.heard;
      options = m.results.map((darts) => ({ kind: "darts", darts }));
    } else {
      const m = firstMatch(alts, parseScore);
      heard = m.heard;
      options = m.results.map((score) => ({ kind: "score", score }));
    }
    if (!options.length) {
      setFails((f) => f + 1);
      vibrate([40, 40, 40]);
      setPhase({ p: "unknown", heard });
      return;
    }
    setFails(0);
    if (options.length > 1) {
      setPhase({ p: "choose", heard, options: options.slice(0, 2) });
      say("Która wersja?");
      return;
    }
    ask(heard, options[0]);
  }

  /** Pytanie „dobrze usłyszałem?” – na ekranie i na głos; potem nasłuch „tak/nie”. */
  function ask(heard: string, option: Option) {
    setPhase({ p: "confirm", heard, option });
    const s = summary(option);
    const what =
      option.kind === "darts" ? s.series.counted.map((d) => dartWords(d.field)).join(", ") : numberWords(option.score);
    const after = s.bust ? "Za dużo, seria się nie liczy." : s.finished ? "Koniec!" : `Zostanie ${numberWords(s.left)}.`;
    say(`${what}. ${after} Zapisać?`, () => {
      if (!askVoice) return;
      // Słuchamy „tak / nie” kilka sekund; nic sensownego – czekamy na dotknięcie.
      setVoiceAsk(true);
      const h = listen({
        continuous: false,
        onDone: (alts) => {
          confirmHandle.current = null;
          setVoiceAsk(false);
          const answer = alts.map(parseConfirm).find((a) => a !== null) ?? null;
          if (answer === true) accept(option);
          else if (answer === false) start(false);
        },
        onError: () => {
          confirmHandle.current = null;
          setVoiceAsk(false);
        },
      });
      confirmHandle.current = h;
      setTimeout(() => {
        if (confirmHandle.current === h) h.stop();
      }, 5000);
    });
  }

  function summary(option: Option) {
    if (option.kind === "darts") {
      const series = planSeries(remaining, pending, option.darts.darts);
      return { series, left: series.left, bust: series.bust, finished: series.finished, total: series.total };
    }
    const s = planScore(remaining, option.score);
    return { series: null as never, ...s, total: option.score };
  }

  function accept(option: Option) {
    stopConfirmListening();
    stopSaying();
    setPhase({ p: "idle" });
    if (option.kind === "darts") onDarts(planSeries(remaining, pending, option.darts.darts).counted);
    else onScore(option.score);
  }

  const listening = phase.p === "listening";

  return (
    <>
      <div className="mb-2 flex gap-2">
        <button
          type="button"
          aria-label="Przytrzymaj i powiedz serię"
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
          className={`flex h-12 min-w-0 flex-1 touch-none select-none items-center justify-center rounded-2xl px-3 text-white transition [-webkit-touch-callout:none] ${
            listening ? "scale-[0.98] bg-red ring-4 ring-red/40" : "bg-green active:scale-95"
          }`}
        >
          {listening ? (
            <span className="max-w-full truncate text-base font-bold">🎤 {phase.text || "Słucham… puść, gdy skończysz"}</span>
          ) : (
            <span className="whitespace-nowrap text-lg font-bold max-[380px]:text-base">🎤 Przytrzymaj i mów</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            close();
            onManual();
          }}
          className="h-12 shrink-0 whitespace-nowrap rounded-2xl bg-surface px-3 text-sm max-[380px]:px-2 font-semibold text-muted ring-1 ring-line active:scale-95"
        >
          ⌨️ Ręcznie
        </button>
      </div>

      {phase.p !== "idle" && phase.p !== "listening" && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-t-3xl bg-surface-2 px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center shadow-2xl ring-1 ring-line"
          >
            {phase.p === "confirm" && (
              <Confirm
                player={player}
                heard={phase.heard}
                pending={pending.length}
                option={phase.option}
                s={summary(phase.option)}
                voiceAsk={voiceAsk}
                onYes={() => accept(phase.option)}
                onRepeat={() => start(false)}
                onManual={close}
              />
            )}
            {phase.p === "choose" && (
              <>
                <p className="font-semibold text-muted">{player} – o co chodziło?</p>
                <Heard text={phase.heard} />
                <div className="mt-3 flex flex-col gap-2">
                  {phase.options.map((o, i) => {
                    const s = summary(o);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => ask(phase.heard, o)}
                        className="flex min-h-16 items-center justify-between rounded-2xl bg-surface px-4 ring-2 ring-line active:scale-[0.98]"
                      >
                        <span className="font-mono text-2xl font-bold">
                          {o.kind === "darts" ? o.darts.darts.map((d) => fieldLabel(d.field)).join(" · ") : o.score}
                        </span>
                        <span className="text-muted">
                          {o.kind === "darts" && `${o.darts.darts.length} rz. · `}
                          <b className="font-mono text-ink">{s.total}</b>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {phase.options.every((o) => summary(o).total === summary(phase.options[0]).total) && (
                  <p className="mt-2 text-sm text-muted">Wynik ten sam – różni się tylko zapis pól do statystyk.</p>
                )}
                <SecondRow onRepeat={() => start(false)} onManual={close} />
              </>
            )}
            {phase.p === "unknown" && (
              <>
                <p className="text-lg font-semibold">{phase.heard ? "Nie zrozumiałem" : "Nic nie usłyszałem"}</p>
                {phase.heard && <Heard text={phase.heard} />}
                <p className="mt-2 text-muted">
                  {phase.heard ? "Powiedz każdą rzutkę po kolei, np." : "Przytrzymaj przycisk przez cały czas mówienia, np."}
                  <br />
                  <b className="text-ink">{mode === "darts" ? "„dwa, tripple osiem, double dziewiętnaście”" : "„czterdzieści pięć”"}</b>
                </p>
                {fails >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onManual();
                    }}
                    className="mt-3 w-full rounded-2xl bg-surface py-3 font-semibold ring-1 ring-line"
                  >
                    Za głośno? ⌨️ Przełącz na ręczne do końca gry
                  </button>
                )}
                <button type="button" onClick={() => start(false)} className="mt-3 min-h-14 w-full rounded-2xl bg-green text-lg font-bold text-white">
                  🎤 Spróbuj jeszcze raz
                </button>
                <button type="button" onClick={close} className="mt-2 min-h-14 w-full rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line">
                  ⌨️ Wpiszę ręcznie
                </button>
              </>
            )}
            {phase.p === "error" && (
              <>
                <p className="text-lg font-semibold">Nie mogę słuchać</p>
                <p className="mt-2 text-muted">{ERRORS[phase.error]}</p>
                {phase.detail && <p className="mt-1 text-xs text-muted">({phase.detail})</p>}
                <button type="button" onClick={close} className="mt-4 min-h-14 w-full rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line">
                  OK, wpiszę ręcznie
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Heard({ text }: { text: string }) {
  return <p className="mt-1 truncate italic text-muted">„{text}”</p>;
}

function SecondRow({ onRepeat, onManual }: { onRepeat: () => void; onManual: () => void }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <button type="button" onClick={onRepeat} className="min-h-14 rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line active:scale-95">
        🎤 Powtórz
      </button>
      <button type="button" onClick={onManual} className="min-h-14 rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line active:scale-95">
        ✎ Ręcznie
      </button>
    </div>
  );
}

function Confirm({
  player,
  heard,
  pending,
  option,
  s,
  voiceAsk,
  onYes,
  onRepeat,
  onManual,
}: {
  player: string;
  heard: string;
  pending: number;
  option: Option;
  s: { series: ReturnType<typeof planSeries>; left: number; bust: boolean; finished: boolean; total: number };
  voiceAsk: boolean;
  onYes: () => void;
  onRepeat: () => void;
  onManual: () => void;
}) {
  return (
    <>
      <p className="font-semibold text-muted">{player} – dobrze usłyszałem?</p>
      <Heard text={heard} />
      {option.kind === "darts" ? (
        <div className="mt-3 flex justify-center gap-2">
          {s.series.counted.map((d, i) => (
            <span key={i} className="min-w-20 rounded-2xl bg-surface px-3 py-2 ring-1 ring-line">
              <span className="block font-mono text-3xl font-bold">{fieldLabel(d.field) === "0" ? "✕" : fieldLabel(d.field)}</span>
              <span className="text-xs text-muted">{d.field === "0" ? "pudło" : `${d.value} pkt`}</span>
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-3">
          <span className="inline-block min-w-36 rounded-2xl bg-surface px-4 py-2 ring-1 ring-line">
            <span className="block font-mono text-5xl font-bold">{option.score}</span>
            <span className="text-xs text-muted">punktów w serii</span>
          </span>
        </p>
      )}
      {s.bust ? (
        <p className="mt-3 rounded-2xl bg-red/15 px-3 py-2 font-semibold text-red ring-1 ring-red/50">
          {s.total} to za dużo (zostało {s.left}) – seria się nie liczy
        </p>
      ) : (
        <p className="mt-3 text-lg">
          {option.kind === "darts" && pending > 0 && <span className="text-muted">z wpisanymi ręcznie · </span>}
          razem <b className="font-mono text-2xl">{s.total}</b> · {s.finished ? <b>koniec! 🎯</b> : <>zostanie <b className="font-mono text-2xl">{s.left}</b></>}
        </p>
      )}
      {option.kind === "darts" && s.series.dropped > 0 && (
        <p className="mt-1 text-sm text-muted">Rzutki po zakończeniu serii się nie liczą.</p>
      )}
      {option.kind === "darts" && !s.series.complete && (
        <p className="mt-1 text-sm text-muted">To nie cała seria – resztę rzutek dopowiesz albo wpiszesz.</p>
      )}
      <p className="mt-1 min-h-5 text-sm text-green">{voiceAsk ? "🎤 Powiedz „tak” albo „nie”" : ""}</p>
      <button type="button" onClick={onYes} className="mt-2 min-h-16 w-full rounded-2xl bg-green text-xl font-bold text-white active:scale-[0.98]">
        ✓ Tak, zapisz
      </button>
      <SecondRow onRepeat={onRepeat} onManual={onManual} />
    </>
  );
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}
