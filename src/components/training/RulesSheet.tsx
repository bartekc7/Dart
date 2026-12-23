"use client";

import { RulesDialog } from "@/components/ui/RulesDialog";
import { MODE_BY_ID, type TrainingMode } from "@/lib/training";

/** Zasady trybu: krótko, z przykładem. Pokazujemy same przy pierwszym treningu w tym trybie. */
export function RulesSheet({ mode, onClose, first }: { mode: TrainingMode; onClose: () => void; first?: boolean }) {
  const m = MODE_BY_ID[mode];
  return (
    <RulesDialog
      icon={m.icon}
      title={first ? `${m.name} – jak to działa?` : m.name}
      rules={m.rules}
      button={first ? "Zaczynam" : "Rozumiem"}
      onClose={onClose}
    />
  );
}
