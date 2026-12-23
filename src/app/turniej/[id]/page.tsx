import { Suspense } from "react";
import { Loading } from "@/components/league/StatusScreens";
import { TournamentScreen } from "@/components/tournament/TournamentScreen";
import { AppHeader } from "@/components/ui/AppHeader";

export const metadata = { title: "Turniej – Dart" };

export default function TournamentPage({ params }: PageProps<"/turniej/[id]">) {
  return (
    <main className="flex flex-1 flex-col">
      <AppHeader title="Turniej" backHref="/" />
      <Suspense fallback={<Loading />}>
        {params.then(({ id }) => (
          <TournamentScreen id={decodeURIComponent(id)} />
        ))}
      </Suspense>
    </main>
  );
}
