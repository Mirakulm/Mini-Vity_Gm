#!/usr/bin/env python3
"""
Flood-fill pure-white background removal + alpha edge feathering + WebP packing
for Southwind Highlands 2.5D hand-painted diorama assets.
Uses Pillow only (no numpy required).
"""

from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter

ART_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/af7244d9-480b-4fd4-a2b0-eeebb17f5e71"
)
OUT_DIR = Path("/home/antigravity/Mirakulm/Mini-Vity_Gm/public/assets/camp")
PREVIEW_PATH = ART_DIR / "camp_cutout_sheet_preview.png"

ASSETS = [
    ("camp_plaza_plate", "plaza.webp", 1024, "plaza"),
    ("camp_pavilion_25d", "pavilion.webp", 640, "sprite"),
    ("portal_arch_25d", "portal_arch.webp", 512, "portal"),
    ("camp_props_barrels_25d", "props_barrels.webp", 512, "sprite"),
    ("camp_bush_cluster_25d", "bush.webp", 384, "sprite"),
    ("camp_tree_oak_25d", "tree_oak.webp", 512, "sprite"),
    ("camp_tree_sakura_25d", "tree_sakura.webp", 512, "sprite"),
    ("camp_boulder_moss_25d", "boulder.webp", 384, "sprite"),
    ("camp_notice_board_25d", "notice_board.webp", 512, "sprite"),
    ("camp_campfire_hearth_25d", "campfire_hearth.webp", 448, "sprite"),
    ("camp_log_seat_25d", "log_seat.webp", 256, "sprite"),
    ("camp_lantern_post_25d", "lantern_post.webp", 384, "sprite"),
]


def find_latest(prefix: str) -> Path:
    matches = sorted(ART_DIR.glob(f"{prefix}_*.jpg")) + sorted(ART_DIR.glob(f"{prefix}_*.png"))
    if not matches:
        raise FileNotFoundError(f"Missing generated asset for prefix: {prefix}")
    return matches[-1]


def is_bg_pixel(r: int, g: int, b: int, thresh: int = 236, chroma: int = 22) -> bool:
    return r >= thresh and g >= thresh and b >= thresh and (max(r, g, b) - min(r, g, b)) <= chroma


def flood_remove_white(img: Image.Image, extra_seeds: list[tuple[int, int]] | None = None, thresh: int = 234) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def push(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h:
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y]
                if is_bg_pixel(r, g, b, thresh=thresh, chroma=24):
                    visited[idx] = 1
                    q.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)
    if extra_seeds:
        for sx, sy in extra_seeds:
            push(sx, sy)

    while q:
        x, y = q.popleft()
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, 0)
        if x > 0:
            push(x - 1, y)
        if x + 1 < w:
            push(x + 1, y)
        if y > 0:
            push(x, y - 1)
        if y + 1 < h:
            push(x, y + 1)

    # Anti-halo pass: soften white fringe on opaque pixels touching transparent background
    alpha = rgba.split()[3]
    alpha_px = alpha.load()
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if alpha_px[x, y] == 0:
                continue
            r, g, b, a = px[x, y]
            # Check 4-neighbor transparency
            touches_bg = (
                alpha_px[x - 1, y] == 0
                or alpha_px[x + 1, y] == 0
                or alpha_px[x, y - 1] == 0
                or alpha_px[x, y + 1] == 0
            )
            if touches_bg:
                lum = (r + g + b) / 3.0
                if lum > 208 and (max(r, g, b) - min(r, g, b)) < 30:
                    # Drop bright near-white JPEG compression fringe
                    new_a = int(max(0, min(255, (242 - lum) * 6.5)))
                    darken = 0.72
                    px[x, y] = (int(r * darken), int(g * darken), int(b * darken), new_a)

    # Tiny 1px edge smoothing on alpha channel only
    a_band = rgba.split()[3]
    a_soft = a_band.filter(ImageFilter.BoxBlur(0.55))
    # Keep interior solid while softening fringe
    a_band_px = a_band.load()
    a_soft_px = a_soft.load()
    for y in range(h):
        for x in range(w):
            v0 = a_band_px[x, y]
            vs = a_soft_px[x, y]
            if v0 == 255 and vs > 210:
                a_soft_px[x, y] = 255
            elif v0 == 0 and vs < 45:
                a_soft_px[x, y] = 0
    rgba.putalpha(a_soft)
    return rgba


