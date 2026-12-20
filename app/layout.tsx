import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import AygBanner from "@/components/AygBanner";
import DemoBar from "@/components/DemoBar";

export const metadata: Metadata = {
  title: "Workshop Repair Tracker | Zero phone tag, instant tap-to-approve extra work",
  description:
    "Send customers a live tracking link, get extra repair work approved in one tap, and keep every vehicle moving. Built for Australian workshops.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f172a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-AU">
      <body className="flex min-h-dvh flex-col bg-slate-100 text-slate-900 antialiased">
        <Suspense fallback={<div className="h-[76px] bg-[#0f172a] sm:h-[52px]" />}>
          <DemoBar />
        </Suspense>
        <main className="flex-1">
          <Suspense fallback={<div className="p-10 text-center text-slate-500">Loading…</div>}>{children}</Suspense>
        </main>
        <AygBanner />
      </body>
    </html>
  );
}
