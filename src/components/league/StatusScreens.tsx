"use client";

import { useState, useSyncExternalStore } from "react";
import { DEFAULT_LOADING_ICON, readLoadingIcon } from "@/lib/loadingIcon";
import { Button } from "@/components/ui/Button";
import { SantaHat } from "@/components/ui/SantaHat";
import { useLeague } from "./LeagueProvider";

const noSubscribe = () => () => {};

/** Płatki śniegu w motywie świątecznym: [left %, czas spadania s, przesunięcie s, średnica px]. */
const FLAKES: [number, number, number, number][] = [
  [4, 2.4, 0.2, 5],
  [14, 3.6, 2.1, 3],
  [23, 2.4, 1.2, 5],
  [33, 3.6, 3.3, 4],
  [44, 2.4, 0.7, 5],
  [53, 3.6, 2.6, 3],
  [62, 2.4, 1.8, 4],
  [71, 3.6, 0.4, 4],
  [80, 2.4, 1.0, 5],
  [89, 3.6, 1.5, 3],
  [96, 2.4, 2.2, 4],
  [9, 3.6, 1.0, 4],
  [38, 3.6, 0.1, 3],
  [58, 3.6, 3.0, 4],
  [27, 2.4, 0.5, 4],
  [85, 3.6, 2.8, 3],
];

/** Bałwan w zaspie (motyw świąteczny): schyla się, gdy nadlatuje rzutka. */
function Snowman() {
  return (
    <div className="ld-snowman">
      <svg className="ld-sm-body" viewBox="0 0 62 84">
        <circle cx="26" cy="64" r="19" fill="var(--sm-fill)" stroke="var(--sm-edge)" strokeWidth="1.4" />
        <circle cx="26" cy="58" r="1.8" fill="#1b211e" />
        <circle cx="26" cy="67" r="1.8" fill="#1b211e" />
        <circle cx="26" cy="76" r="1.8" fill="#1b211e" />
      </svg>
      <svg className="ld-sm-top" viewBox="0 0 62 84">
        <circle cx="26" cy="35" r="13" fill="var(--sm-fill)" stroke="var(--sm-edge)" strokeWidth="1.4" />
        <path d="M14 43 Q26 50 38 43 L38 47 Q26 54 14 47 Z" fill="#d42f3c" />
        <path d="M33 46 l5 12 l-5 1 z" fill="#a51f2b" />
        <g className="ld-sm-eyes">
          <circle cx="23" cy="31" r="1.7" fill="#1b211e" />
          <circle cx="31" cy="31" r="1.7" fill="#1b211e" />
        </g>
        <path d="M31 35 L48 37.5 L31 39.5 Z" fill="#f08a24" stroke="#c96513" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M22 40 q4 2.5 8 0" stroke="#1b211e" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <rect x="15" y="19" width="22" height="3.5" rx="1" fill="#1b211e" />
        <rect x="18" y="6" width="16" height="14" rx="1.5" fill="#1b211e" />
        <rect x="18" y="15" width="16" height="3" fill="#d42f3c" />
      </svg>
    </div>
  );
}

/**
 * Ładowanie: ikonka gracza przeskakuje nad lecącą rzutką (style .ld-* w globals.css).
 * W motywie świątecznym: pada śnieg, ikonka ma czapkę Mikołaja, a bałwan w zaspie
 * schyla się przed rzutką.
 */
export function Loading() {
  // Na serwerze i przy hydratacji kogut, zaraz potem ikonka gracza z lokalnej kopii ligi.
  const icon = useSyncExternalStore(noSubscribe, readLoadingIcon, () => DEFAULT_LOADING_ICON);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2" role="status" aria-busy>
      <div className="ld" aria-hidden>
        {/* Śnieg, zaspa, bałwan i czapka widać tylko w motywie świątecznym (CSS: :root[data-festive]). */}
        <div className="ld-snow">
          {FLAKES.map(([left, dur, delay, size], i) => (
            <i
              key={i}
              style={{
                left: `${left}%`,
                width: size,
                height: size,
                animationDuration: `${dur}s`,
                animationDelay: `-${delay}s`,
              }}
            />
          ))}
        </div>
        <div className="ld-ground" />
        <div className="ld-drift" />
        <Snowman />
        <div className="ld-shadow" />
        <div className="ld-runner">
          {icon}
          <SantaHat />
        </div>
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
