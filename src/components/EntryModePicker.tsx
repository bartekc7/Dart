"use client";

import { useState } from "react";
import { useEntryMode, useLeague, useOrderMode } from "@/components/league/LeagueProvider";
import { api } from "@/lib/api";
import type { OrderMode } from "@/lib/game/order";
import type { EntryMode } from "@/lib/game/types";

type Choice<T extends string> = { value: T; label: string; hint: string };

const ENTRY_MODES: Choice<EntryMode>[] = [
  { value: "sum", label: "Suma serii", hint: "jedna liczba za 3 rzutki" },
  { value: "darts", label: "Każda rzutka osobno", hint: "3 liczby" },
];

const ORDER_MODES: Choice<OrderMode>[] = [
  { value: "reverse", label: "Od najsłabszych", hint: "najlepsi z rankingu rzucają na końcu" },
  { value: "ranking", label: "Jak w F1", hint: "zaczyna najlepszy z rankingu" },
  { value: "manual", label: "Dowolna", hint: "ustawiasz ręcznie albo 🎲 losujesz" },
];

/** Sposób wpisywania punktów w lidze. Widzi i zmienia go tylko organizator. */
export function EntryModePicker() {
  return <LeagueSettingPicker id="entry" title="Wpisywanie punktów" choices={ENTRY_MODES} saved={useEntryMode()} field="entryMode" />;
}

/** Kolejność rzucania w nowej grze ligi. Widzi i zmienia ją tylko organizator. */
export function OrderModePicker() {
  return (
    <LeagueSettingPicker id="order" title="Kolejność rzucania" choices={ORDER_MODES} saved={useOrderMode()} field="orderMode" stacked />
  );
}

/** Wybór jednego ustawienia ligi (zapis od razu, obowiązuje na wszystkich telefonach). */
function LeagueSettingPicker<T extends string>({
  id,
  title,
  choices,
  saved,
  field,
  stacked = false,
}: {
  id: string;
  title: string;
  choices: Choice<T>[];
  saved: T;
  field: "entryMode" | "orderMode";
  /** Podpowiedź pod nazwą zamiast obok (dłuższe opisy). */
  stacked?: boolean;
}) {
  const { state, refresh } = useLeague();
  const [pending, setPending] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status !== "ready" || !state.data.me?.member.isOrganizer) return null;
  const mode = pending ?? saved;
  const titleId = `${id}-title`;

  async function choose(m: T) {
    if (m === mode) return;
    setPending(m);
    setError(null);
    try {
      await api("/api/league/settings", { body: { [field]: m } });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
        {title}
      </h2>
      <div role="radiogroup" aria-labelledby={titleId} className="flex flex-col gap-2">
        {choices.map((m) => {
          const checked = mode === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={pending !== null}
              onClick={() => choose(m.value)}
              className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 text-left text-lg ring-1 ${
                stacked ? "py-2" : ""
              } ${checked ? "bg-surface-2 font-semibold ring-2 ring-cream" : "bg-surface ring-line"}`}
            >
              <span
                aria-hidden
                className={`flex size-5 shrink-0 items-center justify-center rounded-full ring-2 ${
                  checked ? "ring-cream" : "ring-line"
                }`}
              >
                {checked && <span className="size-2.5 rounded-full bg-cream" />}
              </span>
              {stacked ? (
                <span className="flex flex-1 flex-col">
                  <span>{m.label}</span>
                  <span className="text-sm font-normal text-muted">{m.hint}</span>
                </span>
              ) : (
                <>
                  <span className="flex-1">{m.label}</span>
                  <span className="text-sm font-normal text-muted">{m.hint}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red">{error}</p>
      ) : (
        <p className="mt-2 text-sm text-muted">
          Ustawienie ligi, obowiązuje na wszystkich telefonach. Zmienia je tylko organizator.
        </p>
      )}
    </section>
  );
}
