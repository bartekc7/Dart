import { AppHeader } from "@/components/ui/AppHeader";
import { ReleaseItems } from "@/components/WhatsNew";
import { groupByDay, RELEASES } from "@/lib/whatsNew";

export const metadata = { title: "Co nowego – Dart" };

export default function WhatsNewPage() {
  return (
    <main className="flex flex-1 flex-col gap-6">
      <AppHeader title="🎉 Co nowego" backHref="/opcje" />
      {groupByDay(RELEASES).map((d) => (
        <section key={d.key} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{d.date}</h2>
          <ReleaseItems items={d.items} />
        </section>
      ))}
    </main>
  );
}
