import { AppHeader } from "@/components/ui/AppHeader";
import { MonthView } from "@/components/league/PlayerOfMonth";

export const metadata = { title: "Gracz miesiąca – Dart" };

export default function MonthPage() {
  return (
    <main className="flex flex-1 flex-col gap-5">
      <AppHeader title="Gracz miesiąca" backHref="/" />
      <MonthView />
    </main>
  );
}
