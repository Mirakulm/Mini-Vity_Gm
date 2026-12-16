#!/usr/bin/env python3
"""
Automated background removal (anti-halo decontamination + enclosed hole detection),
connected-component sprite slicing, and asset-manifest.json generator.
"""

from collections import deque
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "public" / "assets" / "raw"
SPRITES_DIR = ROOT / "public" / "assets" / "sprites"
MONSTERS_DIR = SPRITES_DIR / "monsters"
PROPS_DIR = SPRITES_DIR / "props"
MANIFEST_PATH = ROOT / "public" / "assets" / "asset-manifest.json"
QA_SHEET_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8c7b4f54-afc6-453e-9e79-e50305649177/scratch/sliced_qa_sheet.png"
)

MONSTER_SPECS = [
    {"key": "strawberry_slime", "anchor": [0.5, 0.90], "scale": 0.34, "naturalFacing": 1, "maxDim": 280},
    {"key": "shell_chick", "anchor": [0.5, 0.92], "scale": 0.33, "naturalFacing": 1, "maxDim": 280},
    {"key": "lilac_bat", "anchor": [0.5, 0.88], "scale": 0.36, "naturalFacing": 1, "maxDim": 280},
    {"key": "leaf_spirit", "anchor": [0.5, 0.92], "scale": 0.34, "naturalFacing": 1, "maxDim": 280},
    {"key": "polka_ladybug", "anchor": [0.5, 0.90], "scale": 0.34, "naturalFacing": 1, "maxDim": 280},
    {"key": "thunder_sheep_king", "anchor": [0.5, 0.91], "scale": 0.50, "naturalFacing": -1, "maxDim": 384},
]

PROP_SPECS = [
    {"key": "tree_green", "anchor": [0.5, 0.93], "scale": 0.72, "shadowScale": 1.15, "colliderRadius": 20},
    {"key": "tree_sakura", "anchor": [0.5, 0.93], "scale": 0.74, "shadowScale": 1.25, "colliderRadius": 20},
    {"key": "town_house", "anchor": [0.5, 0.89], "scale": 0.90, "shadowScale": 2.05, "colliderRadius": 72},
    {"key": "fountain", "anchor": [0.5, 0.84], "scale": 0.76, "shadowScale": 1.75, "colliderRadius": 68},
    {"key": "signpost", "anchor": [0.5, 0.94], "scale": 0.42, "shadowScale": 0.56, "colliderRadius": 14},
    {"key": "warp_portal", "anchor": [0.5, 0.89], "scale": 0.68, "shadowScale": 1.15, "colliderRadius": 0},
    {"key": "water_well", "anchor": [0.5, 0.86], "scale": 0.62, "shadowScale": 1.15, "colliderRadius": 42},
    {"key": "wood_fence", "anchor": [0.5, 0.89], "scale": 0.54, "shadowScale": 0.98, "colliderRadius": 18},
    {"key": "flower_bush", "anchor": [0.5, 0.87], "scale": 0.42, "shadowScale": 0.86, "colliderRadius": 0},
    {"key": "mossy_rock", "anchor": [0.5, 0.87], "scale": 0.54, "shadowScale": 1.10, "colliderRadius": 40},
    {"key": "wood_barrel", "anchor": [0.5, 0.91], "scale": 0.40, "shadowScale": 0.62, "colliderRadius": 24},
    {"key": "street_lamp", "anchor": [0.5, 0.95], "scale": 0.54, "shadowScale": 0.52, "colliderRadius": 14},
]


