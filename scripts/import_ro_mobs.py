#!/usr/bin/env python3
"""
RO Monster Animated GIF -> 3D Horizontal Sprite Sheet Batch Importer
--------------------------------------------------------------------
Reads animated RO monster `.gif` files (from `Game/m3_怪物/` or local `--input-dir`,
with optional automatic `gdrive` fetch if missing locally), uses Pillow (PIL) to
preserve transparent backgrounds, aligns every frame to a unified Bottom-Center Pivot,
bleeds opaque edge RGB into transparent pixels to prevent WebGL bilinear white/magenta
halos, packs frames horizontally into `public/assets/mobs/{mob_id}_sheet.png`, and
writes `public/assets/mobs/mobs_manifest.json`.
"""

from __future__ import annotations

import argparse
import json
import math
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from PIL import Image

# Default Google Drive folder ID for `Game/m3_怪物/`
DEFAULT_GDRIVE_FOLDER_ID = "1dv8Ck7j9AQrwRUjiqIo3mJwtf0UBVEeg"

# Curated 28-monster roster (within 24~32 target, 7 per zone = 6 mobs/elites + 1 large Boss/MVP)
# Covers all 10 RO elements, all 10 RO races, Small/Medium/Large sizes, and 4 regional MVP Bosses.
CURATED_ZONE_ROSTER: dict[str, list[int]] = {
    "southwind": [1062, 1004, 1010, 1060, 1096, 1059, 3810],
    "emerald_lake": [1120, 1065, 1312, 1630, 20774, 1252, 2529],
    "flame_canyon": [1101, 1385, 1366, 1283, 1098, 1039, 1719],
    "thunder_altar": [1509, 1191, 1131, 20844, 1219, 1751, 1373],
}

MAX_WEBGL_SHEET_WIDTH = 4096
CELL_PAD_X = 2
CELL_PAD_TOP = 2
CELL_PAD_BOTTOM = 1


def build_mob_zone_map() -> dict[int, list[str]]:
    mapping: dict[int, list[str]] = {}
    for zone_id, mob_ids in CURATED_ZONE_ROSTER.items():
        for mid in mob_ids:
            mapping.setdefault(mid, [])
            if zone_id not in mapping[mid]:
                mapping[mid].append(zone_id)
    return mapping


def ensure_gifs_downloaded(
    mob_ids: list[int],
    input_dir: Path,
    drive_folder_id: str,
) -> None:
    input_dir.mkdir(parents=True, exist_ok=True)
    missing = [mid for mid in mob_ids if not (input_dir / f"{mid}.gif").exists()]
    if not missing:
        return

    print(f"[import_ro_mobs] Fetching {len(missing)} missing GIF(s) from Google Drive folder {drive_folder_id}...")
    ls_proc = subprocess.run(
        ["gdrive", "readonly", "ls", drive_folder_id, "--json"],
        capture_output=True,
        text=True,
        check=True,
    )
    items = json.loads(ls_proc.stdout)
    id_by_name = {item["name"]: item["id"] for item in items if "name" in item and "id" in item}

    def fetch_one(mid: int) -> None:
        fname = f"{mid}.gif"
        fid = id_by_name.get(fname)
        if not fid:
            raise FileNotFoundError(f"{fname} not found in Google Drive folder {drive_folder_id}")
        out_path = input_dir / fname
        subprocess.run(
            ["gdrive", "readonly", "download", fid, "--out", str(out_path)],
            capture_output=True,
            text=True,
            check=True,
        )

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(fetch_one, missing))


