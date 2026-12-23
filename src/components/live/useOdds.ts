"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { countsDown } from "@/lib/game/modes";
import { undoLastTurn } from "@/lib/game/engine";
import { decimalOdds, winChances, type OddsData } from "@/lib/game/odds";
import type { GameState, PlayerId } from "@/lib/game/types";

export interface PlayerOdds {
  odds: number;
  /** Czy ostatnia seria podniosła (1), czy obniżyła (-1) kurs. */
  change: number;
}

/** Kursy na wygraną w podglądzie. Historię pobiera raz, a po każdej serii liczy kursy na tym telefonie. */
export function useOdds(state: GameState): Map<PlayerId, PlayerOdds> | null {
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
  return useMemo(() => {
    const now = data && winChances(state, data);
    if (!now) return null;
    const before = state.turns.length ? winChances(undoLastTurn(state), data) : null;
    return new Map(
      [...now].map(([id, chance]) => {
        const odds = decimalOdds(chance);
        return [id, { odds, change: before ? Math.sign(odds - decimalOdds(before.get(id)!)) : 0 }];
      }),
    );
  }, [state, data]);
}
