"use client";

import Link from "next/link";
import { useVoiceConfirm, useVoiceInput } from "@/lib/game/storage";
import { useSpeechSupported } from "@/lib/voice/listen";

/** Wpisywanie wyników głosem na tym telefonie (domyślnie wyłączone) i potwierdzanie słowem „tak”. */
export function VoiceInputPicker() {
  const [on, setOn] = useVoiceInput();
  const [ask, setAsk] = useVoiceConfirm();
  const supported = useSpeechSupported();

  return (
    <section aria-labelledby="voice-input-title">
      <h2 id="voice-input-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
        Wpisywanie głosem
      </h2>
      <Switch on={on} onChange={setOn} label="🎤 Podawaj wyniki głosem" />
      {on && (
        <div className="mt-2">
          <Switch on={ask} onChange={setAsk} label="Potwierdzaj też słowem „tak”" />
        </div>
      )}
      <p className="mt-2 text-sm text-muted">
        W grze, 1 na 1 i treningach przytrzymaj „🎤 Przytrzymaj i mów”, powiedz serię (np. „dwa, tripple osiem, double
        dziewiętnaście”) i puść. Zapis dopiero po potwierdzeniu. Klawiatura zostaje, a „⌨️ Ręcznie” wyłącza głos do końca gry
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
