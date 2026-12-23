"use client";

import { useEffect, useState } from "react";
import { FormError } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { ApiError } from "@/lib/api";
import { useInstall } from "@/lib/install";
import { disablePush, enablePush, pushStatus, type PushStatus } from "@/lib/push";

/** Powiadomienia o zaproszeniu do gry na tym telefonie (domyślnie wyłączone). */
export function PushPicker() {
  const { ready, standalone, platform } = useInstall();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pushStatus().then(setStatus, () => setStatus("unsupported"));
  }, []);

  if (!ready || status === null) return null;

  async function change(on: boolean) {
    setBusy(true);
    setError(null);
    try {
      setStatus(await (on ? enablePush() : disablePush()));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Nie udało się włączyć powiadomień. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="push-title">
      <h2 id="push-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
        Powiadomienia
      </h2>
      {status === "unsupported" ? (
        <p className="rounded-2xl bg-surface p-4 ring-1 ring-line">
          {platform === "ios" && !standalone ? (
            <>
              Na iPhonie powiadomienia o zaproszeniach działają, gdy Dart jest na ekranie początkowym.{" "}
              <a href="#instaluj" className="font-semibold underline">
                Jak go dodać?
              </a>
            </>
          ) : platform === "ios" ? (
            "Powiadomienia wymagają nowszego systemu (iOS 16.4 lub nowszy)."
          ) : (
            "Ta przeglądarka nie obsługuje powiadomień. Na Androidzie użyj Chrome."
          )}
        </p>
      ) : (
        <>
          <Switch on={status === "on"} onChange={change} disabled={busy} label="🔔 Zaproszenia do gry" />
          <p className="mt-2 text-sm text-muted">
            {status === "denied"
              ? "Powiadomienia są zablokowane. Zezwól na nie dla Darta w ustawieniach telefonu, a potem włącz je tutaj."
              : "Telefon da znać, gdy ktoś zaprosi Cię do gry ligowej albo 1 na 1, także gdy jest zablokowany."}
          </p>
        </>
      )}
      <FormError message={error} />
    </section>
  );
}