def clean_frame_alpha(im: Image.Image) -> tuple[Image.Image, Image.Image]:
    """
    Cleans faint alpha noise (<24) and stray magenta key pixels (255,0,255),
    returning (cleaned_rgba, binary_mask_L).
    """
    rgba = im.convert("RGBA")
    raw = bytearray(rgba.tobytes())
    n = len(raw)
    mask_bytes = bytearray(n // 4)

    j = 0
    for i in range(0, n, 4):
        r = raw[i]
        g = raw[i + 1]
        b = raw[i + 2]
        a = raw[i + 3]
        if a < 24 or (r > 242 and g < 18 and b > 242):
            raw[i] = 0
            raw[i + 1] = 0
            raw[i + 2] = 0
            raw[i + 3] = 0
            mask_bytes[j] = 0
        else:
            mask_bytes[j] = 255
        j += 1

    cleaned = Image.frombytes("RGBA", rgba.size, bytes(raw))
    mask = Image.frombytes("L", rgba.size, bytes(mask_bytes))
    return cleaned, mask


def bleed_opaque_rgb_pillow(cell: Image.Image, iterations: int = 3) -> Image.Image:
    """
    Pure Pillow RGB edge bleeding: propagates nearest opaque pixel RGB into
    transparent neighbors while preserving original alpha = 0, eliminating
    white/magenta bilinear filtering fringes in WebGL.
    """
    w, h = cell.size
    orig_a = cell.getchannel("A")
    # Build binary-alpha RGB seed so alpha_composite never dims neighbor RGB
    binary_a = orig_a.point(lambda p: 255 if p >= 24 else 0)
    r, g, b, _ = cell.split()
    work = Image.merge("RGBA", (r, g, b, binary_a))

    offsets = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1)]
    for _ in range(iterations):
        base = work
        expanded = base.copy()
        for dx, dy in offsets:
            shifted = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            shifted.paste(base, (dx, dy))
            expanded = Image.alpha_composite(shifted, expanded)
        work = expanded

    wr, wg, wb, _ = work.split()
    return Image.merge("RGBA", (wr, wg, wb, orig_a))


def extract_gif_frames(gif_path: Path) -> tuple[list[tuple[Image.Image, Image.Image]], float]:
    """
    Extracts all RGBA frames + clean occupancy masks from an animated GIF
    and computes playback FPS from frame durations.
    """
    frames: list[tuple[Image.Image, Image.Image]] = []
    durations_ms: list[float] = []

    with Image.open(gif_path) as im:
        n_frames = getattr(im, "n_frames", 1)
        for idx in range(n_frames):
            im.seek(idx)
            dur = float(im.info.get("duration", 100) or 100)
            if dur < 35:
                dur = 70.0
            durations_ms.append(dur)
            frames.append(clean_frame_alpha(im))

    avg_ms = sum(durations_ms) / max(1, len(durations_ms))
    fps = round(max(6.0, min(15.0, 1000.0 / avg_ms)), 2)
    return frames, fps