def remove_white_background(img: Image.Image) -> Image.Image:
    rgb = img.convert("RGB")
    w, h = rgb.size
    data = list(rgb.get_flattened_data() if hasattr(rgb, "get_flattened_data") else rgb.getdata())
    n = w * h

    # 1. Identify candidate near-white background pixels
    cand = bytearray(n)
    for i, (r, g, b) in enumerate(data):
        if r >= 245 and g >= 245 and b >= 243 and (max(r, g, b) - min(r, g, b)) <= 10:
            cand[i] = 1

    # 2. 4-connected flood fill from outer borders -> bg_mask
    bg_mask = bytearray(n)
    q: deque[int] = deque()

    def try_seed(idx: int) -> None:
        if cand[idx] and not bg_mask[idx]:
            bg_mask[idx] = 1
            q.append(idx)

    for x in range(w):
        try_seed(x)
        try_seed((h - 1) * w + x)
    for y in range(h):
        try_seed(y * w)
        try_seed(y * w + (w - 1))

    while q:
        idx = q.popleft()
        x = idx % w
        y = idx // w
        if x > 0:
            ni = idx - 1
            if cand[ni] and not bg_mask[ni]:
                bg_mask[ni] = 1
                q.append(ni)
        if x + 1 < w:
            ni = idx + 1
            if cand[ni] and not bg_mask[ni]:
                bg_mask[ni] = 1
                q.append(ni)
        if y > 0:
            ni = idx - w
            if cand[ni] and not bg_mask[ni]:
                bg_mask[ni] = 1
                q.append(ni)
        if y + 1 < h:
            ni = idx + w
            if cand[ni] and not bg_mask[ni]:
                bg_mask[ni] = 1
                q.append(ni)

    # 3. Detect outline-enclosed background holes (fence rails, well ropes, arm/branch gaps)
    # while leaving bright internal highlights/white wool intact!
    vis_int = bytearray(n)
    for start in range(n):
        if cand[start] and not bg_mask[start] and not vis_int[start]:
            comp: list[int] = []
            dark_edges = 0
            total_edges = 0
            vis_int[start] = 1
            q.append(start)
            while q:
                idx = q.popleft()
                comp.append(idx)
                x = idx % w
                y = idx // w
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h:
                        ni = ny * w + nx
                        if cand[ni]:
                            if not bg_mask[ni] and not vis_int[ni]:
                                vis_int[ni] = 1
                                q.append(ni)
                        else:
                            total_edges += 1
                            r, g, b = data[ni]
                            if (r + g + b) / 3.0 < 210.0:
                                dark_edges += 1
            if len(comp) >= 70 and total_edges > 0 and (dark_edges / total_edges) >= 0.15:
                for idx in comp:
                    bg_mask[idx] = 1

    # 4. Multi-source 8-connected BFS up to dist=2 for edge feathering + color decontamination
    dist_map = bytearray(n)  # 0 = unvisited, 1 = bg, 2 = dist1, 3 = dist2
    edge_q: deque[int] = deque()
    for i in range(n):
        if bg_mask[i]:
            dist_map[i] = 1
            edge_q.append(i)

    while edge_q:
        idx = edge_q.popleft()
        cur_d = dist_map[idx]
        if cur_d >= 3:
            continue
        x = idx % w
        y = idx // w
        next_d = cur_d + 1
        for dy in (-1, 0, 1):
            ny = y + dy
            if not (0 <= ny < h):
                continue
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                nx = x + dx
                if 0 <= nx < w:
                    ni = ny * w + nx
                    if dist_map[ni] == 0:
                        dist_map[ni] = next_d
                        if next_d < 3:
                            edge_q.append(ni)

    bg_r, bg_g, bg_b = 254.0, 254.0, 252.0
    out = bytearray(n * 4)
    for i, (r, g, b) in enumerate(data):
        off = i * 4
        dm = dist_map[i]
        if dm == 1:
            out[off] = 0
            out[off + 1] = 0
            out[off + 2] = 0
            out[off + 3] = 0
        elif dm in (2, 3):
            diff = max(abs(bg_r - r), abs(bg_g - g), abs(bg_b - b))
            if diff < 135.0:
                t = max(0.0, min(1.0, diff / 115.0))
                alpha_f = t * t * (3.0 - 2.0 * t)
                if dm == 3:
                    alpha_f = max(alpha_f, 0.55)
                denom = max(alpha_f, 0.08)
                cr = int(max(0.0, min(255.0, (r - (1.0 - alpha_f) * bg_r) / denom)))
                cg = int(max(0.0, min(255.0, (g - (1.0 - alpha_f) * bg_g) / denom)))
                cb = int(max(0.0, min(255.0, (b - (1.0 - alpha_f) * bg_b) / denom)))
                out[off] = cr
                out[off + 1] = cg
                out[off + 2] = cb
                out[off + 3] = int(round(alpha_f * 255.0))
            else:
                out[off] = r
                out[off + 1] = g
                out[off + 2] = b
                out[off + 3] = 255
        else:
            out[off] = r
            out[off + 1] = g
            out[off + 2] = b
            out[off + 3] = 255

    return Image.frombytes("RGBA", (w, h), bytes(out))


