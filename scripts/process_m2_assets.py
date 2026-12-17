#!/usr/bin/env python3
"""
Milestone 2 Asset Pipeline:
- Reads raw 2x2 sprite sheets + Boss sheet from public/assets/v3/raw/
- Finds exact pure-white gutters for clean 2x2 slicing
- Performs JPEG-aware flood-fill background removal, outline/FX-guarded enclosed
  hole removal, anti-halo alpha matting + white decontamination, and RGB edge
  color bleeding into transparent borders (for crisp WebGL alphaToCoverage/mipmaps)
- Aligns every sprite to exact Bottom-Center Foot Pivot (pivot = [0.5, 1.0]) with
  unified pixel density across all 4 Hero poses so Hero body scale never pops
- Outputs PNGs + public/assets/v3/manifest.json + dual-backdrop QA sheet
"""

from collections import deque
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
V3_DIR = ROOT / "public" / "assets" / "v3"
RAW_DIR = ROOT / "public" / "assets" / "raw"
MANIFEST_PATH = V3_DIR / "manifest.json"
QA_SHEET_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8c7b4f54-afc6-453e-9e79-e50305649177/scratch/m2_cutout_qa_sheet.png"
)


def find_white_gutter_center(im: Image.Image, axis: str, lo: int, hi: int) -> int:
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    white_runs: list[int] = []
    best_cnt = 10**9
    best_pos = (lo + hi) // 2

    for pos in range(lo, hi + 1):
        cnt = 0
        if axis == "x":
            for y in range(h):
                r, g, b = px[pos, y]
                if min(r, g, b) < 236 or (max(r, g, b) - min(r, g, b)) > 16:
                    cnt += 1
        else:
            for x in range(w):
                r, g, b = px[x, pos]
                if min(r, g, b) < 236 or (max(r, g, b) - min(r, g, b)) > 16:
                    cnt += 1
        if cnt == 0:
            white_runs.append(pos)
        if cnt < best_cnt:
            best_cnt = cnt
            best_pos = pos

    if white_runs:
        return white_runs[len(white_runs) // 2]
    return best_pos


def remove_white_bg_antihalo(
    img: Image.Image,
    *,
    hole_min_area: int = 55,
    hole_min_mean: float = 249.2,
    hole_edge_ratio: float = 0.28,
    allow_fx_holes: bool = True,
    remove_enclosed_holes: bool = True,
    hole_exclude_box: tuple[float, float, float, float] | None = None,
) -> Image.Image:
    rgb = img.convert("RGB")
    w, h = rgb.size
    data = list(rgb.get_flattened_data() if hasattr(rgb, "get_flattened_data") else rgb.getdata())
    n = w * h

    # 1. Candidate exterior background (tolerant of JPEG ringing near white)
    cand = bytearray(n)
    strict_white = bytearray(n)
    for i, (r, g, b) in enumerate(data):
        mx = max(r, g, b)
        mn = min(r, g, b)
        chroma = mx - mn
        if mn >= 238 and chroma <= 14:
            cand[i] = 1
        if mn >= 245 and chroma <= 8:
            strict_white[i] = 1

    # 2. 4-connected flood fill from outer cell borders -> bg_mask
    bg_mask = bytearray(n)
    q: deque[int] = deque()

    def seed(idx: int) -> None:
        if cand[idx] and not bg_mask[idx]:
            bg_mask[idx] = 1
            q.append(idx)

    for x in range(w):
        seed(x)
        seed((h - 1) * w + x)
    for y in range(h):
        seed(y * w)
        seed(y * w + (w - 1))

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

    # 3. Carefully remove outline/FX-enclosed background pockets (e.g. between legs,
    #    inside tornado spirals, inside boss outer lightning loops) while preserving
    #    white wool, hair, eyes, and bright specular highlights!
    if remove_enclosed_holes:
        vis_int = bytearray(n)
        for start in range(n):
            if strict_white[start] and not bg_mask[start] and not vis_int[start]:
                comp: list[int] = []
                total_edges = 0
                dark_or_fx_edges = 0
                bright_sum = 0.0
                cx_sum = 0.0
                cy_sum = 0.0
                vis_int[start] = 1
                q.append(start)
                while q:
                    idx = q.popleft()
                    comp.append(idx)
                    r0, g0, b0 = data[idx]
                    bright_sum += (r0 + g0 + b0) / 3.0
                    x = idx % w
                    y = idx // w
                    cx_sum += x
                    cy_sum += y
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h:
                            ni = ny * w + nx
                            if cand[ni] and not bg_mask[ni]:
                                if not vis_int[ni]:
                                    vis_int[ni] = 1
                                    q.append(ni)
                            elif not bg_mask[ni]:
                                total_edges += 1
                                r, g, b = data[ni]
                                luma = (r + g + b) / 3.0
                                chroma = max(r, g, b) - min(r, g, b)
                                if luma < 185.0 or (allow_fx_holes and chroma >= 28):
                                    dark_or_fx_edges += 1

                if hole_exclude_box is not None and len(comp) > 0:
                    nx_c = (cx_sum / len(comp)) / w
                    ny_c = (cy_sum / len(comp)) / h
                    ex0, ey0, ex1, ey1 = hole_exclude_box
                    if ex0 <= nx_c <= ex1 and ey0 <= ny_c <= ey1:
                        continue

                if (
                    len(comp) >= hole_min_area
                    and total_edges > 0
                    and (bright_sum / len(comp)) >= hole_min_mean
                    and (dark_or_fx_edges / total_edges) >= hole_edge_ratio
                ):
                    for idx in comp:
                        bg_mask[idx] = 1

    # 4. 8-connected multi-source BFS from bg_mask up to distance 3 (rings 1..3)
    dist_map = bytearray(n)  # 0=deep fg, 1=bg, 2=ring1, 3=ring2, 4=ring3
    edge_q: deque[int] = deque()
    for i in range(n):
        if bg_mask[i]:
            dist_map[i] = 1
            edge_q.append(i)

    while edge_q:
        idx = edge_q.popleft()
        cur_d = dist_map[idx]
        if cur_d >= 4:
            continue
        x = idx % w
        y = idx // w
        next_d = cur_d + 1
        for dy in (-1, 0, 1):
            ny = y + dy
            if not (0 <= ny < h):
                continue
            row = ny * w
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                nx = x + dx
                if 0 <= nx < w:
                    ni = row + nx
                    if dist_map[ni] == 0:
                        dist_map[ni] = next_d
                        if next_d < 4:
                            edge_q.append(ni)

    bg_r, bg_g, bg_b = 255.0, 255.0, 254.0
    out_r = bytearray(n)
    out_g = bytearray(n)
    out_b = bytearray(n)
    out_a = bytearray(n)

    def find_solid_neighbor_rgb(ix: int, iy: int) -> tuple[float, float, float] | None:
        sr = sg = sb = 0.0
        cnt = 0
        for r_rad in (1, 2):
            for dy in range(-r_rad, r_rad + 1):
                ny = iy + dy
                if not (0 <= ny < h):
                    continue
                row = ny * w
                for dx in range(-r_rad, r_rad + 1):
                    nx = ix + dx
                    if not (0 <= nx < w):
                        continue
                    ni = row + nx
                    if dist_map[ni] == 0 or dist_map[ni] == 4:
                        rr, gg, bb = data[ni]
                        sr += rr
                        sg += gg
                        sb += bb
                        cnt += 1
            if cnt > 0:
                return (sr / cnt, sg / cnt, sb / cnt)
        return None

    for i, (r, g, b) in enumerate(data):
        dm = dist_map[i]
        if dm == 1:
            out_a[i] = 0
        elif dm in (2, 3):
            diff = max(abs(bg_r - r), abs(bg_g - g), abs(bg_b - b))
            chroma = max(r, g, b) - min(r, g, b)
            # Combine white-distance and chroma so pastel colored FX arcs stay crisp
            strength = max(diff, chroma * 2.1)
            if dm == 2 and strength < 26.0:
                out_a[i] = 0
                continue

            if strength < 155.0:
                t = max(0.0, min(1.0, (strength - 18.0) / 118.0))
                alpha_f = t * t * (3.0 - 2.0 * t)
                if dm == 3:
                    alpha_f = max(alpha_f, 0.62)

                # Unmix white background mathematically (anti-halo decontamination)
                denom = max(alpha_f, 0.14)
                ur = max(0.0, min(255.0, (r - (1.0 - alpha_f) * bg_r) / denom))
                ug = max(0.0, min(255.0, (g - (1.0 - alpha_f) * bg_g) / denom))
                ub = max(0.0, min(255.0, (b - (1.0 - alpha_f) * bg_b) / denom))

                # Blend lightly with nearest solid interior color to crush residual JPEG halo
                if alpha_f < 0.85:
                    solid = find_solid_neighbor_rgb(i % w, i // w)
                    if solid is not None:
                        blend = (1.0 - alpha_f) * 0.55
                        ur = ur * (1.0 - blend) + solid[0] * blend
                        ug = ug * (1.0 - blend) + solid[1] * blend
                        ub = ub * (1.0 - blend) + solid[2] * blend

                out_r[i] = int(round(max(0.0, min(255.0, ur))))
                out_g[i] = int(round(max(0.0, min(255.0, ug))))
                out_b[i] = int(round(max(0.0, min(255.0, ub))))
                out_a[i] = int(round(alpha_f * 255.0))
            else:
                out_r[i] = r
                out_g[i] = g
                out_b[i] = b
                out_a[i] = 255
        else:
            out_r[i] = r
            out_g[i] = g
            out_b[i] = b
            out_a[i] = 255

    # 5. RGB Color Bleed into transparent border pixels (6 iterations)
    #    Guarantees zero white OR black mipmap/bilinear fringes under WebGL alphaToCoverage!
    valid = bytearray(1 if out_a[i] >= 96 else 0 for i in range(n))
    cur_frontier = [i for i in range(n) if valid[i]]
    for _ in range(6):
        next_frontier: list[int] = []
        updates: list[tuple[int, int, int, int]] = []
        seen_empty: set[int] = set()
        for idx in cur_frontier:
            x = idx % w
            y = idx // w
            for dy in (-1, 0, 1):
                ny = y + dy
                if not (0 <= ny < h):
                    continue
                row = ny * w
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx = x + dx
                    if 0 <= nx < w:
                        ni = row + nx
                        if not valid[ni] and ni not in seen_empty:
                            seen_empty.add(ni)
                            sr = sg = sb = 0
                            cnt = 0
                            for ndy in (-1, 0, 1):
                                nny = ny + ndy
                                if not (0 <= nny < h):
                                    continue
                                nrow = nny * w
                                for ndx in (-1, 0, 1):
                                    nnx = nx + ndx
                                    if 0 <= nnx < w:
                                        nni = nrow + nnx
                                        if valid[nni]:
                                            sr += out_r[nni]
                                            sg += out_g[nni]
                                            sb += out_b[nni]
                                            cnt += 1
                            if cnt > 0:
                                updates.append((ni, sr // cnt, sg // cnt, sb // cnt))
        for ni, rr, gg, bb in updates:
            valid[ni] = 1
            if out_a[ni] == 0:
                out_r[ni] = rr
                out_g[ni] = gg
                out_b[ni] = bb
            next_frontier.append(ni)
        cur_frontier = next_frontier
        if not cur_frontier:
            break

    rgba_bytes = bytearray(n * 4)
    for i in range(n):
        off = i * 4
        rgba_bytes[off] = out_r[i]
        rgba_bytes[off + 1] = out_g[i]
        rgba_bytes[off + 2] = out_b[i]
        rgba_bytes[off + 3] = out_a[i]

    return Image.frombytes("RGBA", (w, h), bytes(rgba_bytes))


def align_bottom_center_pivot(
    rgba: Image.Image,
    *,
    scale_factor: float | None = None,
    target_height: int | None = None,
    bottom_pad: int = 2,
    side_pad: int = 8,
    top_pad: int = 8,
    use_foot_centroid: bool = True,
) -> tuple[Image.Image, dict]:
    """
    Crops tight around opaque foreground, computes true foot/body horizontal
    center so u=0.5 sits cleanly under the character's feet (never shifted by
    wide swords or trailing scarves), pins bottom edge tightly to feet so
    v=0 rests directly on 3D terrain without floating, and resizes cleanly.
    """
    w, h = rgba.size
    a_bytes = rgba.getchannel("A").tobytes()
    minx, miny, maxx, maxy = w, h, -1, -1

    for y in range(h):
        row = y * w
        for x in range(w):
            if a_bytes[row + x] >= 48:
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y

    if maxx < minx:
        raise RuntimeError("No foreground pixels detected after cutout")

    # Compute horizontal anchor from the lower 30% solid body/feet band
    foot_y0 = max(miny, maxy - max(12, int((maxy - miny) * 0.30)))
    xs_sum = 0.0
    xs_w = 0.0
    if use_foot_centroid:
        rgb_bytes = rgba.tobytes()
        for y in range(foot_y0, maxy + 1):
            row = y * w
            for x in range(minx, maxx + 1):
                a = a_bytes[row + x]
                if a >= 180:
                    off = (row + x) * 4
                    r, g, b = rgb_bytes[off], rgb_bytes[off + 1], rgb_bytes[off + 2]
                    # Downweight bright cyan slash ribbons near bottom so hero's boots anchor X
                    is_bright_cyan = (b > 205 and g > 195 and r < 145)
                    wt = 0.12 if is_bright_cyan else 1.0
                    xs_sum += x * wt
                    xs_w += wt
    pivot_x_src = (xs_sum / xs_w) if xs_w > 40 else (minx + maxx) * 0.5

    # Symmetric horizontal extents around pivot_x_src so u=0.5 == exact foot center
    half_w = int(math.ceil(max(pivot_x_src - minx, maxx - pivot_x_src))) + side_pad
    crop_w = half_w * 2
    crop_h = (maxy - miny + 1) + top_pad + bottom_pad

    canvas = Image.new("RGBA", (crop_w, crop_h), (0, 0, 0, 0))
    tight = rgba.crop((minx, miny, maxx + 1, maxy + 1))
    paste_x = half_w - int(round(pivot_x_src - minx))
    paste_y = top_pad
    canvas.paste(tight, (paste_x, paste_y))

    if scale_factor is not None:
        out_w = max(32, int(round(crop_w * scale_factor)))
        out_h = max(32, int(round(crop_h * scale_factor)))
    elif target_height is not None:
        s = target_height / crop_h
        out_w = max(32, int(round(crop_w * s)))
        out_h = target_height
    else:
        out_w, out_h = crop_w, crop_h

    resized = canvas.resize((out_w, out_h), Image.Resampling.LANCZOS)

    # Re-bleed RGB on resized transparent pixels after LANCZOS to avoid fringe
    r_data = bytearray(resized.tobytes())
    rw, rh = resized.size
    rn = rw * rh
    valid = bytearray(1 if r_data[i * 4 + 3] >= 90 else 0 for i in range(rn))
    frontier = [i for i in range(rn) if valid[i]]
    for _ in range(3):
        nxt: list[int] = []
        upd: list[tuple[int, int, int, int]] = []
        seen: set[int] = set()
        for idx in frontier:
            x = idx % rw
            y = idx // rw
            for dy in (-1, 0, 1):
                ny = y + dy
                if not (0 <= ny < rh):
                    continue
                row = ny * rw
                for dx in (-1, 0, 1):
                    nx = x + dx
                    if 0 <= nx < rw:
                        ni = row + nx
                        if not valid[ni] and ni not in seen:
                            seen.add(ni)
                            sr = sg = sb = cnt = 0
                            for ndy in (-1, 0, 1):
                                nny = ny + ndy
                                if not (0 <= nny < rh):
                                    continue
                                nrow = nny * rw
                                for ndx in (-1, 0, 1):
                                    nnx = nx + ndx
                                    if 0 <= nnx < rw:
                                        nni = nrow + nnx
                                        if valid[nni]:
                                            off = nni * 4
                                            sr += r_data[off]
                                            sg += r_data[off + 1]
                                            sb += r_data[off + 2]
                                            cnt += 1
                            if cnt > 0:
                                upd.append((ni, sr // cnt, sg // cnt, sb // cnt))
        for ni, rr, gg, bb in upd:
            valid[ni] = 1
            off = ni * 4
            if r_data[off + 3] == 0:
                r_data[off] = rr
                r_data[off + 1] = gg
                r_data[off + 2] = bb
            nxt.append(ni)
        frontier = nxt
        if not frontier:
            break

    final_img = Image.frombytes("RGBA", (rw, rh), bytes(r_data))
    return final_img, {
        "srcBBox": [minx, miny, maxx, maxy],
        "srcBodyHeight": maxy - miny + 1,
        "width": rw,
        "height": rh,
        "pivot": [0.5, 1.0],
    }


def main() -> None:
    V3_DIR.mkdir(parents=True, exist_ok=True)
    QA_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)

    # 1. Process Hero 2x2 Action Sheet (unified pixel scale across all 4 poses!)
    hero_sheet = Image.open(RAW_DIR / "hero_actions_sheet.jpg").convert("RGB")
    hw, hh = hero_sheet.size
    hx = find_white_gutter_center(hero_sheet, "x", hw // 2 - 90, hw // 2 + 90)
    hy = find_white_gutter_center(hero_sheet, "y", hh // 2 - 90, hh // 2 + 90)
    print(f"[Hero] 2x2 split at x={hx}, y={hy}")

    hero_quads = {
        "idle": hero_sheet.crop((0, 0, hx, hy)),
        "run": hero_sheet.crop((hx, 0, hw, hy)),
        "slash": hero_sheet.crop((0, hy, hx, hh)),
        "ultimate": hero_sheet.crop((hx, hy, hw, hh)),
    }

    hero_cutouts: dict[str, Image.Image] = {}
    for key, crop in hero_quads.items():
        hero_cutouts[key] = remove_white_bg_antihalo(
            crop,
            hole_min_area=55,
            hole_min_mean=249.5,
            hole_edge_ratio=0.30,
            allow_fx_holes=(key in ("slash", "ultimate")),
            remove_enclosed_holes=True,
        )

    # Compute unified scale from Idle so hero height == 2.48m consistently across all 4 actions
    idle_probe, idle_info = align_bottom_center_pivot(hero_cutouts["idle"], target_height=512)
    hero_scale = 512.0 / (idle_info["srcBodyHeight"] + 10)
    hero_px_per_meter = 512.0 / 2.48  # ~206.45 px/m

    hero_manifest: dict[str, dict] = {}
    qa_entries: list[tuple[str, Image.Image]] = []

    for key in ("idle", "run", "slash", "ultimate"):
        aligned, info = align_bottom_center_pivot(
            hero_cutouts[key],
            scale_factor=hero_scale,
            bottom_pad=2,
            side_pad=8,
            top_pad=8,
            use_foot_centroid=True,
        )
        out_path = V3_DIR / f"hero_{key}.png"
        aligned.save(out_path, optimize=True)
        pose_boost = 1.16 if key == "ultimate" else 1.0
        world_w = round((info["width"] / hero_px_per_meter) * pose_boost, 3)
        world_h = round((info["height"] / hero_px_per_meter) * pose_boost, 3)
        hero_manifest[key] = {
            "url": f"./assets/v3/hero_{key}.png",
            "width": info["width"],
            "height": info["height"],
            "worldWidth": world_w,
            "worldHeight": world_h,
            "pivot": [0.5, 1.0],
            "naturalFacing": -1,
        }
        qa_entries.append((f"hero_{key} ({world_w}x{world_h}m)", aligned))
        print(f"  saved {out_path.name}: {info['width']}x{info['height']} -> {world_w}m x {world_h}m")

    # 2. Process 4-Element Monsters 2x2 Sheet
    mon_sheet = Image.open(RAW_DIR / "monsters_4elements_sheet.jpg").convert("RGB")
    mw, mh = mon_sheet.size
    mx = find_white_gutter_center(mon_sheet, "x", mw // 2 - 90, mw // 2 + 90)
    my = find_white_gutter_center(mon_sheet, "y", mh // 2 - 90, mh // 2 + 90)
    print(f"[Monsters] 2x2 split at x={mx}, y={my}")

    monster_specs = [
        ("wind", "疾風靈狐", (0, 0, mx, my), 1.82, True),
        ("fire", "熾炎小獅", (mx, 0, mw, my), 1.76, False),
        ("water", "珊瑚水靈", (0, my, mx, mh), 1.56, False),
        ("thunder", "紫電翼蝠", (mx, my, mw, mh), 1.78, True),
    ]

    monsters_manifest: dict[str, dict] = {}
    for elem, display_name, box, world_h, allow_fx_holes in monster_specs:
        crop = mon_sheet.crop(box)
        cut = remove_white_bg_antihalo(
            crop,
            hole_min_area=55,
            hole_min_mean=250.0,
            hole_edge_ratio=0.34,
            allow_fx_holes=allow_fx_holes,
            remove_enclosed_holes=True,
        )
        aligned, info = align_bottom_center_pivot(
            cut,
            target_height=448,
            bottom_pad=2,
            side_pad=8,
            top_pad=8,
            use_foot_centroid=True,
        )
        out_path = V3_DIR / f"monster_{elem}.png"
        aligned.save(out_path, optimize=True)
        world_w = round(world_h * (info["width"] / info["height"]), 3)
        monsters_manifest[elem] = {
            "url": f"./assets/v3/monster_{elem}.png",
            "name": display_name,
            "element": elem,
            "width": info["width"],
            "height": info["height"],
            "worldWidth": world_w,
            "worldHeight": world_h,
            "pivot": [0.5, 1.0],
            "naturalFacing": -1,
        }
        qa_entries.append((f"monster_{elem} ({world_w}x{world_h}m)", aligned))
        print(f"  saved {out_path.name}: {info['width']}x{info['height']} -> {world_w}m x {world_h}m")

    # 3. Process Boss: Thunder Cloud Sheep King (2.5x normal monster scale -> ~4.35m tall!)
    boss_raw = Image.open(RAW_DIR / "boss_thunder_sheep.jpg").convert("RGB")
    boss_cut = remove_white_bg_antihalo(
        boss_raw,
        hole_min_area=65,
        hole_min_mean=250.5,
        hole_edge_ratio=0.35,
        allow_fx_holes=True,
        remove_enclosed_holes=True,
        hole_exclude_box=(0.14, 0.08, 0.86, 0.88),
    )
    boss_aligned, boss_info = align_bottom_center_pivot(
        boss_cut,
        target_height=640,
        bottom_pad=2,
        side_pad=10,
        top_pad=10,
        use_foot_centroid=True,
    )
    boss_out = V3_DIR / "boss_thunder_sheep.png"
    boss_aligned.save(boss_out, optimize=True)
    boss_world_h = 4.35  # 2.5x normal monster (~1.74m * 2.5)
    boss_world_w = round(boss_world_h * (boss_info["width"] / boss_info["height"]), 3)
    boss_manifest = {
        "url": "./assets/v3/boss_thunder_sheep.png",
        "name": "雷雲羊王 · 奧拉",
        "element": "thunder",
        "width": boss_info["width"],
        "height": boss_info["height"],
        "worldWidth": boss_world_w,
        "worldHeight": boss_world_h,
        "pivot": [0.5, 1.0],
        "naturalFacing": -1,
    }
    qa_entries.append((f"boss_thunder_sheep ({boss_world_w}x{boss_world_h}m)", boss_aligned))
    print(f"  saved {boss_out.name}: {boss_info['width']}x{boss_info['height']} -> {boss_world_w}m x {boss_world_h}m")

    # 4. Write public/assets/v3/manifest.json
    manifest = {
        "version": 2,
        "pivotConvention": "bottom-center [0.5, 1.0]",
        "hero": hero_manifest,
        "monsters": monsters_manifest,
        "boss": {
            "thunder_sheep_king": boss_manifest,
        },
        "elementMatrix": {
            "counterMultiplier": 1.35,
            "counters": {
                "fire": "wind",
                "wind": "thunder",
                "thunder": "water",
                "water": "fire",
            },
        },
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote manifest -> {MANIFEST_PATH}")

    # 5. Build Dual-Backdrop QA Sheet (top half dark slate to expose white halos;
    #    bottom half pastel green grass with red pivot crosshair + ground baseline!)
    cols = 3
    rows = 3
    tile_w, tile_h = 360, 380
    qa = Image.new("RGBA", (cols * tile_w, rows * tile_h), (30, 41, 59, 255))
    draw = ImageDraw.Draw(qa)

    for idx, (label, sp) in enumerate(qa_entries):
        r = idx // cols
        c = idx % cols
        x0 = c * tile_w
        y0 = r * tile_h
        # Split tile background: left half dark slate (#1e293b), right half pastel meadow (#7cc66d)
        draw.rectangle([x0, y0, x0 + tile_w // 2, y0 + tile_h], fill=(28, 38, 56, 255))
        draw.rectangle([x0 + tile_w // 2, y0, x0 + tile_w, y0 + tile_h], fill=(124, 198, 109, 255))
        draw.rectangle([x0, y0, x0 + tile_w - 1, y0 + tile_h - 1], outline=(203, 213, 225, 255), width=2)

        # Fit sprite inside tile with bottom-center pinned at baseline (y0 + tile_h - 24)
        base_y = y0 + tile_h - 24
        max_w = tile_w - 28
        max_h = tile_h - 68
        sc = min(max_w / sp.width, max_h / sp.height)
        sw = max(1, int(round(sp.width * sc)))
        sh = max(1, int(round(sp.height * sc)))
        thumb = sp.resize((sw, sh), Image.Resampling.LANCZOS)

        cx = x0 + tile_w // 2
        px = cx - sw // 2
        py = base_y - sh
        qa.alpha_composite(thumb, (px, py))

        # Draw ground baseline + foot pivot crosshair
        draw.line([(x0 + 12, base_y), (x0 + tile_w - 12, base_y)], fill=(254, 240, 138, 255), width=2)
        draw.ellipse([cx - 5, base_y - 5, cx + 5, base_y + 5], fill=(244, 63, 94, 255))
        draw.rectangle([x0 + 6, y0 + 6, x0 + tile_w - 6, y0 + 28], fill=(15, 23, 42, 210))
        draw.text((x0 + 12, y0 + 11), label, fill=(255, 255, 255, 255))

    qa.convert("RGB").save(QA_SHEET_PATH)
    print(f"Wrote QA sheet -> {QA_SHEET_PATH}")


if __name__ == "__main__":
    main()
