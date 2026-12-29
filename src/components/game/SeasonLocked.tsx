"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button, ButtonLink } from "@/components/ui/Button";
import { SEASON_LOCKED } from "@/lib/game/gala";
import type { GameState } from "@/lib/game/types";
import { removeLive } from "@/lib/live/publish";

/** Zamiast nowej gry po rozstrzygnięciu sezonu (ostatni dzień od 16:00). `game` – skład przygotowany wcześniej, który już nie ruszy. */
export function SeasonLocked({ game, onChange }: { game: GameState | null; onChange: (g: GameState | null) => void }) {
  const router = useRouter();
  return (
    <main className="flex flex-1 flex-col gap-6">
      <AppHeader title="Nowa gra" backHref="/" />
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface p-6 text-center ring-1 ring-line">
        <span aria-hidden className="text-5xl">🔒</span>
        <p className="text-balance text-lg font-semibold">{SEASON_LOCKED}</p>
      </div>
      {game ? (
        <Button
          onClick={() => {
            removeLive(game.id);
            onChange(null);
            router.push("/");
          }}
        >
          Anuluj przygotowaną grę
        </Button>
      ) : (
        <ButtonLink href="/1na1" variant="secondary">
          1 na 1 ›
        </ButtonLink>
      )}
    </main>
  );
}
