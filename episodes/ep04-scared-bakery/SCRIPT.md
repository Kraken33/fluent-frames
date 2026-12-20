# Episode 04 (Retention v3) — Stop Saying "SCARED" (`Skip-A1 → Context → Word → Construction` Pastel Candy Bakery)

## Concept & Retention Format v3 Blueprint
- **Format:** `1080×1920` (9:16), `30 fps`, target **`66.0–71.0 s`** (strictly `> 60.0 s` for TikTok Creator Rewards, `≤ 75.0 s` ceiling, hard cut on final word with `0 ms` dead tail, zero spoken quiz/subscribe CTA).
- **Dynamic Context → Word → Construction Flow (`172 spoken words`, ZERO artificial pauses):**
  - **NEVER** clamp pauses (`--clamp-gaps 0.0` / disabled) and **ZERO `[GUESS:X.X]` silence pauses** — 100% natural, lively, unclamped TTS flow (`~2.34 wps` → `~69.2 s`).
  - **ZERO quiz/trainer prompts** (no *"Guess five levels"*, *"What's the word?"*, *"starts with T"*, or *"Guess it"*).
  - Every tier follows the exact 3-step rhythm: **1. Vivid Everyday Description** → **2. Natural Word Reveal** → **3. Spoken Example Construction**.
- **Top `VocabHud` Cloze-Sentence Slot-In Card:**
  - While describing (`t < revealSec`), the top card displays the tier's short example construction sentence with a sleek blank slot where `{word}` goes (clean tier badge, zero `GUESS •` quiz text, zero countdown bar, zero IPA spoiler).
  - The exact instant the narrator speaks the target word (`t >= revealSec`), the word snaps straight into that `{word}` slot as a bold tier-colored highlight pill (with spring pop + subtle flash + compact IPA chip + crisp 1-line B1 gloss) right as the narrator voices that exact construction.
  - During the IRL tease, the golden `IRL 🔒` card displays `"Bro, [ ████████ ]!"` and snaps `"my soul left my body"` into the golden slot on unlock.
- **B1-Simple Narration Ceiling:** Every setup, transition, construction, and flashcard meaning uses plain **A1–B1 everyday English**.
- **0–3.6s Editorial Word Picker Hook + Instant Skip-A1:** Preserves `TopicSlotHook` (`topicId: "scared"`, `0.05s` voice start, 4 words before `1.85s` lock). Immediately strikes through `A1` (`skippedLevels: ["A1"]`) and launches straight into **`A2 → B1 → B2 → C1 → IRL`**.
- **Ironic Contrast 3D World — Sunlit Pastel Candy Bakery (`BakeryWorld.tsx`):** Bright pink-and-cream candy bakery paired with Tier-1 single-world mini-skits (`Alex` + `NPC_CAST.bestie` + translucent cyan `Ghost-Alex`) and 5 beat-synced 3D hero props:
  - **A2 (`nervous`):** Giant floating frosted-glass **3D chat bubble** with 3 bouncing/disappearing `• • •` typing dots (`a2TypingPhase` / `a2RevealPhase`).
  - **B1 (`terrified`):** Floating glowing **`3:00 AM` digital alarm clock** + **3D ceramic plate shattering mid-air** into spinning shards + eerie midnight window shift (`b1CrashPhase`).
  - **Mid-Pivot (`24–29s`):** `hitStopClock` 4-frame freeze suspends floating pastel sprinkles mid-air; twilight lighting shift + first golden `IRL 🔒` pulse.
  - **B2 (`petrified`):** Stylized colorful **3D city bus/minibus** zooming past the back window leaving dust puffs + floating **empty inside-out pocket / `"NO PHONE"` icon** (`b2BusPhase`).
  - **C1 (`scared out of my wits`):** Oversized comedic **3D winged beetle/bug** perched on the pastel back wall, then buzzing and dive-bombing straight toward Alex while cupcakes wobble (`c1BugPhase`) — ends on peak panic.
  - **Tease → Golden `IRL` Payoff (`"my soul left my body"`):** Bakery snaps back to golden morning calm → Bestie sneaks behind Alex + 3D paper bag burst → **translucent cyan Ghost-Alex floats straight up out of Alex's sitting body** while teacup rattles and cupcakes levitate (`irlPayoffPhase`) → silent safe-zone comment pill (`"Which level is you? 👇"`) + **`0 ms` hard cut** on `"ghost."`.
- **Companion App Pack:** `PACK #04` (`ep04-scared-bakery`) — **5 active upgrade flashcards** (`a2_nervous`, `b1_terrified`, `b2_petrified`, `c1_scared_out_of_my_wits`, `irl_my_soul_left_my_body`).

---

## Clean Spoken Script (`172` words, `0` artificial pauses)

