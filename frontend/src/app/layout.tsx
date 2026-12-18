import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Zen_Maru_Gothic } from "next/font/google";
import { MotionConfig } from "framer-motion";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const zenMaru = Zen_Maru_Gothic({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-zen-maru",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Nihongo Dojo — Zen Path Japanese Trainer",
  description: "Calm, speaking-first Japanese learning path for absolute beginners",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${zenMaru.variable}`}>
      <body className="min-h-screen bg-[#FAF7F2] text-[#1E2421] antialiased selection:bg-[#EAF2ED] selection:text-[#1E2421]">
        <MotionConfig reducedMotion="user">
          <Navbar />
          {children}
        </MotionConfig>
      </body>
    </html>
  );
}
