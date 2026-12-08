import {
  DefaultScheduler,
  type DefaultSchedulerCardInput,
  type Grade,
  Rating,
} from "ts-fsrs";
import { api } from "@/lib/api";
import { SrsCardRecord } from "@/types/dojo";

export { type Grade, Rating };

let schedulerPromise: Promise<DefaultScheduler<"FSRS-7">> | null = null;

export function getScheduler(): Promise<DefaultScheduler<"FSRS-7">> {
  if (!schedulerPromise) {
    schedulerPromise = DefaultScheduler<"FSRS-7">({
      version: "FSRS-7",
      desiredRetention: 0.9,
      enableShortTerm: true,
      learningSteps: ["1m", "10m"],
      relearningSteps: ["10m"],
    });
  }
  return schedulerPromise;
}

function hydrateCardDates(raw: Record<string, unknown>) {
  const copy: Record<string, unknown> = { ...raw };
  for (const key of ["dueAt", "lastReviewAt", "due", "last_review"]) {
    if (typeof copy[key] === "string") {
      copy[key] = new Date(copy[key] as string);
    }
  }
  return copy;
}

function extractDueIso(cardObj: Record<string, unknown>, fallback: Date): string {
  const val = cardObj.dueAt ?? cardObj.due;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") return new Date(val).toISOString();
  return fallback.toISOString();
}

export async function mineCardToDb(payload: {
  sourceTurnId?: number | null;
  targetWord: string;
  readingHira: string;
  pitchPattern: string | null;
  meaningEn?: string;
  sentenceJa: string;
  sentenceEn: string;
  audioPath?: string | null;
}): Promise<SrsCardRecord> {
  const scheduler = await getScheduler();
  const now = new Date();
  const fsrsCard = scheduler.newCard({ now }) as unknown as Record<string, unknown>;

  return api.createSrsCard({
    source_turn_id: payload.sourceTurnId ?? null,
    target_word: payload.targetWord,
    reading_hira: payload.readingHira,
    pitch_pattern: payload.pitchPattern,
    meaning_en: payload.meaningEn ?? "",
    sentence_ja: payload.sentenceJa,
    sentence_en: payload.sentenceEn,
    audio_path: payload.audioPath ?? null,
    due: extractDueIso(fsrsCard, now),
    fsrs_state: fsrsCard,
  });
}

export async function previewRatings(card: SrsCardRecord) {
  const scheduler = await getScheduler();
  const now = new Date();
  const hasState = card.fsrs_state && Object.keys(card.fsrs_state).length > 0;
  const fsrsCard = hasState
    ? hydrateCardDates(card.fsrs_state)
    : (scheduler.newCard({ now }) as unknown as Record<string, unknown>);

  const outcomes = Array.from(
    scheduler.preview({
      card: fsrsCard as unknown as DefaultSchedulerCardInput<"FSRS-7">,
      now,
    })
  );

  return outcomes.map((item) => {
    const c = item.card as unknown as Record<string, unknown>;
    const dueMs = new Date(extractDueIso(c, now)).getTime() - now.getTime();
    const mins = Math.max(1, Math.round(dueMs / 60000));
    const dueText =
      mins < 60
        ? `${mins}m`
        : mins < 1440
          ? `${Math.round(mins / 60)}h`
          : `${Math.round(mins / 1440)}d`;
    return { grade: item.grade, dueText };
  });
}

export async function submitReviewToDb(
  card: SrsCardRecord,
  grade: Grade
): Promise<SrsCardRecord> {
  const scheduler = await getScheduler();
  const now = new Date();
  const hasState = card.fsrs_state && Object.keys(card.fsrs_state).length > 0;
  const fsrsCard = hasState
    ? hydrateCardDates(card.fsrs_state)
    : (scheduler.newCard({ now }) as unknown as Record<string, unknown>);

  const result = scheduler.review({
    card: fsrsCard as unknown as DefaultSchedulerCardInput<"FSRS-7">,
    grade,
    now,
  });

  const nextCard = result.card as unknown as Record<string, unknown>;
  return api.reviewSrsCard(card.id, {
    due: extractDueIso(nextCard, now),
    fsrs_state: nextCard,
    reps: Number(nextCard.reps ?? card.reps + 1),
    lapses: Number(nextCard.lapses ?? card.lapses),
    state: Number(nextCard.state ?? 0),
    last_review: now.toISOString(),
  });
}
