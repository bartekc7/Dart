"use client";

import Link from "next/link";
import { useState } from "react";
import { useVoiceConfirm, useVoiceInput } from "@/lib/game/storage";
import { useSpeechSupported, useTapMode, warmUpMic } from "@/lib/voice/listen";

type Mic = "idle" | "asking" | "ok" | "denied" | "other";

/** Wpisywanie wyników głosem na tym telefonie (domyślnie wyłączone) i potwierdzanie słowem „tak”. */
export function VoiceInputPicker() {
  const [on, setOn] = useVoiceInput();
  const [ask, setAsk] = useVoiceConfirm();
  const supported = useSpeechSupported();
  const tap = useTapMode();
  const [mic, setMic] = useState<Mic>("idle");

  /** Od razu prosimy o mikrofon – okienko zgody wyskoczy teraz, a nie w grze. */
  function askMic() {
    if (!supported) return;
    setMic("asking");
    warmUpMic().then((r) => setMic(r === "ok" ? "ok" : r === "denied" ? "denied" : "other"));
  }

  return (
    <section aria-labelledby="voice-input-title">
      <h2 id="voice-input-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
        Wpisywanie głosem
      </h2>
      <Switch
        on={on}
        onChange={(v) => {
          setOn(v);
          if (v) askMic();
          else setMic("idle");
        }}
        label="🎤 Podawaj wyniki głosem"
      />
      {on && (
        <div className="mt-2">
          <Switch on={ask} onChange={setAsk} label="Potwierdzaj też słowem „tak”" />
        </div>
      )}
      {on && supported && (
        <div className="mt-2 rounded-2xl bg-surface px-4 py-3 text-sm ring-1 ring-line" aria-live="polite">
          <p className="text-base font-semibold">
            {mic === "asking"
              ? "🟡 Pozwól na mikrofon w okienku…"
              : mic === "ok"
                ? "✅ Mikrofon gotowy"
                : mic === "denied"
                  ? "⛔ Mikrofon zablokowany"
                  : mic === "other"
                    ? "⚠️ Mikrofon nie ruszył"
                    : "🎤 Mikrofon"}
          </p>
          <p className="mt-1 text-muted">
            iPhone, żeby Safari więcej nie pytało: dotknij „aA” przy adresie › Ustawienia witryny › Mikrofon › Pozwól. Aplikacja z
            ekranu początkowego i tak zapyta raz po każdym uruchomieniu (tak działa iOS). Android: Chrome pamięta zgodę sam.
          </p>
          {mic !== "asking" && mic !== "ok" && (
            <button
              type="button"
              onClick={askMic}
              className="mt-2 min-h-12 w-full rounded-2xl bg-green font-semibold text-white active:scale-95"
            >
              🎤 Zezwól na mikrofon teraz
            </button>
          )}
        </div>
      )}
      <p className="mt-2 text-sm text-muted">
        {tap
          ? "W grze, 1 na 1 i treningach dotknij „🎤 Dotknij i mów”, poczekaj na „Słucham” i powiedz całą serię (np. „dwa, tripple osiem, double dziewiętnaście”) – po chwili ciszy telefon sam skończy słuchać."
          : "W grze, 1 na 1 i treningach przytrzymaj „🎤 Przytrzymaj i mów”, powiedz serię (np. „dwa, tripple osiem, double dziewiętnaście”) i puść."}{" "}
        Zapis dopiero po potwierdzeniu. Klawiatura zostaje, a „⌨️ Ręcznie” wyłącza głos do końca gry
        albo treningu. Dotyczy tego telefonu – włącz na tym, który liczy punkty.
      </p>
      <p className="mt-1 text-sm text-muted">
        Mowę rozpoznaje telefon (Apple albo Google), potrzebny jest internet. Nic nie zapisujemy.
      </p>
      {!supported && (
        <p className="mt-2 rounded-xl bg-red/10 px-3 py-2 text-sm text-red ring-1 ring-red/40">
          Ta przeglądarka nie rozpoznaje mowy – na iPhonie użyj Safari, na Androidzie Chrome.
        </p>
      )}
      <Link
        href="/test-glosu"
        className="mt-3 flex min-h-12 items-center justify-center rounded-2xl bg-surface font-semibold ring-1 ring-line active:bg-surface-2"
      >
        🧪 Sprawdź, jak cię słyszę
      </Link>
    </section>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-lg ring-1 ${
        on ? "bg-surface-2 font-semibold ring-2 ring-cream" : "bg-surface ring-line"
      }`}
    >
      <span className="flex-1">{label}</span>
      <span aria-hidden className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${on ? "justify-end bg-green" : "justify-start bg-line"}`}>
        <span className="size-5 rounded-full bg-white shadow" />
      </span>
    </button>
  );
}
