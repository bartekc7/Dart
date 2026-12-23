"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/Field";
import { api, type ApiError } from "@/lib/api";
import { gameTitle } from "@/lib/game/modes";
import type { GameInvite } from "@/lib/server/league";

/** Odpowiedź na zaproszenie do gry ligowej (gram / nie gram). */
export async function answerGame(id: string, yes: boolean) {
  await api(`/api/live/${encodeURIComponent(id)}/answer`, { method: "POST", body: { yes } });
}

/** Karta zaproszenia: kto zaprasza, do ilu, z kim; „Nie gram” / „✓ Gram”. */
export function GameInviteCard({
  invite,
  busy,
  error,
  onAnswer,
}: {
  invite: Pick<GameInvite, "by" | "target" | "mode" | "players">;
  busy?: boolean;
  error?: string | null;
  onAnswer: (yes: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-surface p-4 shadow-2xl ring-1 ring-line">
      <div className="rounded-2xl bg-gradient-to-br from-[#14532d] to-[#15803d] px-4 py-5 text-center text-white">
        <p className="text-4xl" aria-hidden>
          🎯
        </p>
        <p className="mt-1 text-2xl">
          <strong>{invite.by}</strong> zaprasza Cię do gry
        </p>
        <p className="mt-1 opacity-90">{gameTitle(invite.mode, invite.target)}</p>
        <p className="mt-1 text-sm opacity-80">{invite.players.join(", ")}</p>
      </div>
      <FormError message={error ?? null} />
      <div className="grid grid-cols-[1fr_1.6fr] gap-2">
        <Button variant="secondary" onClick={() => onAnswer(false)} disabled={busy}>
          Nie gram
        </Button>
        <Button onClick={() => onAnswer(true)} disabled={busy} className="bg-green! shadow-green/20">
          ✓ Gram
        </Button>
      </div>
    </div>
  );
}

/** Okno zaproszenia nad każdym ekranem (jak zaproszenie 1 na 1). */
export function GameInviteDialog({ invite }: { invite: GameInvite }) {
  const router = useRouter();
  const path = usePathname();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    try {
      navigator.vibrate?.([60, 60, 60]);
    } catch {}
  }, []);
  // Na podglądzie tej gry zaproszenie jest w treści.
  const href = `/na-zywo/${encodeURIComponent(invite.id)}`;
  if (hidden || path === href) return null;

  async function onAnswer(yes: boolean) {
    setBusy(true);
    setError(null);
    try {
      await answerGame(invite.id, yes);
      setHidden(true);
      if (yes) router.push(href);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal aria-label="Zaproszenie do gry">
      <div className="w-full max-w-sm">
        <GameInviteCard invite={invite} busy={busy} error={error} onAnswer={onAnswer} />
      </div>
    </div>
  );
}
