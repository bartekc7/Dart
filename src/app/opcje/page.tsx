import { AppHeader } from "@/components/ui/AppHeader";
import { InstallGuide } from "@/components/InstallGuide";
import { ThemePicker } from "@/components/ThemePicker";
import { FestivePicker } from "@/components/FestivePicker";
import { EntryModePicker, OrderModePicker } from "@/components/EntryModePicker";
import { DartInputPicker } from "@/components/DartInputPicker";
import { PushPicker } from "@/components/PushPicker";
import { VoicePicker } from "@/components/VoicePicker";
import { VoiceInputPicker } from "@/components/VoiceInputPicker";
import { WhatsNewLink } from "@/components/WhatsNew";
import { MyName } from "@/components/league/MyName";

export const metadata = { title: "Opcje – Dart" };

export default function OptionsPage() {
  return (
    <main className="flex flex-1 flex-col gap-6">
      <AppHeader title="Opcje" backHref="/" />
      <WhatsNewLink />
      <MyName />
      <PushPicker />
      <EntryModePicker />
      <OrderModePicker />
      <DartInputPicker />
      <VoiceInputPicker />
      <VoicePicker />
      <ThemePicker />
      <FestivePicker />
      <InstallGuide />
    </main>
  );
}
