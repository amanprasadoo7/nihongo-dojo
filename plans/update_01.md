# Master Implementation Prompt: `nihongo-dojo` — "Zen Path" Absolute Beginner Redesign

## 0. Active Skills & Craft Directives
Before writing frontend code, check your available skills and apply them by phase (if a skill is not installed in your environment, follow its core principles directly):

1. **Aesthetic Direction (`frontend-design` or `impeccable`):**
   - Invoke during **Phase 2 & 3** (Design System, Zen Path home screen, `LessonShell`, `HankoModal`).
   - Enforce a committed "Warm Washi & Matcha" stationery aesthetic—avoid generic SaaS cards, default Inter/Roboto fonts, or harsh neon gradients.
2. **Motion & Tactile Craft (`emil-design-eng`):**
   - Invoke during **Phase 2, 3 & 4** (`TactileButton`, `AudioRecorder`, `RubyTranscript`, `HankoModal`, SRS card flips, and staggered roleplay chips).
   - Prioritize natural spring physics, interruptible animations, physical button press feedback, and `prefers-reduced-motion` support.
3. **Next.js Performance & UX Audit (`vercel-react-best-practices` & `vercel-web-design-guidelines`):**
   - Invoke during **Phase 5 (Verification)** before finishing.
   - Audit for React/Next.js App Router best practices (proper `"use client"` boundaries, lazy-loading heavy audio/motion views where helpful, no request waterfalls) and accessibility (keyboard navigation, touch targets, color contrast).

---

## 1. Objective & Product Vision
Transform `nihongo-dojo` from a multi-tab practice tool into a calm, Duolingo-inspired, step-by-step Japanese learning experience built specifically for **absolute beginners** (zero prior Japanese knowledge).

Do **not** replace the existing FastAPI/Next.js engines (`shadowing`, `srs`, `roleplay`). Instead, wrap them in a linear, guided **"Zen Path" roadmap** with a tactile **"Warm Washi & Matcha"** aesthetic and smooth `framer-motion` micro-animations.

### Core UX & Pedagogy Guardrails
- **Sound-First + Drip-Fed Hiragana:** Let beginners speak survival phrases on Day 1 while introducing 5 Hiragana characters per unit in the background.
- **Progressive Training Wheels:** Support 3 script display modes (`Romaji + Kana` → `Kana + Furigana` → `Native`) so beginners never hit a wall, with Romaji gradually fading as mastery grows.
- **Zero-Stress Pacing:** No hearts, no countdown timers, no punitive streak-loss mechanics, and no leaderboards. Track gentle progress ("Words Spoken" / "Nodes Completed").
- **One Next Step:** The home screen (`page.tsx`) must present one obvious glowing "Continue" node on a winding vertical path. Move standalone `Shadowing`, `Roleplay`, and `Review` links into a subtle "Free Practice" menu in `Navbar.tsx`.

---

## 2. Visual Design System ("Warm Washi & Matcha")
Configure these exact design tokens in `frontend/src/app/globals.css`, `frontend/tailwind.config.ts`, and `frontend/src/app/layout.tsx`:

- **Palette:**
  - Canvas background: `#FAF7F2` (Warm Washi)
  - Card surfaces: `#FFFFFF` with `#E6DFD3` hairline borders
  - Tactile button lip: `border-b-[3px]` (collapses to `1px` on press)
  - Primary progress / CTAs: `#3E7B5A` (Matcha green)
  - Accent / Active Mic / Stamps: `#C9543F` (Soft Vermilion)
  - Primary ink (Japanese): `#1E2421` (Sumi charcoal)
  - Secondary ink (Romaji / English): `#6A706C` (Muted stone)
- **Typography (`next/font/google`):**
  - Japanese text: `Zen Maru Gothic` (weights 400, 500, 700)
  - UI & Romaji: `Plus Jakarta Sans` (weights 400, 500, 600, 700)
- **Layout:** Generous whitespace, `max-w-xl` centered lesson stage, slim top progress bar during lessons.

---

## 3. Animation & Micro-Interaction Spec
Install `framer-motion` and `lucide-react` in `frontend/`.
Use a consistent organic spring default across the app: `transition={{ type: "spring", stiffness: 320, damping: 26 }}`.

1. **Zen Path (`frontend/src/app/page.tsx`):**
   - Winding vertical S-curve SVG path connecting nodes.
   - Active "Next Step" node features a slow, concentric breathing ring.
   - Completed nodes display a Matcha checkmark; locked nodes are softly muted.
2. **Tactile Buttons (Shared `<TactileButton />` component):**
   - Physical press-down (`whileTap={{ y: 2 }}`) with bottom border collapsing from `3px` to `1px`.
3. **Live Voice Feedback (`frontend/src/components/AudioRecorder.tsx`):**
   - Use Web Audio API (`AnalyserNode`) to drive a smooth, real-time amplitude ripple around the mic button.
   - Smoothly transition glow color between Matcha (AI speaking) and Vermilion (User speaking).
4. **Animated Script & Word Peek (`frontend/src/components/RubyTranscript.tsx`):**
   - `AnimatePresence` fade + slight vertical glide when switching between `Romaji + Kana`, `Kana + Furigana`, and `Native`.
   - Tapping any word pops a floating pill showing meaning + a `0.8x` slow audio replay button.
5. **Guided Roleplay Chips (`frontend/src/app/roleplay/page.tsx`):**
   - Suggested reply chips (`hint_chips`) enter with a staggered spring (`0.06s` delay each) right after the AI finishes speaking.
