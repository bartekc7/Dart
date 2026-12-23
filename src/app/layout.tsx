import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { LeagueProvider } from "@/components/league/LeagueProvider";
import { DuelProvider } from "@/components/duel/DuelProvider";
import { TapFlash } from "@/components/ui/TapFlash";
import { PushSync } from "@/components/PushSync";
import { AppOpenPing } from "@/components/AppOpenPing";
import { themeInitScript } from "@/lib/theme";
import { festiveInitScript } from "@/lib/festive";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Dart – licznik punktów",
  description: "Prosty licznik rozgrywek w darta dla naszego zespołu.",
  appleWebApp: { capable: true, title: "Dart", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0f1412" },
    { media: "(prefers-color-scheme: light)", color: "#f5f1e6" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pl"
      data-theme="system"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript + festiveInitScript }} />
      </head>
      <body className="min-h-full">
        <TapFlash />
        <AppOpenPing />
        <PushSync />
        {/* Kolumna o szerokości telefonu; ekrany oznaczone klasą .wide (gra, start)
            rozkładają się na dwie kolumny na tablecie i komputerze. */}
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 md:px-6 md:has-[.wide]:max-w-6xl pt-[calc(max(1rem,env(safe-area-inset-top))+0.75rem)] pb-[max(1rem,env(safe-area-inset-bottom))]">
          <LeagueProvider>
            <DuelProvider>{children}</DuelProvider>
          </LeagueProvider>
        </div>
      </body>
    </html>
  );
}
