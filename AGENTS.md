---
description: Core production rules and A1->C1 escalation workflow for English 2.5D animated Shorts.
---

# Project Rules — English `A1 → C1` Animated Shorts (`Three.js` + `Remotion`)

## 1. Format, Audio & App-Pack Standards
- **Master spec:** `1080×1920` (9:16 vertical HD), `30 fps`, strictly **`> 60 s`** (target `63–75 s` for TikTok Creator Rewards).
- **Audio:** 100% original / Content-ID-free mix mastered to **`-15.0 LUFS`**, true peak `≤ -1.2 dBTP`, `48 kHz` stereo.
- **On-Screen Learning Clarity:**
  - Always show the reusable top `ENGLISH A1→C1` bar + live 5-tier CEFR ladder (`A1 → A2 → B1 → B2 → C1 🔒`) inside `SAFE_ZONES.combined`.
  - Highlight target vocabulary words in captions (`accent: true` in `words.json`) AND pop the `VocabHud` spotlight card with 1-line plain-English gloss.
  - Keep the center portrait zone (`y ≈ 34%–68%`) completely clear for the 2D character's face and acting beats.
- **Companion App Pack:** Every episode includes `episodes/<ep>/pack.json` and exports 5 mobile flashcard clips + `pack_manifest.json` via `npm run export-pack -- --ep <ep> --comp <Comp>`.

## 2. Technical Invariants
- **GPU-Safe Shadows:** Single `2048×2048` `directionalLight` (`castShadow`, `shadow-bias={-0.0005}`) + `hemisphereLight` + non-shadow bounce `pointLight`s (`decay = 2`). **NEVER set `castShadow` on `pointLight`s.**
- **2D Characters (`modernChar.ts` + `liveChar.ts`):** Y-axis billboarded `PlaneGeometry`, `castShadow` OFF + soft radial contact shadow blob, `autoViewFromCamera`, grounded `composeCharMotion()`, and `expr: "talking"` with rhythmic `mouthOpen` whenever speaking.
- **Single-Room Escalation:** Shift `setKlausMood(mood)`, lighting colors, window sky/clock textures, and escalating desk/room props across `A1 → C1` inside one well-crafted oblique 3/4 3D room.
- **Visual Verification:** Always spot-check key stills via `read_file` before full renders, and inspect a multi-frame QC contact sheet after rendering `final.mp4`.
