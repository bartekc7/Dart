"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { countsDown } from "@/lib/game/modes";
import { winChances, type OddsData } from "@/lib/game/odds";
import type { GameState, PlayerId } from "@/lib/game/types";

/** Szanse na wygraną w podglądzie. Historię pobiera raz, a po każdej serii liczy szanse na tym telefonie. */
export function useOdds(state: GameState): Map<PlayerId, number> | null {
  const players = !state.teams && countsDown(state.mode) ? state.players.map((p) => p.id).join(",") : "";
  const [data, setData] = useState<OddsData | null>(null);
  useEffect(() => {
    if (!players) return;
    let alive = true;
    // Kursy to dodatek: bez nich podgląd działa dalej, więc błędu nie pokazujemy.
    api<OddsData>(`/api/odds?players=${encodeURIComponent(players)}`)
      .then((d) => alive && setData(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [players]);
  return useMemo(() => (data ? winChances(state, data) : null), [state, data]);
}
