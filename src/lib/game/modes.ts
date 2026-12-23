/** Rodzaje gier na eliminację (obok zwykłej gry „do równego”). Bez Reacta i bez bazy. */
export type GameMode = "killer" | "survival";

export interface ModeInfo {
  name: string;
  /** Ile żyć ma gracz na start. */
  lives: number;
  /** Ilu graczy przegrywa rundę, gdy gra jeszcze `alive` osób. */
  losers: (alive: number) => number;
  /** Zasady w dwóch zdaniach (ekran nowej gry). */
  rules: string;
}

export const MODES: Record<GameMode, ModeInfo> = {
  killer: {
    name: "Killer",
    lives: 3,
    losers: (alive) => Math.max(1, Math.floor(alive / 2)),
    rules: "Każdy ma 3 życia. Po każdej rundzie słabsza połowa traci jedno. Wygrywa ostatni gracz z życiem.",
  },
  survival: {
    name: "Przetrwanie",
    lives: 1,
    losers: () => 1,
    rules: "Po każdej rundzie odpada osoba z najmniejszą liczbą punktów. Wygrywa ostatni gracz.",
  },
};

export function isGameMode(v: unknown): v is GameMode {
  return v === "killer" || v === "survival";
}

/** „Gra do 101” albo „Killer” – nazwa gry na ekranach i w powiadomieniu. */
export function gameTitle(mode: GameMode | undefined, target: number): string {
  return mode ? MODES[mode].name : `Gra do ${target}`;
}
