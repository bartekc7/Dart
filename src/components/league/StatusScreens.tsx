"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useLeague } from "./LeagueProvider";

export function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center" aria-busy>
      <span className="size-8 animate-spin rounded-full border-4 border-line border-t-red" />
    </div>
  );
}

export function LoadError({ message, noDatabase }: { message: string; noDatabase: boolean }) {
  const { refresh } = useLeague();
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    try {
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-5xl">{noDatabase ? "🔌" : "😕"}</p>
      <p className="text-lg font-semibold">
        {noDatabase ? "Baza danych nie jest jeszcze podłączona" : "Nie udało się wczytać ligi"}
      </p>
      <p className="max-w-xs text-muted">
        {noDatabase ? "Podłącz Neon w ustawieniach projektu w Vercelu (instrukcja w README)." : message}
      </p>
      <Button variant="secondary" onClick={retry} disabled={busy} className="max-w-xs">
        {busy ? "Łączę…" : "Spróbuj ponownie"}
      </Button>
    </div>
  );
}

/** Pasek nad ekranem, gdy serwer chwilowo nie odpowiada i pokazujemy ostatnie znane dane ligi. */
export function OfflineNotice() {
  const { state, refresh } = useLeague();
  const [busy, setBusy] = useState(false);
  if (state.status !== "ready" || state.offlineSince === undefined) return null;
  const time = new Date(state.offlineSince).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await refresh();
        } finally {
          setBusy(false);
        }
      }}
      className="wide flex items-center gap-2 rounded-2xl bg-cream/10 px-4 py-2 text-left text-sm ring-1 ring-cream/30"
      role="status"
    >
      <span aria-hidden>📡</span>
      <span className="flex-1">
        Brak połączenia – pokazuję dane z {time}. {busy ? "Łączę…" : "Dotknij, by odświeżyć."}
      </span>
    </button>
  );
}