def trim_and_fit(rgba: Image.Image, target_size: int, pad_ratio: float = 0.02) -> Image.Image:
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    w, h = rgba.size
    inner = int(target_size * (1 - pad_ratio * 2))
    scale = min(inner / max(1, w), inner / max(1, h))
    nw = max(1, round(w * scale))
    nh = max(1, round(h * scale))
    resized = rgba.resize((nw, nh), Image.Resampling.LANCZOS)
    # Place horizontally centered, anchored cleanly at bottom edge (minus tiny pad) for sprites!
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    oy = target_size - nh
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def process_plaza(img: Image.Image, target_size: int) -> Image.Image:
    rgba = flood_remove_white(img, thresh=232)
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    # Resize tightly centered in square with minimal soft margin
    w, h = rgba.size
    side = int(target_size * 0.96)
    scale = min(side / max(1, w), side / max(1, h))
    nw, nh = round(w * scale), round(h * scale)
    resized = rgba.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def remove_enclosed_white_pockets(rgba: Image.Image, min_area: int = 10, thresh: int = 240, chroma: int = 12) -> Image.Image:
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    for y0 in range(h):
        for x0 in range(w):
            idx0 = y0 * w + x0
            if visited[idx0]:
                continue
            r, g, b, a = px[x0, y0]
            if a == 0 or not is_bg_pixel(r, g, b, thresh=thresh, chroma=chroma):
                continue
            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(x0, y0)])
            visited[idx0] = 1
            while q:
                x, y = q.popleft()
                comp.append((x, y))
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not visited[nidx]:
                            nr, ng, nb, na = px[nx, ny]
                            if na > 0 and is_bg_pixel(nr, ng, nb, thresh=thresh, chroma=chroma):
                                visited[nidx] = 1
                                q.append((nx, ny))
            if len(comp) >= min_area:
                for x, y in comp:
                    r, g, b, _ = px[x, y]
                    px[x, y] = (r, g, b, 0)
    return rgba


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    preview_tiles: list[tuple[str, Image.Image]] = []
    pocket_clean = {"props_barrels.webp", "tree_oak.webp", "tree_sakura.webp", "lantern_post.webp", "notice_board.webp", "bush.webp"}

    for prefix, out_name, size, mode in ASSETS:
        src = find_latest(prefix)
        img = Image.open(src)
        if mode == "plaza":
            out = process_plaza(img, size)
        elif mode == "portal":
            # Also seed inside the hollow center archway doorway!
            w, h = img.size
            seeds = [(w // 2, int(h * 0.48)), (w // 2, int(h * 0.56)), (w // 2, int(h * 0.40))]
            rgba = flood_remove_white(img, extra_seeds=seeds, thresh=230)
            out = trim_and_fit(rgba, size, pad_ratio=0.015)
        else:
            rgba = flood_remove_white(img, thresh=232)
            if out_name in pocket_clean:
                rgba = remove_enclosed_white_pockets(rgba, min_area=12, thresh=239, chroma=13)
            out = trim_and_fit(rgba, size, pad_ratio=0.015)

        out_path = OUT_DIR / out_name
        out.save(out_path, format="WEBP", quality=88, method=6)
        kb = out_path.stat().st_size / 1024
        print(f"OK {out_name:24s} {size}x{size}  {kb:6.1f} KB  <- {src.name}")
        preview_tiles.append((out_name, out))

    # Build a dark-slate checkerboard verification sheet so halos/holes are instantly obvious!
    cols = 4
    rows = (len(preview_tiles) + cols - 1) // cols
    cell = 260
    sheet = Image.new("RGB", (cols * cell, rows * cell), (36, 44, 58))
    sp = sheet.load()
    for y in range(rows * cell):
        for x in range(cols * cell):
            if ((x // 16) + (y // 16)) % 2 == 0:
                sp[x, y] = (46, 56, 72)
            else:
                sp[x, y] = (30, 38, 50)

    for idx, (_name, tile) in enumerate(preview_tiles):
        r, c = divmod(idx, cols)
        thumb = tile.resize((cell - 16, cell - 16), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (c * cell + 8, r * cell + 8), thumb)

    sheet.save(PREVIEW_PATH, format="PNG")
    print(f"PREVIEW saved -> {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
