---
description: Core production rules and Retention Format v2 (Word Picker + A1->C1->IRL) workflow for English 2.5D animated Shorts.
---

# Project Rules — English `A1 → C1` Animated Shorts (`Three.js` + `Remotion`)

## 1. Format, Audio & App-Pack Standards
- **Master spec:** `1080×1920` (9:16 vertical HD), `30 fps`, strictly **`> 60 s`** (Retention v2 target **`63–68 s`**; ceiling `75 s` for TikTok Creator Rewards).
- **Audio:** 100% original / Content-ID-free mix mastered to **`-15.0 LUFS`**, true peak `≤ -1.2 dBTP`, `48 kHz` stereo.
- **On-Screen Learning Clarity:**
  - Always show the reusable top `ENGLISH A1→C1` bar + live CEFR ladder (`A1 → A2 → B1 → B2 → C1` + optional 6th `IRL 🔒` bonus tier, `minWidth: 92px` when 6 pills are shown) inside `SAFE_ZONES.combined`.
  - Highlight target vocabulary words in captions (`accent: true` in `words.json`) AND pop the `VocabHud` spotlight card with 1-line plain-English gloss.
  - Keep the center portrait zone (`y ≈ 34%–68%`) completely clear for the 2D character's face and acting beats.
- **Companion App Pack:** Every episode includes `episodes/<ep>/pack.json` and exports **6 mobile flashcard clips** (`A1–C1 + IRL`; legacy 5-card packs remain supported) + `pack_manifest.json` via `npm run export-pack -- --ep <ep> --comp <Comp>` (`scripts/export_app_pack.py`).
- **Episode Covers (C2 Studio Poster):** Export both `out/<Comp>/cover.png` (`1080×1920`, 9:16) and `out/<Comp>/cover_3x4.png` (`1080×1440`, centered `y=240..1680`) via `npm run cover -- <Comp>` (`scripts/cover.mjs` + `EpisodeCover.tsx`). Keep critical badge/headline/eyes inside the universal `9:16`/`3:4`/`1:1` safe core with **zero strike-through slash** over the target word.

## 2. Retention Format v2 (`Word Picker + A1 → C1 → IRL 🔒`)
Defaults are codified in `RETENTION_V2` (`config/channel.ts`).
- **0–3.15s Editorial Word Picker Hook:** Sleek frosted-glass vertical picker (`TopicSlotHook` + `config/topicReel.ts` + `synth_word_picker_hook`) floating over the unique, brightly lit 3D room (**NO** Vegas/casino aesthetic, **NO** flashing bulbs, **NO** old 8s `SelfieViewfinder` meta-intro). Voice starts at **`0.05s`** (`≤ 4 words` before the `1.40s` lock), immediately handing off (`1.45–3.15s`) into the `IRL 🔒` macro-loop tease.
- **Tight Pacing (`63–68s`, `168–178` words):** Run `build_voice_elevenlabs.py --clamp-gaps 0.18` to strip 11–15s of unintentional dead air; compress `A1` to ~5s so the first new vocabulary word (`A2`) lands by **`≤ 8.5s`** (~8.15s target).
- **Mid-Video Stakes Pivot (`29–34s`):** Concrete real-world escalation turn (`hitStopClock` + `synth_tactile_stop`), **never** a generic *"stay till the end"* meta line.
- **Climax Without Cliff (`55–65s`):** `C1` ends on peak tension (**never** say *"peak native"* or turn all pills green early); a **3.5s redacted `[ ████████ ]` tease** (`Subtitles` `maskRanges`, `55–58.5s`) holds viewers to ~90%; unlock the golden **`IRL`** cultural/real-life bonus card (`synth_unlock_chime`, never cannibalizing C1 synonyms) and **hard cut on the final word** (`0ms` dead tail, zero spoken quiz/subscribe CTA; optional silent safe-zone comment prompt pill in the final 3s).
- **Ironic Contrast 3D Worlds & Interactive Beat-Synced 3D Props:** Every episode MUST pair the target emotion with a contrasting 3D environment (e.g., calm beach for *tired*, serene Zen garden for *angry*, stormy rain for *happy*, minimalist Michelin restaurant for *hungry*) and animate tangible interactive 3D props reacting directly to spoken words and metaphors (coffee cups, steaming kettles, weather, glowing phones, floating objects, astral clones — **never** a bare/dry room).

## 3. Technical Invariants
- **GPU-Safe Shadows:** Single `2048×2048` `directionalLight` (`castShadow`, `shadow-bias={-0.0005}`) + `hemisphereLight` + non-shadow bounce `pointLight`s (`decay = 2`). **NEVER set `castShadow` on `pointLight`s.**
- **2D Characters (`modernChar.ts` + `liveChar.ts`):** Y-axis billboarded `PlaneGeometry`, `castShadow` OFF + soft radial contact shadow blob, `autoViewFromCamera`, grounded `composeCharMotion()`, and `expr: "talking"` with rhythmic `mouthOpen` whenever speaking.
- **Single-Room Escalation:** Inside one ironic-contrast oblique 3/4 3D room, shift `setKlausMood(mood)`, lighting colors, window sky/clock textures, and beat-synced interactive 3D props across `A1 → C1 → IRL`.
- **Visual Verification:** Always spot-check key stills via `read_file` before full renders, and inspect a multi-frame QC contact sheet after rendering `final.mp4`.
