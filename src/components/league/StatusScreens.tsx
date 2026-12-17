"use client";

import { useState, useSyncExternalStore } from "react";
import { DEFAULT_LOADING_ICON, readLoadingIcon } from "@/lib/loadingIcon";
import { Button } from "@/components/ui/Button";
import { useLeague } from "./LeagueProvider";

const noSubscribe = () => () => {};

/** Ładowanie: ikonka gracza przeskakuje nad lecącą rzutką (style .ld-* w globals.css). */
export function Loading() {
  // Na serwerze i przy hydratacji kogut, zaraz potem ikonka gracza z lokalnej kopii ligi.
  const icon = useSyncExternalStore(noSubscribe, readLoadingIcon, () => DEFAULT_LOADING_ICON);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2" role="status" aria-busy>
      <div className="ld" aria-hidden>
        <div className="ld-ground" />
        <div className="ld-shadow" />
        <div className="ld-runner">{icon}</div>
        <svg className="ld-dart" viewBox="0 0 60 20">
          <line x1="44" y1="10" x2="59" y2="10" stroke="#c9d0d5" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="26" y="6.5" width="19" height="7" rx="2.5" fill="#d7dde2" stroke="#1b211e" />
          <path d="M31 7v6M35 7v6M39 7v6" stroke="#1b211e" />
          <rect x="12" y="8.6" width="15" height="2.8" rx="1" fill="#1b211e" />
          <path d="M1 1 L14 8.4 L14 11.6 L1 19 L5 10 Z" fill="#2f80ed" stroke="#0b2a55" strokeLinejoin="round" />
        </svg>
      </div>
      <p className="text-sm text-muted">Wczytywanie…</p>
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

