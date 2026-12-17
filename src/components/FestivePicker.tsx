"use client";

import { useFestivePref } from "@/lib/game/storage";

/** Wyłącznik motywu świątecznego (na tym telefonie). Domyślnie włączony w okresie 1.12–6.01. */
export function FestivePicker() {
  const [pref, setPref] = useFestivePref();
  const on = pref !== "off";

  return (
    <section aria-labelledby="festive-title">
      <h2 id="festive-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
        Motyw świąteczny
      </h2>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => setPref(on ? "off" : "auto")}
        className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-lg ring-1 ${
          on ? "bg-surface-2 font-semibold ring-2 ring-cream" : "bg-surface ring-line"
        }`}
      >
        <span className="flex-1">🎄 Świąteczny wygląd</span>
        <span
          aria-hidden
          className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${on ? "justify-end bg-green" : "justify-start bg-line"}`}
        >
          <span className="size-5 rounded-full bg-white shadow" />
        </span>
      </button>
      <p className="mt-2 text-sm text-muted">
        Zimowe kolory, czapka Mikołaja na logo i bałwan przy wczytywaniu. Włącza się sam od 1 grudnia do 6 stycznia,
        poza tym okresem nic się nie zmienia. Dotyczy tego telefonu.
      </p>
    </section>
  );
}
