import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nihongo Dojo — Speaking-First Japanese Trainer",
  description: "Shadowing, AI Voice Roleplay, Pitch Accent, and FSRS-7 SRS",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
        <Navbar />
        {children}
      </body>
    </html>
  );
}
