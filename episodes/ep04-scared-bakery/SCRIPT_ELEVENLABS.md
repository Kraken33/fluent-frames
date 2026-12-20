# Ep04ScaredBakery — Voice Performance Script (`Eleven v3` / `Eleven v4` / Local `Qwen3-TTS`)

**Recommended Voice Settings:**
- **ElevenLabs:** `Eleven v3` (`Natural 0.5` or `Creative 0.0`) or `Eleven v4` (`stability: 0.35–0.45`, `similarity_boost: 0.75`)
- **Local MLX Qwen3-TTS:** Run `episodes/ep04-scared-bakery/voice/build_voice_elevenlabs.py` with Qwen3-TTS mode (or drop `elevenlabs_raw.mp3` and re-run).
- **Post-Processing (Retention v3 — UNCLAMPED Natural Flow, ZERO Artificial Pauses):**
  - **DO NOT pass `--clamp-gaps`!** Natural breathing pauses stay untouched (`--clamp-gaps` defaults to `0.0` / disabled).
  - **ZERO `[GUESS:X.X]` silence pauses** — every tier flows dynamically from **Description → Word → Construction** with natural speech rhythm.
  - Target mastered runtime: **`67.0–73.0 s`** (`172 spoken words`, `0 ms` dead tail after `"ghost."`).
  - Uses phonetic `Ay-one` / `Ay-two` in the ElevenLabs paste text for clean pronunciation while `words.json` keeps crisp `A1` / `A2` display tokens.
- **Important:** Do **not** use `Eleven Multilingual v2` — older models speak `[tags]` out loud.

---

## Performance Text (Ready to Paste Directly into ElevenLabs)

```text
[curious, crisp] Stop saying... [pause]

[punchy, energetic] I'm scared! Skip Ay-one — here are five real-life moments to level up your English, from Ay-two to C1.

[conversational, light] You text someone you like. [slightly tense] Three typing dots appear and disappear for two minutes. [bright, crisp] At Ay-two, that's nervous. [anxious] "I get so nervous waiting for a reply."

[engaged] Next level. [low voice, eerie] Three AM, home alone — [sharp, startled] a plate crashes in your kitchen! [dramatic, punchy] That big, screaming fear is B1: terrified. [shaken] "I was terrified to check the kitchen."

[intrigued, punchy] Now the advanced levels — [warm, conspiratorial] plus a real-life bonus at the end that no textbook teaches.

[tense, building] Step off the bus, tap your pocket — [gasp, shocked] your phone is gone, and the bus leaves! [still, crisp] Frozen like stone — B2: petrified. [wide-eyed, frozen] "I just stood there, totally petrified."

[playful suspense] Hardest level. [uneasy] Giant bug on the wall. Blink once — [panicked, fast] it flies straight at your face! [explosive, punchy] Total panic is C1: scared out of my wits. [frantic] "I was scared out of my wits!"

[suddenly calm, playful] In real life? Nobody says that when someone sneaks up behind you...

[bright, hilarious] "Bro, my soul left my body!" [warm, amused] Real-life English when a scare turns you into a ghost.
```
