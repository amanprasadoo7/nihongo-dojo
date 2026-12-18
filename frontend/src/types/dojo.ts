export type ScriptMode = "romaji_kana" | "kana_furigana" | "native";

export interface JapaneseToken {
  surface: string;
  reading_hira: string;
  romaji?: string;
  lemma: string;
  pos: string;
  accent_type: string | null;
  needs_furigana: boolean;
  meaning_en?: string | null;
}

export interface HintChip {
  jp: string;
  romaji: string;
  en: string;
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
    hint_chips?: HintChip[];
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
    hint_chips?: HintChip[];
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

export type RoadmapNodeType = "intro" | "srs" | "shadowing" | "roleplay";
export type RoadmapNodeStatus = "locked" | "available" | "completed";

export interface SoundIntroItem {
  ja: string;
  hira: string;
  romaji: string;
  en: string;
  sound_note: string;
  syllables: string[];
}

export interface RoadmapSrsSeed {
  id: string;
  target_word: string;
  reading_hira: string;
  meaning_en: string;
  sentence_ja: string;
  sentence_en: string;
  pitch_pattern: string | null;
}

export interface RoadmapNode {
  id: string;
  unit_id: string;
  type: RoadmapNodeType;
  title: string;
  subtitle: string;
  estimated_minutes: number;
  status: RoadmapNodeStatus;
  completed_at: string | null;
  words_spoken: number;
  speaker_id?: number;
  speed_scale?: number;
  items?: SoundIntroItem[];
  lines?: ShadowingLine[];
  seed_cards?: RoadmapSrsSeed[];
  scenario_id?: string;
  guided_mode?: boolean;
  max_turns?: number;
  hints_hidden_by_default?: boolean;
  opening_hint_chips?: HintChip[];
}

export interface RoadmapUnit {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  hiragana: string[];
  hiragana_label: string;
  nodes: RoadmapNode[];
  completed_count: number;
  total_count: number;
}

export interface RoadmapResponse {
  title: string;
  units: RoadmapUnit[];
  total_words_spoken: number;
  completed_nodes: number;
  total_nodes: number;
  next_node_id: string | null;
}

export interface CompleteNodeResponse {
  node_id: string;
  status: string;
  completed_at: string;
  newly_unlocked_node_id: string | null;
  total_words_spoken: number;
}

export interface AsrTranscribeResponse {
  transcript_ja: string;
  romaji: string;
  tokens: JapaneseToken[];
  expected_ja: string;
}
