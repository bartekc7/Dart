import { AppHeader } from "@/components/ui/AppHeader";
import { VoiceTest } from "@/components/voice/VoiceTest";

export const metadata = { title: "Sprawdź, jak cię słyszę – Dart" };

export default function VoiceTestPage() {
  return (
    <main className="flex flex-1 flex-col gap-4">
      <AppHeader title="Sprawdź, jak cię słyszę" backHref="/opcje" />
      <VoiceTest />
    </main>
  );
}
