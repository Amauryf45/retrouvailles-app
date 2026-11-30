import type { Metadata, Viewport } from "next";
import { Sora, Unbounded } from "next/font/google";
import { Sky } from "@/components/Sky";
import "./globals.css";

const unbounded = Unbounded({ subsets: ["latin"], variable: "--font-unbounded" });
const sora = Sora({ subsets: ["latin"], variable: "--font-sora" });

export const metadata: Metadata = {
  title: "Les Retrouvailles",
  description: "Un weekend pour réunir les amis de toutes les époques.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#05071a", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${unbounded.variable} ${sora.variable}`}>
      <body className="font-sans antialiased">
        <Sky />
        {children}
      </body>
    </html>
  );
}
