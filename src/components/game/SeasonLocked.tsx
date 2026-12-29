"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { SEASON_LOCKED } from "@/lib/game/gala";
import type { GameState } from "@/lib/game/types";
import { removeLive } from "@/lib/live/publish";

/** Skład przygotowany przed rozstrzygnięciem sezonu, który już nie ruszy. */
export function SeasonLocked({ game, onChange }: { game: GameState; onChange: (g: GameState | null) => void }) {
  const router = useRouter();
  return (
    <main className="flex flex-1 flex-col gap-6">
      <AppHeader title="Nowa gra" backHref="/" />
      <p className="text-balance rounded-2xl bg-surface p-6 text-center text-lg font-semibold ring-1 ring-line">🔒 {SEASON_LOCKED}</p>
      <Button
        onClick={() => {
          removeLive(game.id);
          onChange(null);
          router.push("/");
        }}
      >
        Anuluj przygotowaną grę
      </Button>
    </main>
  );
}
