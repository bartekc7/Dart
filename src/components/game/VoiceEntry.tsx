"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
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
} from "@/lib/game/voice";
import { useVoiceConfirm, useVoiceInput, useVoiceOffGame } from "@/lib/game/storage";
import { listen, useSpeechSupported, useTapMode, type ListenError, type ListenHandle } from "@/lib/voice/listen";
import { say, stopSaying } from "@/lib/speech";

/** Jedno odczytanie tego, co powiedział gracz – do potwierdzenia albo wyboru. */
export interface VoiceChoice {
  /** Krótko, do listy „o co chodziło?” (np. „20 · 5 · 19”). */
  label: string;
  /** Po prawej na liście wyboru (np. „3 rz. · 44”). */
  right?: string;
  /** Duże okienka w potwierdzeniu (pole i podpis). */
  chips: { big: string; small: string }[];
  /** Linia pod okienkami (np. „razem 64 · zostanie 4”). */
  summary?: ReactNode;
  /** Czerwone ostrzeżenie (przekroczenie). */
  warn?: string;
  notes?: string[];
  /** Co przeczytać przed „Zapisać?” (słownie). */
  speak: string;
  accept: () => void;
  /** Puste okienka „?” za rozpoznanymi – brakujące rzutki serii. */
  missing?: number;
  /** Pomarańczowe ostrzeżenie: nie cała seria. */
  incomplete?: string;
  /** Napis na zielonym przycisku (domyślnie „✓ Tak, zapisz”). */
  yesLabel?: string;
  /** Usuń rzutkę nr i (stuknięcie okienka) – nowe odczytanie. */
  removeAt?: (i: number) => VoiceChoice;
  /** Dopisz pudła do końca serii – nowe odczytanie. */
  fillMisses?: () => VoiceChoice;
}

export interface Understood {
  heard: string;
  choices: VoiceChoice[];
  /** Dopisek pod listą wyboru, gdy wersje różnią się mało ważnym szczegółem. */
  chooseNote?: string;
}

type Phase =
  | { p: "idle" }
  | { p: "listening"; text: string; hold: boolean; ready: boolean }
  | { p: "confirm"; heard: string; choice: VoiceChoice }
  | { p: "choose"; heard: string; choices: VoiceChoice[]; note?: string }
  | { p: "unknown"; heard: string }
  | { p: "error"; error: ListenError; detail?: string };

const ERRORS: Record<ListenError, string> = {
  deaf: "iPhone przestał słyszeć mikrofon (znany błąd iOS). Zamknij Safari całkiem – przesuń je w górę w przełączniku aplikacji – i otwórz ponownie. Do tego czasu wpisuj ręcznie.",
  denied:
    "Brak dostępu do mikrofonu. iPhone: „aA” przy adresie › Ustawienia witryny › Mikrofon › Pozwól, a także Ustawienia › Aplikacje › Safari › Mikrofon (oraz włączone Dyktowanie). Android: kłódka przy adresie › Mikrofon › Zezwól.",
  network: "Brak internetu – rozpoznawanie mowy go potrzebuje. Wpisz ręcznie.",
  unsupported: "Ta przeglądarka nie rozpoznaje mowy. Na iPhonie użyj Safari, na Androidzie Chrome.",
  early:
    "Mów, gdy przycisk zrobi się czerwony z napisem „Słucham…”, i trzymaj go do końca. Jeśli wyskoczyło pytanie o mikrofon – po zgodzie przytrzymaj jeszcze raz.",
  other: "Mikrofon nie zadziałał. Spróbuj jeszcze raz albo wpisz ręcznie.",
};

type EntryProps = {
  /** Kto rzuca (w nagłówku pytania); pusty – bez imienia (trening). */
  who: string;
  /** Przykład frazy, gdy nie zrozumiano. */
  example: string;
  understand: (alternatives: string[]) => Understood;
  onManual: () => void;
};

/**
 * Przycisk głosu tam, gdzie wpisuje się wyniki (gra, 1 na 1, treningi), gdy jest
 * włączony w Opcjach. „⌨️ Ręcznie” wyłącza go do końca tej gry/treningu (`offKey`),
 * a „🎤 Wróć do wpisywania głosem” włącza z powrotem.
 */
