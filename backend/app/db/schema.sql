PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS scenarios (
    id                  TEXT PRIMARY KEY,
    stage               INTEGER NOT NULL,
    jlpt_level          TEXT NOT NULL,
    category            TEXT NOT NULL,
    title               TEXT NOT NULL,
    register_target     TEXT NOT NULL,
    voicevox_speaker_id INTEGER NOT NULL DEFAULT 13,
    spec_json           TEXT NOT NULL,
    unlock_requires     TEXT NOT NULL DEFAULT '[]',
    is_unlocked         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
    id                  TEXT PRIMARY KEY,
    scenario_id         TEXT NOT NULL REFERENCES scenarios(id),
    mode                TEXT NOT NULL,
    scaffolding_level   TEXT NOT NULL DEFAULT 'full',
    audio_speed         REAL NOT NULL DEFAULT 1.0,
    register_override   TEXT,
    turn_count          INTEGER NOT NULL DEFAULT 0,
    overall_score       REAL,
    passed_gate         INTEGER NOT NULL DEFAULT 0,
    started_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    ended_at            TEXT
);

CREATE TABLE IF NOT EXISTS turns (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id          TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    turn_index          INTEGER NOT NULL,
    speaker             TEXT NOT NULL,
    text_ja             TEXT NOT NULL,
    text_en             TEXT,
    tokens_json         TEXT NOT NULL DEFAULT '[]',
    accent_phrases_json TEXT,
    corrections_json    TEXT,
    natural_alt_ja      TEXT,
    audio_path          TEXT,
    created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS mistakes_log (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id          TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    category            TEXT NOT NULL,
    error_pattern       TEXT NOT NULL,
    user_utterance      TEXT NOT NULL,
    corrected_utterance TEXT NOT NULL,
    explanation_en      TEXT NOT NULL,
    times_seen          INTEGER NOT NULL DEFAULT 1,
    resolved            INTEGER NOT NULL DEFAULT 0,
    last_seen_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS srs_cards (
    id                  TEXT PRIMARY KEY,
    source_turn_id      INTEGER REFERENCES turns(id) ON DELETE SET NULL,
    target_word         TEXT NOT NULL,
    reading_hira        TEXT NOT NULL DEFAULT '',
    pitch_pattern       TEXT,
    meaning_en          TEXT NOT NULL DEFAULT '',
    sentence_ja         TEXT NOT NULL,
    sentence_en         TEXT NOT NULL DEFAULT '',
    audio_path          TEXT,
    due                 TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    fsrs_state_json     TEXT NOT NULL DEFAULT '{}',
    reps                INTEGER NOT NULL DEFAULT 0,
    lapses              INTEGER NOT NULL DEFAULT 0,
    state               INTEGER NOT NULL DEFAULT 0,
    last_review         TEXT
);

CREATE TABLE IF NOT EXISTS shadowing_cache (
    cache_key           TEXT PRIMARY KEY,
    text_ja             TEXT NOT NULL,
    speaker_id          INTEGER NOT NULL,
    speed_scale         REAL NOT NULL,
    audio_path          TEXT NOT NULL,
    tokens_json         TEXT NOT NULL,
    accent_phrases_json TEXT NOT NULL,
    created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS user_progress (
    node_id             TEXT PRIMARY KEY,
    unit_id             TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'locked',
    completed_at        TEXT,
    words_spoken        INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_mistakes_active ON mistakes_log(resolved, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_srs_due ON srs_cards(due);
CREATE INDEX IF NOT EXISTS idx_turns_session ON turns(session_id, turn_index);
CREATE INDEX IF NOT EXISTS idx_progress_unit ON user_progress(unit_id, status);
