# Episode 05 (Retention v3 · 2D Game Stages + Paper-Tear Transitions) — Stop Saying "HUNGRY"

## Concept & Retention Format v3 Blueprint
- **Format:** `1080×1920` (9:16), `30 fps`, target **`66.5–70.5 s`** (strictly `> 60.0 s` for TikTok Creator Rewards, `≤ 75.0 s` ceiling, `0 ms` dead tail, zero spoken quiz/subscribe CTA).
- **Art Direction:** Pure procedural 2D vector illustration (`Canvas2D`, zero Three.js) in the **Indie / Hilda & Gravity Falls** style — thin warm plum ink (`#4a2f40`), rich storybook lighting, atmospheric bespoke stages, giant diegetic level stamps (`A1`, `A2`, `B1`, `B2`, `C1`, `IRL`) layered inside each scene, and parchment `HildaVocabHud` + `Subtitles`.
- **Core Mechanic — Playable Game Levels + Paper-Tear Cliff Transitions:**
  - Each CEFR tier is its own **distinct, atmospheric 2D game stage** with unique lighting, props, secondary characters, and bespoke character acting (NO continuous walking loop).
  - At the end of each level's mini-skit, Alex turns right and takes a brisk step to the **jagged torn-paper cliff edge** on the right side of the frame → **RIP + BAM!** — the sketchbook page violently tears away along a deckle paper edge with flying paper scraps, revealing the brand-new world underneath!
- **Dynamic Context → Word → Construction Flow (`174` spoken words, ZERO artificial pauses):**
  - **NEVER** clamp pauses (`--clamp-gaps 0.0`) and **ZERO `[GUESS:X.X]` silences**.
  - **B1-Simple Narration Ceiling:** Plain A1–B1 everyday English throughout.
  - **0–3.6s Word Picker Hook + Instant Skip-A1:** `TopicSlotHook` (`topicId: "hungry"`, `0.05s` voice start, lock @ `1.85s` on `"I'M HUNGRY!"`, giant `A1` stage gets red-stamped/crossed out, then ripped open!).
- **Companion App Pack:** `PACK #05` (`ep05-hungry-walk`) — **5 active upgrade flashcards** (`a2_starving`, `b1_famished`, `b2_ravenous`, `c1_could_eat_a_horse`, `irl_im_hangry`).

---

## Clean Spoken Script (`174` words, `0` artificial pauses)

```text
[HOOK + INSTANT A1 SKIP — 0.05s to ~6.2s | 19 words]
Stop saying...
"I'm hungry!" Skip A1 — let's jump through five fun levels to upgrade your English, from A2 to C1.

[A2 — ~6.2s to ~17.4s | 26 words | Context -> Word -> Construction]
Level A2. Midnight kitchen. You open the fridge — and find one sad bottle of mustard! Your stomach growls loud. That's starving. "I'm starving right now."

[B1 — ~17.4s to ~29.2s | 27 words | Context -> Word -> Construction]
Level B1. Pouring rain at nine. You finally reach the diner, and the neon sign flips to closed! That weak, empty feeling is famished. "I was totally famished."

[MID-VIDEO STAKES PIVOT — ~29.2s to ~34.8s | 15 words | hitStop Rain Freeze + Glowing IRL 🔒 Padlock]
Wait — it gets way wilder. Plus one real-life word at the end everyone actually uses.

[B2 — ~34.8s to ~47.2s | 32 words | Context -> Word -> Construction]
Level B2. Loud night market, sizzling hot food everywhere! A giant cheesy pizza lands right in front of you — you could attack the whole box! Wild hunger is ravenous. "I felt completely ravenous."

[C1 — ~47.2s to ~58.2s | 27 words | Context -> Word -> Construction]
Level C1. Imagine a giant dinner table — one tiny snack will never save you! Huge, dramatic hunger is could eat a horse. "I could eat a horse!"

[REDACTED TEASE — ~58.2s to ~62.8s | 13 words | Golden "Sorry, [ ████████ ]!" + Sunny Café Snap-Back]
In real life? Nobody says that when a friend asks one innocent question...

[IRL PAYOFF — ~62.8s to ~69.2s | 15 words | Golden IRL Slot-In -> Boss-Fight Flames -> Burger Halo -> 0ms HARD CUT]
"Sorry, I'm hangry!" Real-life English when being hungry makes you angry until you get food.
```

---

## 6 Atmospheric Game Stages & Paper-Tear Cue Map

| Stage | World & Palette | Giant In-Scene Stamp | Target `phrase` | `sentenceTemplate` | Unique Acting & Interactive Gag |
|---|---|---|---|---|---|
| `A1` (Hook) | Bare Pale Kitchen Starter Room | `A1` (red-crossed!) | `I'm hungry` | — | Empty white plate + `TopicSlotHook` lock @ `1.85s` → red sketch X stamps `A1` → Alex steps to torn edge → **PAPER RIP!** |
| `A2` | Midnight Indigo Kitchen + Warm Fridge Beam | `A2` (tiled wall art) | `starving` | `I'm {word} right now.` | Alex swings open glowing fridge → 1 lonely mustard bottle + fluttering moth (`*bzz*`) → clutches rumbling stomach with shockwaves → steps right → **PAPER RIP!** |
| `B1` | Rainy 9 PM Neon Retro Diner Window | `B1` (retro glass decal) | `famished` | `I was totally {word}.` | Pouring rain + warm diner glow with stacked pancakes inside → neon `OPEN` buzzes & flips `CLOSED` → Alex slumps sadly against rainy glass → rain freezes mid-air (`hitStop`) on Pivot → **PAPER RIP!** |
| `B2` | Sizzling Lantern Night Market Stall | `B2` (hanging stall poster) | `ravenous` | `I felt completely {word}.` | Warm crimson/gold swaying lanterns + sizzling steam → giant steaming cheesy pizza box slams on counter → Alex's eyes shine & comic speed-lines burst as he lunges eagerly → **PAPER RIP!** |
| `C1` | Surreal Starry Gravity-Falls Banquet Hall | `C1` (gilded wall crest) | `could eat a horse` | `I {word}!` | Velvet tablecloth, floating candles, Alex seated with giant fork & knife facing a wide-eyed cute cartoon horse in a polka-dot bib nervously offering 1 baby carrot → **PAPER RIP!** |
| `IRL` | Sunlit Pastel Café → Fiery Boss-Fight Snap | `IRL` (sunlit café mural) | `I'm hangry` | `Sorry, {word}!` | Bestie asks `"So... what do you want?"` → screen snaps fiery crimson with cartoon flame hair & rattling mugs → Bestie slides steaming burger across → instant golden halo + happy grin → `0ms` hard cut! |
