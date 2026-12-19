# English A1 → C1 Animated Shorts (`english-shorts`)

2.5D animated English-learning Shorts platform (`Three.js` + `Remotion` + `modernChar.ts` 2D Bézier rig + `klausShade` painterly lighting) designed for **TikTok, Instagram Reels, YouTube Shorts**, and a **companion visual flashcard app**.

## Core Format: Escalating Single-Room `A1 → C1` Ladder
- **Format:** `1080×1920` (9:16), `30 fps`, strictly `> 60 s` (62–75 s).
- **Hook:** Crossed-out A1 word (`STOP SAYING "TIRED"`) + live `A1 → A2 → B1 → B2 → C1 🔒` ladder.
- **Visual Escalation:** One reusable 2.5D room shifts lighting moods (`setKlausMood`) and props across 5 escalating micro-scenes so learners remember each phrase through a vivid animated moment.
- **Companion App Pack Export:** Every episode automatically exports 5 mobile-sized animated flashcard clips + `pack_manifest.json` via:
  ```bash
  npm run export-pack -- --ep ep01-tired --comp Ep01Tired
  ```

## Quick Commands
```bash
npm run typecheck
npm run studio
npm run render -- Ep01Tired --audio episodes/ep01-tired/audio/mix.wav
npm run export-pack -- --ep ep01-tired --comp Ep01Tired
```