```text
[HOOK + INSTANT A1 SKIP — 0.05s to ~5.6s | 20 words | "Stop saying..." @ 0.05s → ~0.9–1.0s reel-spin pause (synth_word_picker_hook clicks) → "I'm scared!" right on the 1.85s lock]
Stop saying...
"I'm scared!" Skip A1 — here are 5 real-life moments to level up your English, from A2 to C1.

[A2 — ~3.6s to ~14.7s | 26 words | Context -> Word -> Construction]
You text someone you like. Three typing dots appear and disappear for two minutes. At A2, that's nervous. "I get so nervous waiting for a reply."

[B1 — ~14.7s to ~25.8s | 26 words | Context -> Word -> Construction]
Next level. Three AM, home alone — a plate crashes in your kitchen! That big, screaming fear is B1: terrified. "I was terrified to check the kitchen."

[MID-VIDEO STAKES PIVOT — ~25.8s to ~30.9s | 15 words | hitStopClock + Glowing IRL 🔒 Padlock Highlight]
Now the advanced levels — plus a real-life bonus at the end that no textbook teaches.

[B2 — ~30.9s to ~42.0s | 26 words | Context -> Word -> Construction]
Step off the bus, tap your pocket — your phone is gone, and the bus leaves! Frozen like stone — B2: petrified. "I just stood there, totally petrified."

[C1 — ~42.0s to ~55.3s | 31 words | Context -> Word -> Construction]
Hardest level. Giant bug on the wall. Blink once — it flies straight at your face! Total panic is C1: scared out of my wits. "I was scared out of my wits!"

[REDACTED TEASE — ~55.3s to ~60.4s | 12 words | Golden "Bro, [ ████████ ]!" + Sunny Snap-Back]
In real life? Nobody says that when someone sneaks up behind you...

[IRL PAYOFF — ~60.4s to ~69.2s | 16 words | Golden IRL Slot-In -> 0ms HARD CUT]
"Bro, my soul left my body!" Real-life English when a scare turns you into a ghost.
```

---

## Cloze `sentenceTemplate` Table & Exact Cue Map (for `voice/build_voice_elevenlabs.py` & `Ep04ScaredBakery.tsx`)

| Beat | Target `phrase` | `sentenceTemplate` (≤ 9 words) | Start Cue Words | Reveal Cue Words (`revealSec`, `role: "reveal"`, `accent: true`) | Hero Prop / Action Cue Words |
|---|---|---|---|---|---|
| `hook` | `I'm scared` | — | `Stop saying...` (2w pre-lock, reel-spin pause until `1.85s`) | `"I'm scared!"` (`1.85s` lock) | `Skip A1` (`skippedLevels: ["A1"]`), `from A2 to C1` (`ladder_sweep_t` CEFR ladder light wave) |
| `a2` | `nervous` | `I get so {word} waiting for a reply.` *(8w)* | `You text someone you like.` | `nervous.` (`a2_reveal_t`) + `nervous` in construction | `typing dots` (`a2TypingPhase`), `nervous.` (`a2RevealPhase`) |
| `b1` | `terrified` | `I was {word} to check the kitchen.` *(7w)* | `Next level.` | `terrified.` (`b1_reveal_t`) + `terrified` in construction | `Three AM`, `plate crashes` (`b1CrashPhase`) |
| `pivot` | — | — | `Now the advanced levels —` | — | `advanced` (`hitStopClock` + sprinkles freeze), `real-life bonus` (glowing `IRL 🔒` padlock shake + `REAL-LIFE BONUS` pointer-chip + lock-ping chime) |
| `b2` | `petrified` | `I just stood there, totally {word}.` *(6w)* | `Step off the bus,` | `petrified.` (`b2_reveal_t`) + `petrified` in construction | `bus` / `phone is gone` / `bus leaves` (`b2BusPhase`) |
| `c1` | `scared out of my wits` | `I was {word}!` *(7w filled)* | `Hardest level.` | `scared out of my wits.` (`c1_reveal_t`) + construction | `Giant bug` (perch), `flies straight` (dive-bomb `c1BugPhase`) |
| `tease` | — | `Bro, [ ████████ ]!` *(golden redacted slot)* | `In real life?` | — | Sunny bakery snap-back + Bestie sneaking behind Alex |
| `irl` | `my soul left my body` | `Bro, {word}!` *(6w filled)* | `"Bro, my soul left my body!"` | `my soul left my body!` (`irl_reveal_t`) | Paper bag pop + cyan Ghost-Alex floats up; silent pill `"Which level is you? 👇"`; **`0ms` hard cut** on `ghost.` |

---

## 5-Card Active Study Pack (`PACK #04` — A1 Skipped)
1. **A2 — `nervous`** (`/ˈnɜːrvəs/`): worried and jumpy while waiting for something.
   - *Example:* `"I get so nervous waiting for a reply."`
2. **B1 — `terrified`** (`/ˈterɪfaɪd/`): very scared — big, screaming fear.
   - *Example:* `"I was terrified to check the kitchen."`
3. **B2 — `petrified`** (`/ˈpetrɪfaɪd/`): so scared you freeze like stone and cannot move.
   - *Example:* `"I just stood there, totally petrified."`
4. **C1 — `scared out of my wits`** (`/skerd aʊt əv maɪ wɪts/`): wild, crazy panic when you cannot even think.
   - *Example:* `"I was scared out of my wits!"`
5. **IRL — `my soul left my body`** (`/maɪ soʊl left maɪ ˈbɑːdi/`): real-life English when a surprise scares you so bad you feel like a ghost.
   - *Example:* `"Bro, my soul left my body!"`
