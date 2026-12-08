export interface JapaneseToken {
  surface: string;
  reading_hira: string;
  lemma: string;
  pos: string;
  accent_type: string | null;
  needs_furigana: boolean;
}

export interface VoicevoxMora {
  text: string;
  pitch: number;
  vowel_length: number;
}

export interface AccentPhrase {
  accent: number;
  moras: VoicevoxMora[];
  is_interrogative: boolean;
}

export interface GrammarCorrection {
  category: "particle" | "conjugation" | "keigo" | "vocab" | string;
  original_segment: string;
  corrected_segment: string;
  explanation_en: string;
}

export interface ShadowingLine {
  ja: string;
  en: string;
  focus: string;
}

export interface ScenarioSpec {
  id: string;
  stage: number;
  jlpt_level: string;
  category: string;
  title: string;
  register_target: string;
  voicevox_speaker_id: number;
  ai_persona: {
    role: string;
    speaking_style: string;
    max_turns: number;
    opening_line_ja: string;
    opening_line_en: string;
  };
  user_objectives: string[];
  target_grammar: string[];
  key_vocab: string[];
  shadowing_seed_lines: ShadowingLine[];
}

export interface ScenarioRecord {
  id: string;
  stage: number;
  jlpt_level: string;
  category: string;
  title: string;
  register_target: string;
  voicevox_speaker_id: number;
  unlock_requires: string[];
  is_unlocked: boolean;
  best_score: number | null;
  passed_gate: boolean;
  session_count: number;
  spec: ScenarioSpec;
}

export interface OpeningTurn {
  type: "opening_turn";
  turn_id: number;
  ai: {
    text_ja: string;
    text_en: string;
    tokens: JapaneseToken[];
    accent_phrases: AccentPhrase[];
    audio_base64: string;
    audio_path: string | null;
  };
}

export interface TurnResult {
  type: "turn_result";
  user_turn_id: number;
  ai_turn_id: number;
  user: {
    text_ja: string;
    tokens: JapaneseToken[];
    corrections: GrammarCorrection[];
    natural_alternative_ja: string | null;
  };
  ai: {
    text_ja: string;
    text_en: string;
    tokens: JapaneseToken[];
    accent_phrases: AccentPhrase[];
    audio_base64: string;
    audio_path: string | null;
  };
  completed_objectives: string[];
  session_complete: boolean;
  passed_gate: boolean;
  score: number | null;
  newly_unlocked: string[];
}

export interface ShadowingResponse {
  text_ja: string;
  tokens: JapaneseToken[];
  accent_phrases: AccentPhrase[];
  audio_base64: string;
  cached?: boolean;
}

export interface MistakeRecord {
  id: number;
  category: string;
  error_pattern: string;
  user_utterance: string;
  corrected_utterance: string;
  explanation_en: string;
  times_seen: number;
  last_seen_at: string;
}

export interface SrsCardRecord {
  id: string;
  source_turn_id: number | null;
  target_word: string;
  reading_hira: string;
  pitch_pattern: string | null;
  meaning_en: string;
  sentence_ja: string;
  sentence_en: string;
  audio_path: string | null;
  audio_base64: string | null;
  due: string;
  fsrs_state: Record<string, unknown>;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
}

export type LlmProvider = "gemini" | "groq";

export interface LlmProviderInfo {
  configured: boolean;
  model: string;
}

export interface LlmProviderStatus {
  provider: LlmProvider;
  model: string;
  configured: boolean;
  providers: Record<LlmProvider, LlmProviderInfo>;
}

export interface HealthStatus {
  status: string;
  voicevox_online: boolean;
  gemini_configured: boolean;
  groq_configured: boolean;
  llm_provider: LlmProvider;
  llm_model: string;
  llm_configured: boolean;
  providers: Record<LlmProvider, LlmProviderInfo>;
  asr_model: string;
}