6. **SRS Card Flip (`frontend/src/app/review/page.tsx`):**
   - 3D spring card flip (`rotateY: 180`) on reveal, subtle tilt on hover, and directional slide-out on FSRS rating (`Again` / `Good` / `Easy`).
7. **Node Completion Celebration (Shared `<HankoModal />` component):**
   - A vermilion Japanese **Hanko (ink stamp)** drops onto the completion card (`scale: 1.6 → 1.0`) accompanied by 6–8 subtle drifting sakura petals.

---

## 4. Backend & Data Architecture Changes
Inspect existing files before editing to preserve compatibility with current routes and `stage_0_1_seed.json`.

1. **Roadmap Manifest (`data/scenarios/roadmap.json`):**
   Create a structured 5-unit Absolute Beginner roadmap (Stage 0 → Stage 1) where each unit contains 3–4 bite-sized nodes (`type: "intro" | "srs" | "shadowing" | "roleplay"`):
   - **Unit 0 — First Sounds:** Vowels (`あ い う え お`) + 5 survival phrases (*Hai, Iie, Sumimasen, Arigatou, Onegaishimasu*). Flow: Intro sound cards → 0.8x Shadowing.
   - **Unit 1 — Greetings & Politeness:** K & S rows (`か–そ`) + greetings & `[Name] desu`. Flow: SRS → Shadowing → 2-turn Guided Roleplay (with hint chips).
   - **Unit 2 — Pointing & Ordering:** T & N rows (`た–の`) + `Kore / Sore o kudasai`. Flow: SRS → Shadowing → 3-turn Café/Konbini Guided Roleplay.
   - **Unit 3 — Asking & Confirming:** H & M rows (`は–も`) + "What is this?", "How much?", "Where is...?". Flow: SRS → Shadowing → 4-turn Shopping Roleplay (hints hidden by default, revealable on tap).
   - **Unit 4 — Daily Actions:** Y, R, W, N (`や–ん`) + basic `~masu / ~masen` verbs. Flow: Full Hiragana SRS → Natural-speed Shadowing → Semi-Open Roleplay constrained to Unit 0–4 vocab.
2. **Progress Persistence (`backend/app/db/schema.sql` & `database.py`):**
   - Add a `user_progress` table tracking `node_id`, `unit_id`, `status` (`locked | available | completed`), `completed_at`, and `words_spoken`.
   - Expose `GET /api/roadmap` (returns units, nodes, and user progress) and `POST /api/roadmap/{node_id}/complete`.
3. **Guided Roleplay Guardrail (`backend/app/api/roleplay.py` & `services/llm.py`):**
   - Add an optional `guided_mode: bool = False` and `unit_id: Optional[str]` to the roleplay endpoint.
   - When `guided_mode=True`, constrain the LLM system prompt to: (a) respond in 1 short beginner sentence using only vocabulary up to `unit_id`, and (b) return 2–3 structured `hint_chips` (`{ jp, romaji, en }`) for the user's next turn.
4. **Romaji Support (`backend/app/services/nlp.py`):**
   - Ensure tokenized/furigana responses can include `romaji` strings so the frontend's 3-state script toggle works seamlessly.

---

## 5. Frontend Architecture Changes
1. **Shared Lesson Shell (`frontend/src/components/LessonShell.tsx`):**
   - Distraction-free wrapper used by all roadmap nodes: thin Matcha progress bar at top, close (`×`) button, centered `max-w-xl` card stage, and pinned bottom action bar (`0.8x Slow Replay`, `Speak`, `Continue`).
2. **Unit 0 Sound Intro (`frontend/src/components/SoundIntroLesson.tsx`):**
   - Zero-friction interactive card for `type: "intro"` nodes: tap phrase → play VOICEVOX audio → syllable highlight → quick low-stakes speak check.
3. **Roadmap Home (`frontend/src/app/page.tsx`):**
   - Render the winding Zen Path from `GET /api/roadmap`, displaying unit headers (title, 5 introduced Hiragana, progress) and clickable nodes that route into `/lesson/[nodeId]` (or launch the corresponding mode inside `LessonShell`).
4. **Navigation (`frontend/src/components/Navbar.tsx`):**
   - Minimal header: brand mark, calm `"X words spoken"` pill, and a subtle `"Free Practice"` dropdown linking to `/shadowing`, `/roleplay`, and `/review`.

---

## 6. Execution Plan (Work in Phases)
Execute in this exact order and verify after each phase:
- **Phase 1 (Foundation & Data):** Inspect existing backend/frontend files, add `roadmap.json`, update `schema.sql` + `database.py`, and add `/api/roadmap` endpoints + `guided_mode` in `roleplay.py`.
- **Phase 2 (Design System & Core UI):** Install `framer-motion` and `lucide-react`, configure Washi/Matcha Tailwind tokens & fonts, and build `TactileButton`, `LessonShell`, and `HankoModal`.
- **Phase 3 (Zen Path Home & Intro Flow):** Rebuild `page.tsx` as the winding Zen Path, update `Navbar.tsx`, and implement `SoundIntroLesson.tsx` for Unit 0.
- **Phase 4 (Tactile Upgrades):** Upgrade `AudioRecorder.tsx` (Web Audio waveform), `RubyTranscript.tsx` (3-mode animated toggle + word peek), `roleplay/page.tsx` (staggered hint chips), and `review/page.tsx` (3D spring card flip).
- **Phase 5 (Verification & Audit):** Run `vercel-react-best-practices` and `vercel-web-design-guidelines` audits, run TypeScript typecheck (`npm run build` / `tsc --noEmit`), verify backend starts cleanly with `uv run`, and test completing Unit 0 Node 1 end-to-end.