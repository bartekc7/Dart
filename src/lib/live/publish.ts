"use client";

import { api } from "@/lib/api";
import { clearStoredGame } from "@/lib/game/storage";
import type { GameState } from "@/lib/game/types";

/**
 * Wysyła stan gry do podglądu na żywo. Bez czekania i bez komunikatów:
 * brak sieci nie może przeszkadzać w liczeniu punktów, a kolejna seria
 * i tak wyśle pełny stan. `rev` pilnuje kolejności po stronie serwera.
 */
export function publishLive(game: GameState) {
  if (!game.id) return;
  const id = game.id;
  api<{ cancelled?: boolean }>(`/api/live/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: {
      target: game.settings.target,
      players: game.players.map((p) => p.id),
      turns: game.turns,
      ended: game.endedEarly === true,
      startedAt: game.startedAt,
      rev: Date.now(),
    },
  })
    // Ktoś anulował tę grę (np. jeszcze przed pierwszą serią) – nie liczymy jej dalej.
    .then((out) => {
      if (out?.cancelled) clearStoredGame(id);
    })
    .catch(() => {});
}

export function removeLive(id: string | undefined) {
  if (!id) return;
  api(`/api/live/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
}
