"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronDown, Headphones, MessageCircle, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { LlmProviderSwitch } from "@/components/LlmProviderSwitch";
import { HealthStatus, LlmProviderStatus } from "@/types/dojo";

export const ROADMAP_UPDATED_EVENT = "roadmap-progress-updated";

const FREE_PRACTICE_LINKS = [
  { href: "/shadowing", label: "Shadowing Drills", icon: Headphones },
  { href: "/roleplay", label: "Free Roleplay", icon: MessageCircle },
  { href: "/review", label: "FSRS Review", icon: BookOpen },
];

export function Navbar() {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [dueCount, setDueCount] = useState<number>(0);
  const [wordsSpoken, setWordsSpoken] = useState<number>(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isLessonRoute = pathname.startsWith("/lesson");

  useEffect(() => {
    if (isLessonRoute) return;

    const refresh = () => {
      api.health().then(setHealth).catch(() => setHealth(null));
      api
        .listSrsCards(true)
        .then((cards) => setDueCount(cards.length))
        .catch(() => {});
      api
        .getRoadmap()
        .then((rm) => setWordsSpoken(rm.total_words_spoken))
        .catch(() => {});
    };

    refresh();
    window.addEventListener(ROADMAP_UPDATED_EVENT, refresh);
    return () => window.removeEventListener(ROADMAP_UPDATED_EVENT, refresh);
  }, [pathname, isLessonRoute]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  if (isLessonRoute) return null;

  const online = Boolean(health?.status === "ok" && health?.voicevox_online);
  const llmInitialStatus: LlmProviderStatus | null = health
    ? {
        provider: health.llm_provider,
        model: health.llm_model,
        configured: health.llm_configured,
        providers: health.providers,
      }
    : null;

  return (
    <nav className="sticky top-0 z-30 border-b border-[#E6DFD3] bg-[#FAF7F2]/92 backdrop-blur">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
        <Link
          href="/"
          className="flex items-baseline gap-2 font-jp font-bold tracking-tight text-[#1E2421]"
        >
          <span className="text-lg">日本語道場</span>
          <span className="text-xs font-sans font-medium text-[#6A706C]">
            Nihongo Dojo
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          {/* Calm words-spoken progress pill */}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD3] bg-white px-3 py-1 text-xs font-medium text-[#1E2421]">
            <Sparkles className="h-3.5 w-3.5 text-[#3E7B5A]" />
            <span className="tabular-nums">{wordsSpoken}</span>
            <span className="hidden sm:inline text-[#6A706C]">words spoken</span>
          </span>

          {/* Subtle Free Practice dropdown */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#1E2421] hover:bg-[#F3EDE3] transition-colors"
            >
              <span>Free Practice</span>
              {dueCount > 0 && (
                <span className="rounded-full bg-[#3E7B5A] px-1.5 py-0.2 text-[10px] font-semibold text-white">
                  {dueCount}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#6A706C] transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-52 rounded-2xl border border-[#E6DFD3] bg-white p-1.5 shadow-lg"
              >
                {FREE_PRACTICE_LINKS.map(({ href, label, icon: Icon }) => {
                  const active = pathname === href;
                  return (
                    <Link
                      key={href}
                      href={href}
                      role="menuitem"
                      className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#EAF2ED] text-[#2C5A41]"
                          : "text-[#1E2421] hover:bg-[#FAF7F2]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon className="h-3.5 w-3.5 text-[#3E7B5A]" />
                        {label}
                      </span>
                      {href === "/review" && dueCount > 0 && (
                        <span className="rounded-full bg-[#3E7B5A] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {dueCount} due
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-2.5 text-xs text-[#6A706C]">
            <LlmProviderSwitch initialStatus={llmInitialStatus} />
            <div
              className="flex items-center gap-1.5 rounded-full border border-[#E6DFD3] bg-white px-2.5 py-1"
              title={
                online
                  ? "VOICEVOX Ready"
                  : health
                    ? "VOICEVOX Offline"
                    : "Backend API Offline"
              }
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  online
                    ? "bg-[#3E7B5A]"
                    : health
                      ? "bg-amber-500"
                      : "bg-[#C9543F]"
                }`}
              />
              <span className="text-[11px]">
                {online ? "Voice Ready" : health ? "TTS Offline" : "Offline"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
