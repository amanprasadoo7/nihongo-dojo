"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Headphones, Lock, Mic, Unlock } from "lucide-react";
import { api } from "@/lib/api";
import { MistakeRecord, ScenarioRecord } from "@/types/dojo";

export default function ScenariosHomePage() {
  const [scenarios, setScenarios] = useState<ScenarioRecord[]>([]);
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [sList, mList] = await Promise.all([
        api.listScenarios(),
        api.listMistakes(),
      ]);
      setScenarios(sList);
      setMistakes(mList);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to reach FastAPI backend");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUnlock = async (id: string) => {
    await api.unlockScenario(id);
    await loadData();
  };

  const stages = [0, 1];

  return (
    <main className="mx-auto max-w-5xl p-6 space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Phase 1 Curriculum: Zero → JLPT N5</h1>
        <p className="text-sm text-zinc-400">
          Shadow a scenario at 0.8x–1.0x first, then run voice roleplay to clear its mastery gate and unlock the next module.
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-rose-800 bg-rose-950/60 p-4 text-sm text-rose-200">
          <strong>Backend unreachable:</strong> {error}. Start FastAPI on{" "}
          <code>http://localhost:8000</code> and refresh.
        </div>
      )}

      {mistakes.length > 0 && (
        <section className="rounded-xl border border-amber-800/50 bg-amber-950/20 p-4 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Active Recurring Mistakes (Auto-Injected Into Future Roleplays)
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {mistakes.slice(0, 4).map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/80 p-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-rose-300">[{m.category}] </span>
                  <span className="text-zinc-200">{m.error_pattern}</span>
                  <p className="text-zinc-400 mt-0.5">{m.explanation_en}</p>
                </div>
                <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                  ×{m.times_seen}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {stages.map((stage) => {
        const items = scenarios.filter((s) => s.stage === stage);
        if (!items.length) return null;
        return (
          <section key={stage} className="space-y-3">
            <h2 className="text-lg font-semibold text-zinc-200">
              {stage === 0
                ? "Stage 0: Sound & Script Foundation (Pre-N5)"
                : "Stage 1: Everyday Survival & Early Workplace (JLPT N5)"}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {items.map((sc) => (
                <div
                  key={sc.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                    sc.is_unlocked
                      ? "border-zinc-800 bg-zinc-900/90"
                      : "border-zinc-900 bg-zinc-950 opacity-70"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] uppercase tracking-wider text-emerald-300">
                        {sc.jlpt_level} · {sc.category}
                      </span>
                      {sc.passed_gate ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Passed
                        </span>
                      ) : !sc.is_unlocked ? (
                        <button
                          onClick={() => handleUnlock(sc.id)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-zinc-800"
                          title="Manually unlock this scenario"
                        >
                          <Lock className="w-3 h-3" /> Unlock
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                          <Unlock className="w-3 h-3" /> Ready
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-zinc-100">{sc.title}</h3>
                    <p className="text-xs text-zinc-400">
                      Persona: {sc.spec.ai_persona.role}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <Link
                      href={`/shadowing?scenario=${sc.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/70 px-3 py-2 text-xs font-medium hover:bg-zinc-700"
                    >
                      <Headphones className="w-3.5 h-3.5" /> Shadow
                    </Link>
                    {sc.is_unlocked ? (
                      <Link
                        href={`/roleplay?scenario=${sc.id}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                      >
                        <Mic className="w-3.5 h-3.5" /> Roleplay
                      </Link>
                    ) : (
                      <button
                        onClick={() => handleUnlock(sc.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-2 text-xs text-zinc-400 hover:bg-zinc-900"
                      >
                        <Lock className="w-3.5 h-3.5" /> Unlock to Play
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </main>
  );
}
