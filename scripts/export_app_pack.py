#!/usr/bin/env python3
"""
Automatically slices animated visual flashcard clips + poster thumbnails + app-ready
`pack_manifest.json` directly from a rendered episode (`out/<Comp>/final.mp4`) and
its `episodes/<ep>/pack.json` + `episodes/<ep>/voice/timeline.json`.

Usage:
  python3 scripts/export_app_pack.py --ep ep01-tired --comp Ep01Tired
"""
import argparse
import json
import os
import re
import subprocess


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ep", required=True, help="Episode folder under episodes/ (e.g. ep01-tired)")
    parser.add_argument("--comp", required=True, help="Remotion composition ID (e.g. Ep01Tired)")
    args = parser.parse_args()

    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ep_dir = os.path.join(root, "episodes", args.ep)
    video_path = os.path.join(root, "out", args.comp, "final.mp4")
    pack_path = os.path.join(ep_dir, "pack.json")
    timeline_path = os.path.join(ep_dir, "voice", "timeline.json")

    if not os.path.exists(video_path):
        raise FileNotFoundError(f"Rendered video not found: {video_path}")

    with open(pack_path, encoding="utf-8") as f:
        pack = json.load(f)
    with open(timeline_path, encoding="utf-8") as f:
        timeline = json.load(f)

    out_dir = os.path.join(root, "out", args.comp, "app_pack")
    os.makedirs(out_dir, exist_ok=True)

    cards_out = []
    for card in pack["cards"]:
        beat_key = card["beat_key"]
        start = float(timeline[f"{beat_key}_start"])
        end = float(timeline[f"{beat_key}_end"])
        dur = max(1.0, end - start)
        mid = start + dur * 0.55

        base = f"{card['level'].lower()}_{slugify(card['phrase'])}"
        clip_name = f"{base}.mp4"
        poster_name = f"{base}.jpg"
        clip_path = os.path.join(out_dir, clip_name)
        poster_path = os.path.join(out_dir, poster_name)

        # Slice compact 720x1280 H.264 flashcard video loop (fast load on mobile)
        subprocess.run(
            [
                "ffmpeg", "-y",
                "-ss", f"{start:.3f}",
                "-t", f"{dur:.3f}",
                "-i", video_path,
                "-vf", "scale=720:-2",
                "-c:v", "libx264", "-crf", "23", "-preset", "medium", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "128k",
                "-movflags", "+faststart",
                clip_path,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                "ffmpeg", "-y",
                "-ss", f"{mid:.3f}",
                "-i", video_path,
                "-frames:v", "1",
                "-vf", "scale=540:-2",
                "-q:v", "4",
                poster_path,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        cards_out.append({
            "id": f"{pack['pack_id']}_{base}",
            "level": card["level"],
            "phrase": card["phrase"],
            "phonetic": card.get("phonetic", ""),
            "part_of_speech": card.get("part_of_speech", "phrase"),
            "meaning": card["meaning"],
            "example": card["example"],
            "clip_file": clip_name,
            "poster_file": poster_name,
            "start_sec": round(start, 3),
            "duration_sec": round(dur, 3),
        })

    manifest = {
        "pack_id": pack["pack_id"],
        "episode_code": pack["episode_code"],
        "title": pack["title"],
        "base_word": pack["base_word"],
        "language": "en-US",
        "cards": cards_out,
    }
    manifest_path = os.path.join(out_dir, "pack_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print(f"Exported {len(cards_out)} animated flashcards to {out_dir}")


if __name__ == "__main__":
    main()