export function VoiceBar({ offKey, ...props }: { offKey: string } & Omit<EntryProps, "onManual">) {
  const [on] = useVoiceInput();
  const supported = useSpeechSupported();
  const [off, setOff] = useVoiceOffGame();
  if (!on || !supported) return null;
  if (off === offKey)
    return (
      <button
        type="button"
        onClick={() => setOff(null)}
        className="mb-2 w-full rounded-xl border border-dashed border-line py-1.5 text-sm font-semibold text-muted active:bg-surface-2"
      >
        🎤 Wróć do wpisywania głosem
      </button>
    );
  return <VoiceEntry {...props} onManual={() => setOff(offKey)} />;
}

/**
 * Wpisywanie głosem: przytrzymaj przycisk, powiedz, puść. Aplikacja pyta
 * „dobrze usłyszałem?” i zapisuje dopiero po „Tak” (dotknięciem albo słowem
 * „tak”). `understand` zamienia warianty rozpoznania na odczytania do wyboru.
 * Zmiana gracza/serii: daj nowy `key`, żeby przerwać słuchanie.
 */
export function VoiceEntry({ who, example, understand, onManual }: EntryProps) {
  const [phase, setPhase] = useState<Phase>({ p: "idle" });
  const [askVoice] = useVoiceConfirm();
  const [voiceAsk, setVoiceAsk] = useState(false); // telefon czeka na „tak/nie”
  const [fails, setFails] = useState(0);
  // iPhone: dotknij i mów (koniec po ciszy) – przerwanie rozpoznawania ogłusza iOS.
  const tap = useTapMode();
  const handle = useRef<ListenHandle | null>(null);
  const confirmHandle = useRef<ListenHandle | null>(null);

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

  /** Start słuchania: przytrzymanie (hold) albo „Powtórz” (kończy się samo po ciszy). */
  function start(hold: boolean) {
    stopConfirmListening();
    stopSaying();
    handle.current?.abort();
    vibrate(15);
    setPhase({ p: "listening", text: "", hold, ready: false });
    handle.current = listen({
      continuous: hold,
      prime: "Słucham.",
      onReady: () => setPhase((ph) => (ph.p === "listening" ? { ...ph, ready: true } : ph)),
      onInterim: (text) => setPhase((ph) => (ph.p === "listening" ? { ...ph, text } : ph)),
      onDone: (alts) => {
        handle.current = null;
        handleResult(alts);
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

  function handleResult(alts: string[]) {
    const { heard, choices, chooseNote } = understand(alts);
    if (!choices.length) {
      setFails((f) => f + 1);
      vibrate([40, 40, 40]);
      setPhase({ p: "unknown", heard });
      return;
    }
    setFails(0);
    if (choices.length > 1) {
      setPhase({ p: "choose", heard, choices: choices.slice(0, 2), note: chooseNote });
      say("Która wersja?");
      return;
    }
    ask(heard, choices[0]);
  }

  /** Pytanie „dobrze usłyszałem?” – na ekranie i na głos; potem nasłuch „tak/nie”. */
  function ask(heard: string, choice: VoiceChoice) {
    setPhase({ p: "confirm", heard, choice });
    say(`${choice.speak} Zapisać?`, () => {
      if (!askVoice) return;
      // Słuchamy „tak / nie” kilka sekund; nic sensownego – czekamy na dotknięcie.
      setVoiceAsk(true);
      const h = listen({
        continuous: false,
        onDone: (alts) => {
          confirmHandle.current = null;
          setVoiceAsk(false);
          const answer = alts.map(parseConfirm).find((a) => a !== null) ?? null;
          if (answer === true) accept(choice);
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

  function accept(choice: VoiceChoice) {
    stopConfirmListening();
    stopSaying();
    setPhase({ p: "idle" });
    choice.accept();
  }

  const listening = phase.p === "listening";

  return (
    <>
      <div className="mb-2 flex gap-2">
        {tap ? (
          <button
            type="button"
            aria-label="Dotknij i powiedz"
            onClick={() => {
              if (!listening) start(false);
            }}
            className={`flex h-12 min-w-0 flex-1 select-none items-center justify-center rounded-2xl px-3 text-white transition ${
              listening ? "scale-[0.98] bg-red ring-4 ring-red/40" : "bg-green active:scale-95"
            }`}
          >
            {listening ? (
              <span className="max-w-full truncate text-base font-bold">
                🎤 {phase.text || (phase.ready ? "Słucham… powiedz serię" : "Chwila…")}
              </span>
            ) : (
              <span className="whitespace-nowrap text-lg font-bold max-[380px]:text-base">🎤 Dotknij i mów</span>
            )}
          </button>
        ) : (
          <button
            type="button"
            aria-label="Przytrzymaj i powiedz"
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
              <span className="max-w-full truncate text-base font-bold">
                🎤 {phase.text || (phase.ready ? "Słucham… puść, gdy skończysz" : "Włączam mikrofon…")}
              </span>
            ) : (
              <span className="whitespace-nowrap text-lg font-bold max-[380px]:text-base">🎤 Przytrzymaj i mów</span>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            close();
            onManual();
          }}
          className="h-12 shrink-0 whitespace-nowrap rounded-2xl bg-surface px-3 text-sm font-semibold text-muted ring-1 ring-line active:scale-95 max-[380px]:px-2"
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
                who={who}
                heard={phase.heard}
                choice={phase.choice}
                voiceAsk={voiceAsk}
                onYes={() => accept(phase.choice)}
                onEdit={(choice) => {
                  // Poprawiona seria: „tak” głosem dotyczyłoby starej – od teraz tylko dotknięcie.
                  stopConfirmListening();
                  stopSaying();
                  setPhase({ p: "confirm", heard: phase.heard, choice });
                }}
                onRepeat={() => start(false)}
                onManual={close}
              />
            )}
            {phase.p === "choose" && (
              <>
                <p className="font-semibold text-muted">{who ? `${who} – o co chodziło?` : "O co chodziło?"}</p>
                <Heard text={phase.heard} />
                <div className="mt-3 flex flex-col gap-2">
                  {phase.choices.map((c, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => ask(phase.heard, c)}
                      className="flex min-h-16 items-center justify-between rounded-2xl bg-surface px-4 ring-2 ring-line active:scale-[0.98]"
                    >
                      <span className="font-mono text-2xl font-bold">{c.label}</span>
                      {c.right && <span className="text-muted">{c.right}</span>}
                    </button>
                  ))}
                </div>
                {phase.note && <p className="mt-2 text-sm text-muted">{phase.note}</p>}
                <SecondRow onRepeat={() => start(false)} onManual={close} />
              </>
            )}
            {phase.p === "unknown" && (
              <>
                <p className="text-lg font-semibold">{phase.heard ? "Nie zrozumiałem" : "Nic nie usłyszałem"}</p>
                {phase.heard && <Heard text={phase.heard} />}
                <p className="mt-2 text-muted">
                  {phase.heard
                    ? "Powiedz to np. tak:"
                    : tap
                      ? "Mów zaraz po „Słucham”, całą serię bez dłuższych przerw, np."
                      : "Przytrzymaj przycisk przez cały czas mówienia, np."}
                  <br />
                  <b className="text-ink">{example}</b>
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
                    Za głośno? ⌨️ Przełącz na ręczne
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
                <p className="text-lg font-semibold">{phase.error === "early" ? "Przytrzymaj trochę dłużej" : "Nie mogę słuchać"}</p>
                <p className="mt-2 text-muted">{ERRORS[phase.error]}</p>
                {phase.detail && <p className="mt-1 text-xs text-muted">({phase.detail})</p>}
                <button type="button" onClick={close} className="mt-4 min-h-14 w-full rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line">
                  {phase.error === "early" ? "OK" : "OK, wpiszę ręcznie"}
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
  who,
  heard,
  choice,
  voiceAsk,
  onYes,
  onEdit,
  onRepeat,
  onManual,
}: {
  who: string;
  heard: string;
  choice: VoiceChoice;
  voiceAsk: boolean;
  onYes: () => void;
  onEdit: (choice: VoiceChoice) => void;
  onRepeat: () => void;
  onManual: () => void;
}) {
  const single = choice.chips.length === 1 && !choice.missing;
  const removable = choice.removeAt && choice.chips.length > 1;
  return (
    <>
      <p className="font-semibold text-muted">{who ? `${who} – dobrze usłyszałem?` : "Dobrze usłyszałem?"}</p>
      <Heard text={heard} />
      <div className="mt-3 flex justify-center gap-2">
        {choice.chips.map((c, i) =>
          removable ? (
            <button
              key={i}
              type="button"
              aria-label={`Usuń ${c.big}`}
              onClick={() => onEdit(choice.removeAt!(i))}
              className="relative min-w-20 rounded-2xl bg-surface px-3 py-2 ring-1 ring-line active:scale-95"
            >
              <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-red text-xs font-bold text-white">✕</span>
              <span className="block font-mono text-3xl font-bold">{c.big}</span>
              <span className="text-xs text-muted">{c.small}</span>
            </button>
          ) : (
            <span key={i} className={`rounded-2xl bg-surface px-3 py-2 ring-1 ring-line ${single ? "min-w-36" : "min-w-20"}`}>
              <span className={`block font-mono font-bold ${single ? "text-5xl" : "text-3xl"}`}>{c.big}</span>
              <span className="text-xs text-muted">{c.small}</span>
            </span>
          ),
        )}
        {Array.from({ length: choice.missing ?? 0 }, (_, i) => (
          <span key={`m${i}`} className="min-w-20 rounded-2xl border-2 border-dashed border-amber-500 px-3 py-2">
            <span className="block font-mono text-3xl font-bold text-amber-600">?</span>
            <span className="text-xs text-muted">brak</span>
          </span>
        ))}
      </div>
      {removable && <p className="mt-1 text-xs text-muted">Źle usłyszana rzutka? Stuknij ją, żeby usunąć, i dopowiedz.</p>}
      {choice.incomplete && (
        <p className="mt-3 rounded-2xl bg-amber-500/15 px-3 py-2 font-semibold text-amber-700 ring-1 ring-amber-500/50 dark:text-amber-300">
          ⚠️ {choice.incomplete}
        </p>
      )}
      {choice.warn ? (
        <p className="mt-3 rounded-2xl bg-red/15 px-3 py-2 font-semibold text-red ring-1 ring-red/50">{choice.warn}</p>
      ) : (
        choice.summary && <p className="mt-3 text-lg">{choice.summary}</p>
      )}
      {choice.notes?.map((n) => (
        <p key={n} className="mt-1 text-sm text-muted">
          {n}
        </p>
      ))}
      <p className="mt-1 min-h-5 text-sm text-green">{voiceAsk ? "🎤 Powiedz „tak” albo „nie”" : ""}</p>
      <button type="button" onClick={onYes} className="mt-2 min-h-16 w-full rounded-2xl bg-green text-xl font-bold text-white active:scale-[0.98]">
        {choice.yesLabel ?? "✓ Tak, zapisz"}
      </button>
      {choice.fillMisses && (
        <button
          type="button"
          onClick={() => onEdit(choice.fillMisses!())}
          className="mt-2 min-h-14 w-full rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line active:scale-[0.98]"
        >
          ✕ Reszta to pudła
        </button>
      )}
      <SecondRow onRepeat={onRepeat} onManual={onManual} />
    </>
  );
}

/* ---------- gra (liga i 1 na 1) ---------- */

export const DARTS_EXAMPLE = "„dwa, tripple osiem, double dziewiętnaście”";
export const SUM_EXAMPLE = "„czterdzieści pięć”";

export const dartChip = (field: string, value: number) => ({
  big: field === "0" ? "✕" : fieldLabel(field),
  small: field === "0" ? "pudło" : `${value} pkt`,
});

/**
 * Odczytania serii w grze: rzutki (dopisane do wpisanych już ręcznie) albo
 * suma. Przekroczenie i zejście do 0 jak w engine.
 */
export function gameUnderstand({
  mode,
  remaining,
  pending,
  onDarts,
  onScore,
}: {
  mode: "sum" | "darts";
  /** Ile zostało graczowi przed serią. */
  remaining: number;
  /** Punkty rzutek tej serii wpisanych już ręcznie. */
  pending: number[];
  onDarts: (darts: VoiceDart[]) => void;
  onScore: (score: number) => void;
}): (alts: string[]) => Understood {
  return (alts) => {
    if (mode === "darts") {
      const m = firstMatch(alts, (t) => parseDarts(t, DARTS_PER_TURN - pending.length));
      const need = DARTS_PER_TURN - pending.length;
      const totals = new Set<number>();
      const makeChoice = (darts: VoiceDart[]): VoiceChoice => {
        const s = planSeries(remaining, pending, darts);
        totals.add(s.total);
        const n = s.counted.length;
        const missing = s.complete ? 0 : need - n;
        const notes: string[] = [];
        if (s.dropped) notes.push("Rzutki po zakończeniu serii się nie liczą.");
        const words = s.counted.map((d) => dartWords(d.field)).join(", ");
        return {
          label: darts.map((d) => fieldLabel(d.field)).join(" · "),
          right: `${darts.length} rz. · ${s.total}`,
          chips: s.counted.map((d) => dartChip(d.field, d.value)),
          missing,
          incomplete: missing
            ? `Usłyszałem ${n} z ${need} ${need === 1 ? "rzutki" : "rzutek"}. Zapisz je i dopowiedz resztę, albo stuknij „Reszta to pudła”.`
            : undefined,
          yesLabel: missing ? `✓ Zapisz ${n} – seria trwa` : undefined,
          summary: (
            <>
              {pending.length > 0 && <span className="text-muted">z wpisanymi wcześniej · </span>}
              razem <b className="font-mono text-2xl">{s.total}</b> ·{" "}
              {s.finished ? <b>koniec! 🎯</b> : <>zostanie <b className="font-mono text-2xl">{s.left}</b></>}
            </>
          ),
          warn: s.bust ? `${s.total} to za dużo (zostało ${remaining}) – seria się nie liczy` : undefined,
          notes,
          speak: missing
            ? `Tylko ${n === 1 ? "jedna rzutka" : "dwie rzutki"}: ${words}. Brakuje ${missing === 1 ? "jednej" : "dwóch"}.`
            : `${words}. ${s.bust ? "Za dużo, seria się nie liczy." : s.finished ? "Koniec!" : `Zostanie ${numberWords(s.left)}.`}`,
          accept: () => onDarts(s.counted),
          removeAt: (i) => makeChoice(s.counted.filter((_, j) => j !== i)),
          fillMisses: missing ? () => makeChoice([...s.counted, ...Array.from({ length: missing }, () => ({ field: "0", value: 0 }))]) : undefined,
        };
      };
      const choices = m.results.map((r) => makeChoice(r.darts));
      return {
        heard: m.heard,
        choices,
        chooseNote: choices.length > 1 && totals.size === 1 ? "Wynik ten sam – różni się tylko zapis pól do statystyk." : undefined,
      };
    }
    const m = firstMatch(alts, parseScore);
    return {
      heard: m.heard,
      choices: m.results.map((score): VoiceChoice => {
        const s = planScore(remaining, score);
        return {
          label: String(score),
          chips: [{ big: String(score), small: "punktów w serii" }],
          summary: s.finished ? <b>koniec! 🎯</b> : <>zostanie <b className="font-mono text-2xl">{s.left}</b></>,
          warn: s.bust ? `${score} to za dużo (zostało ${remaining}) – seria się nie liczy` : undefined,
          speak: `${numberWords(score)}. ${s.bust ? "Za dużo, seria się nie liczy." : s.finished ? "Koniec!" : `Zostanie ${numberWords(s.left)}.`}`,
          accept: () => onScore(score),
        };
      }),
    };
  };
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}
