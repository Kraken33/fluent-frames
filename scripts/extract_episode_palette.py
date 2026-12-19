#!/usr/bin/env python3
"""
Extract an episode's Primary & Secondary Color Palette + Mood Telemetry from `final.mp4`
(or a directory of rendered stills) to drive theme-locked cover poster generation.

Usage:
  python3 scripts/extract_episode_palette.py --video out/Ep14Bunker69/final.mp4
  python3 scripts/extract_episode_palette.py --video out/Ep14Bunker69/final.mp4 --json
"""
import argparse
import colorsys
import json
import os
import subprocess
import tempfile
from collections import Counter
from PIL import Image


def rgb_to_hex(rgb):
    return "#{:02x}{:02x}{:02x}".format(*rgb)


def hue_name(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    deg = h * 360.0
    if s < 0.14:
        return "charcoal-slate" if v < 0.4 else "warm-grey"
    if deg < 18 or deg >= 345:
        return "crimson-red"
    if deg < 42:
        return "amber-orange"
    if deg < 68:
        return "acid-gold" if s > 0.55 else "olive-gold"
    if deg < 150:
        return "emerald-green" if s > 0.4 else "olive-green"
    if deg < 200:
        return "industrial-teal"
    if deg < 245:
        return "cobalt-blue"
    if deg < 290:
        return "plum-indigo"
    return "magenta-rose"


def color_dist_hue(c1, c2):
    h1 = colorsys.rgb_to_hsv(c1[0] / 255.0, c1[1] / 255.0, c1[2] / 255.0)[0]
    h2 = colorsys.rgb_to_hsv(c2[0] / 255.0, c2[1] / 255.0, c2[2] / 255.0)[0]
    d = abs(h1 - h2)
    return min(d, 1.0 - d)


def extract_palette(video_path: str, samples: int = 24):
    # Probe duration
    dur_s = float(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                video_path,
            ]
        ).decode().strip()
    )

    bg_bins = Counter()
    accent_bins = Counter()
    luma_sum = 0.0
    luma_cnt = 0

    with tempfile.TemporaryDirectory(prefix="ep-palette-") as tmp:
        for i in range(samples):
            ts = dur_s * (0.04 + 0.92 * (i / max(1, samples - 1)))
            jpg = os.path.join(tmp, f"f_{i:02d}.jpg")
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-ss",
                    f"{ts:.2f}",
                    "-i",
                    video_path,
                    "-frames:v",
                    "1",
                    "-vf",
                    "scale=108:192",
                    "-q:v",
                    "4",
                    jpg,
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=True,
            )
            im = Image.open(jpg).convert("RGB")
            # Ignore bottom 22% (subtitles) & top 10% (ceiling black)
            w, h = im.size
            crop = im.crop((0, int(h * 0.10), w, int(h * 0.78)))
            pixels = crop.get_flattened_data() if hasattr(crop, "get_flattened_data") else list(crop.getdata())
            for r, g, b in pixels:
                luma = 0.299 * r + 0.587 * g + 0.114 * b
                luma_sum += luma
                luma_cnt += 1
                hue, sat, val = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                # Quantize to 16-step RGB buckets
                qr, qg, qb = (r // 16) * 16 + 8, (g // 16) * 16 + 8, (b // 16) * 16 + 8
                # World/atmosphere primary bucket (skip dark shadows & blown whites)
                if 0.24 <= val <= 0.88 and sat >= 0.22:
                    bg_bins[(qr, qg, qb)] += 1
                # Vibrant accent bucket (higher saturation)
                if 0.36 <= val <= 0.98 and sat >= 0.42:
                    accent_bins[(qr, qg, qb)] += 1

    # Pick Primary Color (most dominant atmospheric/world color)
    primary_rgb = bg_bins.most_common(1)[0][0] if bg_bins else (24, 58, 72)

    # Pick Secondary / Accent Color with distinct hue separation (>= 0.11 on [0..1] hue wheel)
    secondary_rgb = None
    for rgb, _ in accent_bins.most_common(40):
        if color_dist_hue(primary_rgb, rgb) >= 0.11:
            secondary_rgb = rgb
            break
    if secondary_rgb is None:
        for rgb, _ in bg_bins.most_common(40):
            if color_dist_hue(primary_rgb, rgb) >= 0.11:
                secondary_rgb = rgb
                break
    if secondary_rgb is None:
        secondary_rgb = (255, 210, 63)

    # Pick Tertiary highlight if available
    tertiary_rgb = None
    for rgb, _ in accent_bins.most_common(60):
        if color_dist_hue(primary_rgb, rgb) >= 0.10 and color_dist_hue(secondary_rgb, rgb) >= 0.10:
            tertiary_rgb = rgb
            break

    avg_luma = luma_sum / max(1, luma_cnt)
    mood = "dark-dramatic" if avg_luma < 72 else ("moody-balanced" if avg_luma < 115 else "bright-vivid")

    return {
        "video": video_path,
        "duration_s": round(dur_s, 2),
        "avg_luma": round(avg_luma, 1),
        "mood": mood,
        "primary": {"hex": rgb_to_hex(primary_rgb), "name": hue_name(*primary_rgb)},
        "secondary": {"hex": rgb_to_hex(secondary_rgb), "name": hue_name(*secondary_rgb)},
        "tertiary": {"hex": rgb_to_hex(tertiary_rgb), "name": hue_name(*tertiary_rgb)} if tertiary_rgb else None,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True, help="Path to rendered episode MP4 (e.g. out/Ep14Bunker69/final.mp4)")
    ap.add_argument("--samples", type=int, default=24, help="Number of evenly spaced frames to sample")
    ap.add_argument("--json", action="store_true", help="Print JSON output")
    args = ap.parse_args()

    res = extract_palette(args.video, args.samples)
    if args.json:
        print(json.dumps(res, indent=2))
    else:
        print(f"Video:     {res['video']} ({res['duration_s']}s)")
        print(f"Mood:      {res['mood']} (avg luma {res['avg_luma']})")
        print(f"Primary:   {res['primary']['hex']} ({res['primary']['name']})")
        print(f"Secondary: {res['secondary']['hex']} ({res['secondary']['name']})")
        if res["tertiary"]:
            print(f"Tertiary:  {res['tertiary']['hex']} ({res['tertiary']['name']})")


if __name__ == "__main__":
    main()