def convert_mob_gif(
    mob_id: int,
    gif_path: Path,
    output_dir: Path,
    zones: list[str],
) -> dict[str, Any]:
    frames_with_masks, fps = extract_gif_frames(gif_path)

    # Union bounding box across all frames preserves smooth vertical bounce/hover
    # while anchoring the lowest foot pixel across the cycle to Bottom-Center Pivot.
    x0_min, y0_min = 999999, 999999
    x1_max, y1_max = 0, 0
    has_opaque = False

    for _, mask in frames_with_masks:
        bbox = mask.getbbox()
        if bbox is None:
            continue
        has_opaque = True
        x0_min = min(x0_min, bbox[0])
        y0_min = min(y0_min, bbox[1])
        x1_max = max(x1_max, bbox[2])
        y1_max = max(y1_max, bbox[3])

    if not has_opaque:
        raise ValueError(f"GIF {gif_path} contains no opaque pixels")

    crop_w = x1_max - x0_min
    crop_h = y1_max - y0_min
    frame_w = crop_w + CELL_PAD_X * 2
    frame_h = crop_h + CELL_PAD_TOP + CELL_PAD_BOTTOM

    frames = [rgba for rgba, _ in frames_with_masks]

    # Guard against mobile WebGL MAX_TEXTURE_SIZE (4096px)
    if len(frames) * frame_w > MAX_WEBGL_SHEET_WIDTH and len(frames) > 12:
        max_keep = max(8, MAX_WEBGL_SHEET_WIDTH // frame_w)
        indices = [
            min(len(frames) - 1, round(i * (len(frames) - 1) / (max_keep - 1)))
            for i in range(max_keep)
        ]
        old_count = len(frames)
        frames = [frames[i] for i in indices]
        fps = round(max(6.0, fps * (len(frames) / old_count)), 2)

    scale = 1.0
    if len(frames) * frame_w > MAX_WEBGL_SHEET_WIDTH:
        scale = MAX_WEBGL_SHEET_WIDTH / float(len(frames) * frame_w)
        crop_w = max(8, int(math.floor(crop_w * scale)))
        crop_h = max(8, int(math.floor(crop_h * scale)))
        frame_w = crop_w + CELL_PAD_X * 2
        frame_h = crop_h + CELL_PAD_TOP + CELL_PAD_BOTTOM

    sheet_w = frame_w * len(frames)
    sheet_h = frame_h
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))

    for idx, frame_rgba in enumerate(frames):
        cropped = frame_rgba.crop((x0_min, y0_min, x1_max, y1_max))
        if scale < 0.999:
            cropped = cropped.resize((crop_w, crop_h), Image.Resampling.LANCZOS)

        cell = Image.new("RGBA", (frame_w, frame_h), (0, 0, 0, 0))
        dst_x = (frame_w - crop_w) // 2
        dst_y = frame_h - CELL_PAD_BOTTOM - crop_h
        cell.paste(cropped, (dst_x, dst_y))
        cell = bleed_opaque_rgb_pillow(cell, iterations=3)

        sheet.paste(cell, (idx * frame_w, 0))

    out_png = output_dir / f"{mob_id}_sheet.png"
    sheet.save(out_png, optimize=True)

    return {
        "mobId": mob_id,
        "frames": len(frames),
        "frameWidth": frame_w,
        "frameHeight": frame_h,
        "sheetWidth": sheet_w,
        "sheetHeight": sheet_h,
        "fps": fps,
        "sheetUrl": f"./assets/mobs/{mob_id}_sheet.png",
        "zones": zones,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert RO animated GIFs into 3D horizontal sprite sheets.")
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=Path("assets_raw/m3_怪物"),
        help="Directory containing source RO `{mob_id}.gif` files.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("public/assets/mobs"),
        help="Output directory for `{mob_id}_sheet.png` and `mobs_manifest.json`.",
    )
    parser.add_argument(
        "--drive-folder-id",
        type=str,
        default=DEFAULT_GDRIVE_FOLDER_ID,
        help="Google Drive folder ID for `Game/m3_怪物/` fallback download.",
    )
    parser.add_argument(
        "--ids",
        type=str,
        default="",
        help="Optional comma-separated mob IDs override (defaults to curated 28-mob 4-zone roster).",
    )
    args = parser.parse_args()

    mob_zone_map = build_mob_zone_map()
    if args.ids.strip():
        selected_ids = [int(tok.strip()) for tok in args.ids.split(",") if tok.strip()]
    else:
        selected_ids = list(mob_zone_map.keys())

    ensure_gifs_downloaded(selected_ids, args.input_dir, args.drive_folder_id)
    args.output_dir.mkdir(parents=True, exist_ok=True)

    entries: list[dict[str, Any]] = []
    for mid in selected_ids:
        gif_path = args.input_dir / f"{mid}.gif"
        if not gif_path.exists():
            raise FileNotFoundError(f"Missing required GIF: {gif_path}")
        zones = mob_zone_map.get(mid, ["southwind"])
        meta = convert_mob_gif(mid, gif_path, args.output_dir, zones)
        entries.append(meta)
        print(
            f"  [OK] mobId={mid:<6d} frames={meta['frames']:<2d} "
            f"cell={meta['frameWidth']:3d}x{meta['frameHeight']:<3d} "
            f"sheet={meta['sheetWidth']:4d}x{meta['sheetHeight']:<3d} "
            f"fps={meta['fps']:<5.2f} zones={','.join(zones)}"
        )

    manifest = {
        "version": 1,
        "pivot": "bottom-center",
        "totalMobs": len(entries),
        "zoneRosters": CURATED_ZONE_ROSTER,
        "mobs": {str(entry["mobId"]): entry for entry in entries},
    }
    manifest_path = args.output_dir / "mobs_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[import_ro_mobs] Wrote {len(entries)} sprite sheets + {manifest_path}")


if __name__ == "__main__":
    main()
