import { formatDuration } from "@/lib/game/engine";
import { useNow } from "@/lib/useNow";

/**
 * Zegar gry na belce „Rzuca …”: ile minęło od pierwszej rzutki.
 * Liczony z czasu zapisanego w grze, więc na każdym telefonie pokazuje to samo.
 * Przed pierwszą rzutką stoi na 0:00.
 */
export function GameClock({ start, className = "" }: { start: number | null; className?: string }) {
  const now = useNow(start !== null);
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold tabular-nums ${className}`}
      title="Czas gry"
      aria-label={`Czas gry ${formatDuration(start === null ? 0 : now - start)}`}
    >
      <span aria-hidden className="text-[0.8em] opacity-80">⏱</span>
      {formatDuration(start === null ? 0 : now - start)}
    </span>
  );
}
