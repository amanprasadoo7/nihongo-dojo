"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LlmProviderSwitch } from "@/components/LlmProviderSwitch";
import { HealthStatus, LlmProviderStatus } from "@/types/dojo";

const LINKS = [
  { href: "/", label: "Scenarios" },
  { href: "/shadowing", label: "Shadowing" },
  { href: "/roleplay", label: "Roleplay" },
  { href: "/review", label: "FSRS Review" },
];

export function Navbar() {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [dueCount, setDueCount] = useState<number>(0);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
    api
      .listSrsCards(true)
      .then((cards) => setDueCount(cards.length))
      .catch(() => {});
  }, [pathname]);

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
    <nav className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold tracking-tight text-zinc-100">
          日本語道場 <span className="text-xs font-normal text-zinc-400">Nihongo Dojo</span>
        </Link>

        <div className="flex items-center gap-1 text-sm">
          {LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  active
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                {link.label}
                {link.href === "/review" && dueCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {dueCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <div className="hidden sm:flex items-center gap-3 text-xs text-zinc-400">
          <LlmProviderSwitch initialStatus={llmInitialStatus} />
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                online
                  ? "bg-emerald-400"
                  : health
                    ? "bg-amber-400"
                    : "bg-rose-500"
              }`}
            />
            {online
              ? "VOICEVOX Ready"
              : health
                ? "VOICEVOX Offline"
                : "API Offline"}
          </div>
        </div>
      </div>
    </nav>
  );
}
