"use client";

import { useEffect } from "react";
import { clearNotifications, syncPush } from "@/lib/push";

/** W tle: odświeża zapis telefonu na powiadomienia i sprząta te, które już widać w aplikacji. */
export function PushSync() {
  useEffect(() => {
    syncPush().catch(() => {});
    const clear = () => {
      if (document.visibilityState === "visible") clearNotifications().catch(() => {});
    };
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, []);
  return null;
}