def extract_islands(rgba: Image.Image, expected_count: int, num_rows: int) -> list[tuple[int, int, int, int]]:
    w, h = rgba.size
    alpha = rgba.getchannel("A").tobytes()
    n = w * h
    fg = bytearray(1 if a > 16 else 0 for a in alpha)
    vis = bytearray(n)
    comps: list[list[int]] = []

    for start in range(n):
        if fg[start] and not vis[start]:
            vis[start] = 1
            q: deque[int] = deque([start])
            minx = maxx = start % w
            miny = maxy = start // w
            cnt = 0
            while q:
                idx = q.popleft()
                cnt += 1
                x = idx % w
                y = idx // w
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y
                for dy in (-2, -1, 0, 1, 2):
                    ny = y + dy
                    if 0 <= ny < h:
                        row = ny * w
                        for dx in (-2, -1, 0, 1, 2):
                            nx = x + dx
                            if 0 <= nx < w:
                                ni = row + nx
                                if fg[ni] and not vis[ni]:
                                    vis[ni] = 1
                                    q.append(ni)
            if cnt >= 15:
                comps.append([minx, miny, maxx, maxy, cnt])

    comps.sort(key=lambda c: -c[4])
    if len(comps) < expected_count:
        raise RuntimeError(f"Expected at least {expected_count} islands, found {len(comps)}")

    mains = comps[:expected_count]
    for sat in comps[expected_count:]:
        sx = (sat[0] + sat[2]) / 2.0
        sy = (sat[1] + sat[3]) / 2.0
        best_i = 0
        best_d = 1e9
        for i, m in enumerate(mains):
            dx = max(m[0] - sx, 0.0, sx - m[2])
            dy = max(m[1] - sy, 0.0, sy - m[3])
            d = math.hypot(dx, dy)
            if d < best_d:
                best_d = d
                best_i = i
        if best_d < 95.0:
            m = mains[best_i]
            m[0] = min(m[0], sat[0])
            m[1] = min(m[1], sat[1])
            m[2] = max(m[2], sat[2])
            m[3] = max(m[3], sat[3])
            m[4] += sat[4]

    row_h = h / float(num_rows)
    mains.sort(key=lambda m: (int(((m[1] + m[3]) / 2.0) // row_h), (m[0] + m[2]) / 2.0))
    return [(m[0], m[1], m[2], m[3]) for m in mains]


def crop_and_pad(rgba: Image.Image, bbox: tuple[int, int, int, int], pad: int = 10, max_dim: int | None = None) -> Image.Image:
    x0, y0, x1, y1 = bbox
    cw = x1 - x0 + 1
    ch = y1 - y0 + 1
    cropped = rgba.crop((x0, y0, x1 + 1, y1 + 1))
    canvas = Image.new("RGBA", (cw + pad * 2, ch + pad * 2), (0, 0, 0, 0))
    canvas.paste(cropped, (pad, pad))
    if max_dim is not None and max(canvas.size) > max_dim:
        scale = max_dim / float(max(canvas.size))
        nw = max(1, int(round(canvas.width * scale)))
        nh = max(1, int(round(canvas.height * scale)))
        canvas = canvas.resize((nw, nh), Image.Resampling.LANCZOS)
    return canvas


def build_qa_sheet(entries: list[tuple[str, Image.Image]]) -> None:
    cols = 5
    cell_w, cell_h = 240, 240
    rows = math.ceil(len(entries) / cols)
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (42, 62, 54, 255))
    draw = ImageDraw.Draw(sheet)

    # Checkerboard for transparency QA
    sq = 20
    for gy in range(0, sheet.height, sq):
        for gx in range(0, sheet.width, sq):
            if ((gx // sq) + (gy // sq)) % 2 == 0:
                draw.rectangle([gx, gy, gx + sq - 1, gy + sq - 1], fill=(54, 78, 68, 255))

    for i, (label, img) in enumerate(entries):
        r, c = divmod(i, cols)
        ox, oy = c * cell_w, r * cell_h
        thumb = img.copy()
        thumb.thumbnail((cell_w - 28, cell_h - 46), Image.Resampling.LANCZOS)
        px = ox + (cell_w - thumb.width) // 2
        py = oy + (cell_h - 24 - thumb.height) // 2
        sheet.alpha_composite(thumb, (px, py))
        draw.rectangle([ox + 8, oy + cell_h - 28, ox + cell_w - 8, oy + cell_h - 6], fill=(24, 34, 30, 210))
        draw.text((ox + 14, oy + cell_h - 23), label, fill=(240, 255, 248, 255))

    QA_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(QA_SHEET_PATH)
    print(f"Saved QA contact sheet: {QA_SHEET_PATH}")


def main() -> None:
    MONSTERS_DIR.mkdir(parents=True, exist_ok=True)
    PROPS_DIR.mkdir(parents=True, exist_ok=True)
    qa_entries: list[tuple[str, Image.Image]] = []

    # 1. Process hero.png
    hero_raw = Image.open(RAW_DIR / "hero.png")
    hero_rgba = remove_white_background(hero_raw)
    hero_bbox = hero_rgba.getbbox()
    if not hero_bbox:
        raise RuntimeError("hero.png produced empty alpha bbox")
    hero_out = crop_and_pad(
        hero_rgba,
        (hero_bbox[0], hero_bbox[1], hero_bbox[2] - 1, hero_bbox[3] - 1),
        pad=10,
        max_dim=384,
    )
    hero_out.save(SPRITES_DIR / "hero.png")
    qa_entries.append(("hero (-1)", hero_out))
    print(f"Processed hero.png -> {hero_out.size}")

    # 2. Process monsters_sheet.png (6 monsters)
    mon_raw = Image.open(RAW_DIR / "monsters_sheet.png")
    mon_rgba = remove_white_background(mon_raw)
    mon_islands = extract_islands(mon_rgba, expected_count=6, num_rows=2)
    for spec, bbox in zip(MONSTER_SPECS, mon_islands):
        out_img = crop_and_pad(mon_rgba, bbox, pad=10, max_dim=spec["maxDim"])
        out_path = MONSTERS_DIR / f"{spec['key']}.png"
        out_img.save(out_path)
        qa_entries.append((f"{spec['key']}", out_img))
        print(f"Processed monster {spec['key']}.png -> {out_img.size}")

    # 3. Process props_sheet.png (12 props)
    prop_raw = Image.open(RAW_DIR / "props_sheet.png")
    prop_rgba = remove_white_background(prop_raw)
    prop_islands = extract_islands(prop_rgba, expected_count=12, num_rows=3)
    for spec, bbox in zip(PROP_SPECS, prop_islands):
        out_img = crop_and_pad(prop_rgba, bbox, pad=10, max_dim=None)
        out_path = PROPS_DIR / f"{spec['key']}.png"
        out_img.save(out_path)
        qa_entries.append((f"{spec['key']}", out_img))
        print(f"Processed prop {spec['key']}.png -> {out_img.size}")

    # 4. Write relative-path asset-manifest.json (GitHub Pages compatible)
    manifest = {
        "version": 2,
        "fallbackMode": "procedural-pastel-chibi",
        "sprites": {
            "hero": {
                "idle": "./assets/sprites/hero.png",
                "anchor": [0.5, 0.93],
                "scale": 0.34,
                "naturalFacing": -1,
            },
            "dummy": {
                "idle": "./assets/sprites/dummy.png",
                "anchor": [0.5, 0.88],
                "scale": 0.44,
                "naturalFacing": 1,
            },
        },
        "props": {},
    }

    for spec in MONSTER_SPECS:
        manifest["sprites"][spec["key"]] = {
            "idle": f"./assets/sprites/monsters/{spec['key']}.png",
            "anchor": spec["anchor"],
            "scale": spec["scale"],
            "naturalFacing": spec["naturalFacing"],
        }

    for spec in PROP_SPECS:
        manifest["props"][spec["key"]] = {
            "idle": f"./assets/sprites/props/{spec['key']}.png",
            "anchor": spec["anchor"],
            "scale": spec["scale"],
            "shadowScale": spec["shadowScale"],
            "colliderRadius": spec["colliderRadius"],
        }

    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Updated {MANIFEST_PATH}")

    build_qa_sheet(qa_entries)


if __name__ == "__main__":
    main()
