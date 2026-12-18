import {
  AsrTranscribeResponse,
  CompleteNodeResponse,
  HealthStatus,
  LlmProvider,
  LlmProviderStatus,
  MistakeRecord,
  RoadmapResponse,
  ScenarioRecord,
  ShadowingResponse,
  SrsCardRecord,
} from "@/types/dojo";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000";

async function jsonFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`API ${res.status}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => jsonFetch<HealthStatus>("/health"),

  getLlmProvider: () => jsonFetch<LlmProviderStatus>("/api/llm/provider"),

  setLlmProvider: (provider: LlmProvider) =>
    jsonFetch<LlmProviderStatus>("/api/llm/provider", {
      method: "POST",
      body: JSON.stringify({ provider }),
    }),

  listScenarios: async () =>
    (await jsonFetch<{ scenarios: ScenarioRecord[] }>("/api/scenarios")).scenarios,

  getScenario: (id: string) => jsonFetch<ScenarioRecord>(`/api/scenarios/${id}`),

  unlockScenario: (id: string) =>
    jsonFetch<{ id: string; is_unlocked: boolean }>(`/api/scenarios/${id}/unlock`, {
      method: "POST",
    }),

  createSession: (scenarioId: string, audioSpeed = 0.95) =>
    jsonFetch<{ session: { id: string }; scenario: ScenarioRecord }>("/api/sessions", {
      method: "POST",
      body: JSON.stringify({
        scenario_id: scenarioId,
        mode: "roleplay",
        scaffolding_level: "full",
        audio_speed: audioSpeed,
      }),
    }),

  synthesizeShadowing: (textJa: string, speakerId: number, speedScale: number) =>
    jsonFetch<ShadowingResponse>("/api/shadowing/synthesize", {
      method: "POST",
      body: JSON.stringify({
        text_ja: textJa,
        speaker_id: speakerId,
        speed_scale: speedScale,
      }),
    }),

  listMistakes: async () =>
    (await jsonFetch<{ mistakes: MistakeRecord[] }>("/api/mistakes")).mistakes,

  resolveMistake: (id: number) =>
    jsonFetch<{ id: number; resolved: boolean }>(`/api/mistakes/${id}/resolve`, {
      method: "POST",
    }),

  listSrsCards: async (dueOnly = false) =>
    (
      await jsonFetch<{ cards: SrsCardRecord[]; count: number }>(
        `/api/srs/cards?due_only=${dueOnly}`
      )
    ).cards,

  createSrsCard: async (payload: {
    source_turn_id?: number | null;
    target_word: string;
    reading_hira: string;
    pitch_pattern: string | null;
    meaning_en?: string;
    sentence_ja: string;
    sentence_en: string;
    audio_path?: string | null;
    due: string;
    fsrs_state: Record<string, unknown>;
  }) =>
    (
      await jsonFetch<{ card: SrsCardRecord }>("/api/srs/cards", {
        method: "POST",
        body: JSON.stringify(payload),
      })
    ).card,

  reviewSrsCard: async (
    cardId: string,
    payload: {
      due: string;
      fsrs_state: Record<string, unknown>;
      reps: number;
      lapses: number;
      state: number;
      last_review: string;
    }
  ) =>
    (
      await jsonFetch<{ card: SrsCardRecord }>(`/api/srs/cards/${cardId}/review`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      })
    ).card,

  getRoadmap: () => jsonFetch<RoadmapResponse>("/api/roadmap"),

  completeRoadmapNode: (nodeId: string, wordsSpoken = 0) =>
    jsonFetch<CompleteNodeResponse>(`/api/roadmap/${nodeId}/complete`, {
      method: "POST",
      body: JSON.stringify({ words_spoken: wordsSpoken }),
    }),

  seedNodeSrs: (nodeId: string) =>
    jsonFetch<{ node_id: string; cards: SrsCardRecord[] }>(
      `/api/roadmap/${nodeId}/seed-srs`,
      { method: "POST" }
    ),

  transcribeAudio: async (
    audioBuffer: ArrayBuffer,
    expectedJa = ""
  ): Promise<AsrTranscribeResponse> => {
    const res = await fetch(
      `${API_URL}/api/asr/transcribe?expected_ja=${encodeURIComponent(expectedJa)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: audioBuffer,
      }
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`ASR ${res.status}: ${detail}`);
    }
    return res.json() as Promise<AsrTranscribeResponse>;
  },
};
