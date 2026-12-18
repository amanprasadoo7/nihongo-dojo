"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  Check,
  Headphones,
  Lock,
  MessageCircle,
  Play,
  Volume2,
} from "lucide-react";
import { TactileButton } from "@/components/TactileButton";
import { api } from "@/lib/api";
import { RoadmapNode, RoadmapNodeType, RoadmapResponse } from "@/types/dojo";

const NODE_OFFSETS = [0, 54, 0, -54]; // Gentle S-curve horizontal offsets (px)

function nodeIcon(type: RoadmapNodeType) {
  switch (type) {
    case "intro":
      return Volume2;
    case "srs":
      return BookOpen;
    case "shadowing":
      return Headphones;
    case "roleplay":
      return MessageCircle;
  }
}

function nodeTypeLabel(type: RoadmapNodeType) {
  switch (type) {
    case "intro":
      return "Sound Intro";
    case "srs":
      return "Recall Cards";
    case "shadowing":
      return "Shadowing";
    case "roleplay":
      return "Guided Chat";
  }
}

function WindingUnitPath({
  nodes,
  nextNodeId,
}: {
  nodes: RoadmapNode[];
  nextNodeId: string | null;
}) {
  const prefersReduced = useReducedMotion();

  const rowHeight = 128;
  const centerX = 160;
  const svgHeight = Math.max(120, nodes.length * rowHeight);

  const pathD = useMemo(() => {
    if (nodes.length < 2) return "";
    const pts = nodes.map((_, idx) => ({
      x: centerX + NODE_OFFSETS[idx % NODE_OFFSETS.length],
      y: idx * rowHeight + 56,
    }));

    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const midY = (a.y + b.y) / 2;
      d += ` C ${a.x} ${midY}, ${b.x} ${midY}, ${b.x} ${b.y}`;
    }
    return d;
  }, [nodes]);

  return (
    <div className="relative mx-auto w-[320px]" style={{ height: svgHeight }}>
      {/* Winding S-curve path connecting nodes */}
      {pathD && (
        <svg
          aria-hidden="true"
          viewBox={`0 0 320 ${svgHeight}`}
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d={pathD}
            fill="none"
            stroke="#E6DFD3"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="6 8"
          />
        </svg>
      )}

      {nodes.map((node, idx) => {
        const xOffset = NODE_OFFSETS[idx % NODE_OFFSETS.length];
        const top = idx * rowHeight + 20;
        const isCompleted = node.status === "completed";
        const isActive = node.id === nextNodeId;
        const isLocked = node.status === "locked";
        const Icon = isCompleted ? Check : isLocked ? Lock : nodeIcon(node.type);

        const circleContent = (
          <div className="relative flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              {/* Slow concentric breathing ring on active Next Step */}
              {isActive && !prefersReduced && (
                <motion.span
                  aria-hidden="true"
                  animate={{ scale: [1, 1.38, 1], opacity: [0.55, 0, 0.55] }}
                  transition={{
                    duration: 2.8,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="absolute h-[70px] w-[70px] rounded-full border-2 border-[#3E7B5A]"
                />
              )}

              <motion.div
                whileTap={!isLocked ? { y: 2 } : undefined}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
                className={[
                  "relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-2 transition-colors",
                  isCompleted
                    ? "border-[#2C5A41] border-b-[4px] bg-[#3E7B5A] text-white"
                    : isActive
                      ? "border-[#2C5A41] border-b-[4px] bg-[#3E7B5A] text-white shadow-md"
                      : isLocked
                        ? "border-[#E6DFD3] bg-[#F3EDE3] text-[#6A706C]/70"
                        : "border-[#E6DFD3] border-b-[4px] bg-white text-[#1E2421] hover:border-[#3E7B5A]",
                ].join(" ")}
              >
                <Icon className="h-6 w-6" />
              </motion.div>
            </div>

            <div className="mt-2 w-48 text-center">
              <div
                className={`text-sm font-semibold leading-tight ${
                  isLocked ? "text-[#6A706C]" : "text-[#1E2421]"
                }`}
              >
                {node.title}
              </div>
              <div className="mt-0.5 text-[11px] text-[#6A706C]">
                {nodeTypeLabel(node.type)} · {node.estimated_minutes} min
              </div>
              {isActive && (
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#EAF2ED] border border-[#3E7B5A]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#2C5A41]">
                  <Play className="h-2.5 w-2.5 fill-current" /> Continue
                </span>
              )}
            </div>
          </div>
        );

        return (
          <div
            key={node.id}
            style={{
              top,
              left: "50%",
              transform: `translateX(calc(-50% + ${xOffset}px))`,
            }}
            className="absolute"
          >
            {isLocked ? (
              <div
                aria-disabled="true"
                className="cursor-not-allowed opacity-70 select-none"
                title="Complete the previous step to unlock"
              >
                {circleContent}
              </div>
            ) : (
              <Link
                href={`/lesson/${node.id}`}
                className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7B5A] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FAF7F2]"
              >
                {circleContent}
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function ZenPathHomePage() {
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getRoadmap()
      .then((data) => {
        setRoadmap(data);
        setError(null);
      })
      .catch((e) => {
        setError(
          e instanceof Error ? e.message : "Could not reach FastAPI backend"
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const nextNode = useMemo(() => {
    if (!roadmap?.next_node_id) return null;
    for (const unit of roadmap.units) {
      const found = unit.nodes.find((n) => n.id === roadmap.next_node_id);
      if (found) return { unit, node: found };
    }
    return null;
  }, [roadmap]);

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-8">
      {/* Calm hero + single Next Step CTA */}
      <header className="rounded-3xl border border-[#E6DFD3] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-jp text-2xl font-bold text-[#1E2421]">
              Your Zen Path
            </h1>
            <p className="text-sm text-[#6A706C] max-w-md">
              Speak Japanese from Day 1, one calm step at a time—no timers, no
              hearts, and gentle Hiragana along the way.
            </p>
          </div>
          {roadmap && (
            <div className="rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] px-3.5 py-2 text-right">
              <div className="text-[11px] font-medium text-[#6A706C]">
                Path Progress
              </div>
              <div className="text-base font-bold text-[#3E7B5A] tabular-nums">
                {roadmap.completed_nodes} / {roadmap.total_nodes}
              </div>
            </div>
          )}
        </div>

        {nextNode && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3E7B5A]/25 bg-[#EAF2ED]/70 px-4 py-3">
            <div>
              <div className="text-[11px] font-semibold text-[#2C5A41]">
                Up Next · {nextNode.unit.title}
              </div>
              <div className="text-sm font-semibold text-[#1E2421]">
                {nextNode.node.title}
              </div>
            </div>
            <Link href={`/lesson/${nextNode.node.id}`}>
              <TactileButton variant="primary" size="md">
                <Play className="h-4 w-4 fill-current" />
                Continue
              </TactileButton>
            </Link>
          </div>
        )}
      </header>

      {error && (
        <div className="rounded-2xl border border-[#C9543F]/40 bg-[#FBECE9] p-4 text-sm text-[#9E3E2D]">
          <strong>Backend unreachable:</strong> {error}. Start FastAPI on{" "}
          <code className="font-mono text-xs">http://localhost:8000</code> and
          refresh.
        </div>
      )}

      {loading && (
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-3xl border border-[#E6DFD3] bg-white/70"
            />
          ))}
        </div>
      )}

      {roadmap?.units.map((unit) => (
        <section key={unit.id} className="space-y-4">
          {/* Unit Header Card */}
          <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#3E7B5A]">
                  Unit {unit.order}
                </div>
                <h2 className="font-jp text-lg font-bold text-[#1E2421]">
                  {unit.title}
                </h2>
                <p className="text-xs text-[#6A706C] mt-0.5">{unit.subtitle}</p>
              </div>
              <span className="shrink-0 rounded-full border border-[#E6DFD3] bg-[#FAF7F2] px-2.5 py-1 text-xs font-medium text-[#6A706C] tabular-nums">
                {unit.completed_count}/{unit.total_count}
              </span>
            </div>

            {/* Drip-fed Hiragana Strip */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-[#6A706C] mr-1">
                {unit.hiragana_label}:
              </span>
              {unit.hiragana.map((kana) => (
                <span
                  key={kana}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6DFD3] bg-[#FAF7F2] font-jp text-sm font-medium text-[#1E2421]"
                >
                  {kana}
                </span>
              ))}
            </div>
          </div>

          <WindingUnitPath
            nodes={unit.nodes}
            nextNodeId={roadmap.next_node_id}
          />
        </section>
      ))}
    </main>
  );
}
