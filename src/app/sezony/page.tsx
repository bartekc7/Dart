import { AppHeader } from "@/components/ui/AppHeader";
import { SeasonsView } from "@/components/league/Seasons";

export const metadata = { title: "Sezony – Dart" };

export default function SeasonsPage() {
  return (
    <main className="flex flex-1 flex-col gap-5">
      <AppHeader title="Sezony" backHref="/" />
      <SeasonsView />
    </main>
  );
}
