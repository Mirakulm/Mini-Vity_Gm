#!/usr/bin/env python3
"""
RO 259 Animated GIFs -> 3D Horizontal Transparent WebP Sprite Sheet Batch Importer
-----------------------------------------------------------------------------------
Reads all 259 animated RO monster `.gif` files from `Game/m3_怪物/` (caching local raw
GIFs in gitignored `assets_raw/m3_怪物/`), preserves transparent backgrounds, anchors every
frame to a unified Bottom-Center Pivot, bleeds opaque edge RGB into transparent pixels
to eliminate WebGL bilinear fringes, packs horizontal strips as transparent WebP (quality=85),
removes legacy `*_sheet.png`, writes `public/assets/mobs/mobs_manifest.json`, and generates
`src/data/ro_world_mobs_generated.ts` covering all 42 World Map zones with 259 unique
exclusive materials and 259 unique cards.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from PIL import Image

DEFAULT_GDRIVE_FOLDER_ID = "1dv8Ck7j9AQrwRUjiqIo3mJwtf0UBVEeg"

# 4 Chinese-named GIFs mapped deterministically to synthetic IDs
NON_NUMERIC_FILENAME_MAP: dict[str, tuple[int, str]] = {
    "亡靈魔書.gif": (9001, "亡靈魔書"),
    "千年老妖.gif": (9002, "千年老妖"),
    "達納托斯的怨懟.gif": (9003, "達納托斯的怨懟"),
    "鴉魔男爵.gif": (9004, "鴉魔男爵"),
}
SYNTHETIC_TO_SOURCE_FILENAME: dict[int, str] = {
    mob_id: fname for fname, (mob_id, _) in NON_NUMERIC_FILENAME_MAP.items()
}

MAX_WEBGL_SHEET_WIDTH = 4096
MAX_CELL_HEIGHT = 260
CELL_PAD_X = 2
CELL_PAD_TOP = 2
CELL_PAD_BOTTOM = 1
WEBP_QUALITY = 85

# 42 RO World Zones (7x6 grid): (zoneId, biome, minLv, maxLv, dangerTier, count)
# Note: 7 zones * 7 species + 35 zones * 6 species = 49 + 210 = 259 total unique mobs!
WORLD_ZONE_SPECS: list[dict[str, Any]] = [
    # Row 4 (Lv.1..62, includes Chapter 1 southwind flagship!)
    {"id": "southwind", "biome": "prairie", "minLv": 1, "maxLv": 12, "danger": "normal", "count": 7},
    {"id": "prontera_west", "biome": "prairie", "minLv": 8, "maxLv": 16, "danger": "normal", "count": 6},
    {"id": "prontera_north", "biome": "forest", "minLv": 14, "maxLv": 24, "danger": "normal", "count": 6},
    {"id": "alberta_bay", "biome": "water", "minLv": 18, "maxLv": 28, "danger": "normal", "count": 6},
    {"id": "sograt_west", "biome": "desert", "minLv": 12, "maxLv": 22, "danger": "normal", "count": 6},
    {"id": "morroc_oasis", "biome": "desert", "minLv": 16, "maxLv": 28, "danger": "normal", "count": 6},
    {"id": "payon_cherry", "biome": "forest", "minLv": 20, "maxLv": 32, "danger": "normal", "count": 6},
    {"id": "ant_hell", "biome": "cavern", "minLv": 24, "maxLv": 36, "danger": "dungeon", "count": 6},
    {"id": "emerald_lake", "biome": "water", "minLv": 26, "maxLv": 38, "danger": "normal", "count": 7},
    {"id": "byalan_island", "biome": "water", "minLv": 34, "maxLv": 48, "danger": "dungeon", "count": 6},
    {"id": "umbala_jungle", "biome": "forest", "minLv": 36, "maxLv": 48, "danger": "normal", "count": 6},
    {"id": "payon_cave", "biome": "cavern", "minLv": 40, "maxLv": 56, "danger": "mvp", "count": 6},
    {"id": "louyang_grove", "biome": "forest", "minLv": 42, "maxLv": 55, "danger": "normal", "count": 6},
    {"id": "turtle_shore", "biome": "water", "minLv": 44, "maxLv": 58, "danger": "normal", "count": 6},
    {"id": "sphinx_tomb", "biome": "cavern", "minLv": 46, "maxLv": 62, "danger": "mvp", "count": 6},
    {"id": "izlude_arena", "biome": "water", "minLv": 48, "maxLv": 62, "danger": "normal", "count": 6},
    {"id": "amatsu_shrine", "biome": "sanctum", "minLv": 52, "maxLv": 68, "danger": "normal", "count": 6},
    {"id": "geffen_woods", "biome": "forest", "minLv": 54, "maxLv": 68, "danger": "normal", "count": 6},
    {"id": "turtle_palace", "biome": "cavern", "minLv": 58, "maxLv": 74, "danger": "mvp", "count": 6},
    {"id": "flame_canyon", "biome": "volcano", "minLv": 62, "maxLv": 78, "danger": "mvp", "count": 7},
    {"id": "pyramid_deep", "biome": "sanctum", "minLv": 65, "maxLv": 82, "danger": "mvp", "count": 6},
    {"id": "einbroch_mine", "biome": "cavern", "minLv": 68, "maxLv": 82, "danger": "dungeon", "count": 6},
    {"id": "thor_outskirts", "biome": "volcano", "minLv": 72, "maxLv": 86, "danger": "normal", "count": 6},
    {"id": "geffen_tower", "biome": "cavern", "minLv": 74, "maxLv": 90, "danger": "dungeon", "count": 6},
    {"id": "juno_plateau", "biome": "prairie", "minLv": 76, "maxLv": 90, "danger": "normal", "count": 6},
    {"id": "veins_canyon", "biome": "desert", "minLv": 78, "maxLv": 94, "danger": "normal", "count": 6},
    {"id": "glast_outskirts", "biome": "forest", "minLv": 82, "maxLv": 96, "danger": "normal", "count": 6},
    {"id": "ice_cave_1", "biome": "snow", "minLv": 85, "maxLv": 98, "danger": "normal", "count": 6},
    {"id": "juperos_ruins", "biome": "cavern", "minLv": 88, "maxLv": 104, "danger": "dungeon", "count": 6},
    {"id": "rachel_sanctum", "biome": "sanctum", "minLv": 90, "maxLv": 108, "danger": "dungeon", "count": 6},
    {"id": "thor_volcano", "biome": "volcano", "minLv": 95, "maxLv": 116, "danger": "mvp", "count": 6},
    {"id": "ice_cave_deep", "biome": "cavern", "minLv": 98, "maxLv": 114, "danger": "dungeon", "count": 6},
    {"id": "glast_chivalry", "biome": "sanctum", "minLv": 105, "maxLv": 126, "danger": "mvp", "count": 6},
    {"id": "frost_village", "biome": "snow", "minLv": 110, "maxLv": 122, "danger": "normal", "count": 6},
    {"id": "lutie_snowfield", "biome": "snow", "minLv": 115, "maxLv": 128, "danger": "normal", "count": 6},
    {"id": "morroc_crack", "biome": "volcano", "minLv": 120, "maxLv": 145, "danger": "mvp", "count": 6},
    {"id": "toy_cavern", "biome": "cavern", "minLv": 125, "maxLv": 140, "danger": "dungeon", "count": 6},
    {"id": "thunder_altar", "biome": "sanctum", "minLv": 135, "maxLv": 155, "danger": "mvp", "count": 7},
    {"id": "thanatos_tower", "biome": "sanctum", "minLv": 140, "maxLv": 160, "danger": "mvp", "count": 7},
    {"id": "valkyrie_hall", "biome": "sanctum", "minLv": 145, "maxLv": 165, "danger": "mvp", "count": 7},
    {"id": "niflheim_abyss", "biome": "cavern", "minLv": 158, "maxLv": 172, "danger": "dungeon", "count": 6},
    {"id": "biolab_sanctum", "biome": "sanctum", "minLv": 168, "maxLv": 180, "danger": "mvp", "count": 7},
]

# Signature anchored rosters for flagship / iconic RO zones (boss MUST be last element!)
PINNED_ZONE_MOBS: dict[str, list[int]] = {
    "southwind": [1062, 1004, 1010, 1060, 1096, 1059, 3810],
    "emerald_lake": [1120, 1065, 1314, 1630, 20774, 2535, 2529],
    "flame_canyon": [1101, 1385, 1366, 1283, 1383, 1367, 1719],
    "thunder_altar": [1509, 1191, 1131, 20844, 1219, 1752, 1373],
    "payon_cave": [1026, 1170, 1140, 1167, 1416, 1150],
    "sphinx_tomb": [1148, 1154, 1178, 1280, 1098, 1038],
    "pyramid_deep": [1008, 1164, 1169, 1275, 1511, 1157],
    "turtle_palace": [1315, 1316, 1319, 1324, 1514, 1312],
    "glast_chivalry": [1132, 1208, 1268, 1291, 1272, 1039],
    "amatsu_shrine": [1401, 1403, 1404, 1405, 1418, 1492],
    "ice_cave_deep": [1365, 1378, 1252, 2534, 1713, 1252],  # 1252 pinned below cleanly (deduped)
    "thanatos_tower": [1653, 1699, 1701, 1702, 1703, 1704, 9003],
    "valkyrie_hall": [1668, 1681, 1705, 1706, 1755, 20845, 1751],
    "biolab_sanctum": [1646, 1647, 1648, 1649, 1650, 1651, 1658],
}
# Fix duplicate 1252 in pinned ice_cave_deep -> put 1252 in lutie_snowfield, 2534 as ice_cave_deep boss
PINNED_ZONE_MOBS["ice_cave_deep"] = [1365, 1378, 1713, 1720, 2404, 2534]
PINNED_ZONE_MOBS["lutie_snowfield"] = [1376, 1379, 1406, 1513, 1584, 1252]

KNOWN_MOB_NAMES: dict[int, str] = {
    1004: "蜂兵",
    1008: "腐屍",
    1010: "樹精",
    1026: "妖道",
    1032: "噬人花",
    1033: "長老樹精",
    1038: "俄塞里斯",
    1039: "魔神巴風特",
    1047: "佩可幼蛋靈",
    1050: "砂漠大嘴鳥",
    1055: "狂暴刺蝟蟲",
    1058: "毒刺蟲蛹",
    1059: "蜂后",
    1060: "大腳熊",
    1061: "夢魘馬靈",
    1062: "聖誕波利",
    1065: "海神史特盧夫",
    1072: "暗夜小精靈",
    1078: "赤紅螞蟻",
    1079: "工蟻守護者",
    1080: "碧綠曼陀蘿",
    1081: "食人花怪",
    1082: "枯木精靈",
    1083: "沙漠食人草",
    1084: "藍晶蘑菇",
    1085: "紅毒蘑菇",
    1088: "搖滾蝗蟲",
    1096: "天使波利",
    1098: "安畢斯",
    1101: "小巴風特",
    1107: "沙漠幼狼",
    1110: "青蛙侍衛",
    1116: "暗黑狼犬",
    1117: "邪惡使者",
    1118: "叢林樹妖",
    1120: "幽靈波利",
    1125: "礦坑飛蛾",
    1126: "荒漠毒蜂",
    1131: "幻影魔卡·小丑",
    1132: "邪骸浪人",
    1140: "暗夜巫婆",
    1142: "海岸巨蟹",
    1143: "魔法傀儡",
    1146: "馬爾杜克",
    1147: "蟻后瑪雅",
    1148: "美杜莎",
    1150: "月夜貓",
    1151: "沙漠黑狐",
    1152: "獸人腐屍",
    1154: "帕莎納鬥士",
    1157: "法老王",
    1160: "泥人魔像",
    1161: "灰森靈",
    1164: "鎮魂曲行者",
    1167: "蒼炎鬼火",
    1169: "邪骸戰士",
    1170: "幽怨鬼女",
    1176: "邪骸礦工",
    1178: "雙頭蛇妖",
    1185: "紫霧魅影",
    1191: "遠古魔書寶箱",
    1193: "時鐘小怪",
    1198: "暗黑祭司",
    1200: "狂熱惡靈使",
    1201: "烈焰小惡魔",
    1208: "流浪劍客",
    1219: "深淵騎士",
    1243: "風精靈侍衛",
    1247: "綠野小丑鳥",
    1249: "毒甲飛蟲",
    1252: "冰晶狼王·卡崙",
    1260: "暗神官",
    1261: "狂暴野山豬",
    1267: "玩具熊戰士",
    1268: "血腥騎士",
    1269: "古鐘樓守衛",
    1270: "時之魔導師",
    1272: "黑暗之王",
    1275: "愛麗絲女僕",
    1277: "狂野向日葵",
    1278: "礦石巨像",
    1280: "狂暴木乃伊",
    1283: "奇美拉",
    1286: "單眼異魔",
    1287: "邪惡劍靈",
    1291: "死靈食屍王",
    1295: "風魔大法師",
    1297: "魔導古鐘",
    1299: "哥布靈首領",
    1312: "烏龜將軍",
    1314: "水靈龜",
    1315: "岩石龜",
    1316: "岩漿火龜",
    1319: "寒冰巨龜",
    1324: "疾風忍龜",
    1365: "冰川巨人",
    1366: "熔岩巨石",
    1367: "熾焰精靈",
    1372: "巴風特近衛",
    1373: "死靈騎士·冥淵領主",
    1376: "邪靈雪人",
    1378: "暴風雪怪",
    1379: "深淵夢魘",
    1382: "魅影惡魔女僕",
    1383: "爆炎火魔",
    1385: "火焰畢帝特飛龍",
    1389: "德古拉男爵",
    1401: "花嫁幽靈",
    1403: "和風書靈",
    1404: "傀儡黑貓",
    1405: "櫻花蛇姬",
    1406: "赤鬼武士",
    1408: "血色妖蝶",
    1412: "蒼藍忍劍士",
    1413: "妖狐狸貓",
    1416: "九尾妖狐",
    1418: "墨蛇君",
    1492: "元靈武士",
    1497: "死靈法師",
    1500: "幽冥騎兵",
    1504: "無頭騎士・杜拉漢",
    1505: "妖豔魔女・洛里",
    1507: "血腥暗殺者",
    1508: "鬼娃狂樹",
    1509: "萬聖魔靈·魯德",
    1510: "迷霧死神使",
    1511: "古埃及王",
    1512: "異界守護者",
    1513: "雪原貓鬼",
    1514: "狂暴熊貓武僧",
    1584: "闇影熊玩偶",
    1615: "廢礦鋼鐵魔像",
    1617: "焰翼小飛龍",
    1618: "熔岩火蜥蜴",
    1623: "鋼鐵巨神・RSX",
    1630: "白素貞",
    1646: "騎士領主·賽依連",
    1647: "十字刺客·艾勒梅斯",
    1648: "神工匠·哈沃得",
    1649: "神官·瑪嘉蕾塔",
    1650: "神射手·迪文",
    1651: "超魔導·凱特莉娜",
    1653: "達納托斯衛騎士",
    1658: "魔劍士・闇賽依連",
    1668: "奧丁聖像使",
    1670: "古樹世界靈",
    1681: "維納斯妖花",
    1682: "機械聖甲蟲",
    1685: "魔導蜂王・貝思波",
    1688: "深淵夢魘女王",
    1693: "劇毒魔蠍王",
    1694: "深海巨觸",
    1699: "達納托斯的痛苦",
    1701: "達納托斯的憎恨",
    1702: "達納托斯的絕望",
    1703: "達納托斯的悲哀",
    1704: "神聖天馬騎士",
    1705: "熾天翼使者",
    1706: "金耀戰天使",
    1713: "蒼穹飛龍",
    1717: "黃金聖龍衛",
    1718: "紅蓮火龍靈",
    1719: "紅蓮魔龍·迪塔勒",
    1720: "蒼藍冰霜龍",
    1751: "巴基力·蘭特克莉斯",
    1752: "星霆聖光騎士",
    1755: "奧丁黃金獅鷲",
    1960: "影魔暗黑騎士",
    2404: "深淵混沌龍王",
    2529: "深淵巨蟒女王",
    2534: "冰霜海龍王",
    2535: "珊瑚水魔靈",
    2540: "汐靈海妖姬",
    2541: "碧海巨鯨靈",
    3810: "波利之王",
    3811: "天波帝王",
    3814: "彩虹史萊姆王",
    4603: "光輝守護聖龍",
    20774: "聖泉祈福天使",
    20844: "星霆審判天使",
    20845: "曙光熾翼天使",
    9001: "亡靈魔書",
    9002: "千年老妖",
    9003: "達納托斯的怨懟",
    9004: "鴉魔男爵",
}

BIOME_PREFIXES: dict[str, list[str]] = {
    "prairie": ["微風", "晨露", "青嵐", "柔草", "晴光", "原野"],
    "forest": ["幽林", "緋櫻", "古藤", "迷霧", "翠木", "落花"],
    "desert": ["熾沙", "金陽", "流砂", "枯骨", "星蜃", "赤丘"],
    "water": ["霜潮", "珊瑚", "碧海", "星泉", "深瀾", "琥珀"],
    "volcano": ["熔心", "赤炎", "灰燼", "業火", "黑曜", "爆炎"],
    "snow": ["極光", "碎冰", "寒霜", "雪原", "凍晶", "銀嵐"],
    "cavern": ["晶簇", "深穴", "暗影", "古礦", "鬼燈", "冥淵"],
    "sanctum": ["聖殿", "星辰", "天穹", "禁忌", "神罰", "曙光"],
}

BIOME_ELEMENTS: dict[str, list[str]] = {
    "prairie": ["wind", "earth", "holy", "neutral", "water"],
    "forest": ["earth", "poison", "wind", "ghost", "holy"],
    "desert": ["fire", "earth", "poison", "shadow", "neutral"],
    "water": ["water", "wind", "holy", "ghost", "water"],
    "volcano": ["fire", "shadow", "earth", "demon" if False else "fire", "undead"],
    "snow": ["water", "wind", "ghost", "holy", "undead"],
    "cavern": ["shadow", "poison", "undead", "earth", "ghost"],
    "sanctum": ["holy", "wind", "ghost", "shadow", "fire"],
}

BIOME_RACES: dict[str, list[str]] = {
    "prairie": ["plant", "insect", "brute", "angel"],
    "forest": ["plant", "demon", "brute", "demihuman"],
    "desert": ["insect", "brute", "undead", "demon"],
    "water": ["fish", "formless", "angel", "dragon"],
    "volcano": ["demon", "dragon", "formless", "brute"],
    "snow": ["brute", "formless", "undead", "dragon"],
    "cavern": ["undead", "demon", "insect", "formless"],
    "sanctum": ["angel", "demihuman", "dragon", "demon"],
}

MAT_SUFFIXES: list[str] = [
    "晶核", "鱗粉", "甲殼", "羽毛", "爪牙", "魔皮", "秘角", "星砂",
    "靈露", "絲腺", "核心", "尾針", "骨片", "符紋", "寶珠", "魔晶",
    "堅角", "護符", "精髓", "碎片", "觸鬚", "寶玉", "古印", "翅翼",
]

UNKNOWN_ARCHETYPES: list[str] = [
    "魔精靈", "古獸靈", "翼魔像", "戰魂", "結晶怪", "深淵獸", "星芒精", "護衛靈",
]


def list_drive_gifs(drive_folder_id: str) -> list[dict[str, str]]:
    proc = subprocess.run(
        ["gdrive", "readonly", "ls", drive_folder_id, "--json"],
        capture_output=True,
        text=True,
        check=True,
    )
    items = json.loads(proc.stdout)
    return [x for x in items if x.get("name", "").lower().endswith(".gif")]


def resolve_mob_id(filename: str) -> int:
    if filename in NON_NUMERIC_FILENAME_MAP:
        return NON_NUMERIC_FILENAME_MAP[filename][0]
    stem = Path(filename).stem
    if stem.isdigit():
        return int(stem)
    raise ValueError(f"Unmapped GIF filename: {filename}")


def ensure_all_gifs_cached(
    input_dir: Path,
    drive_folder_id: str,
) -> list[tuple[int, Path]]:
    input_dir.mkdir(parents=True, exist_ok=True)
    # Detect existing cached files
    existing_numeric = {int(p.stem): p for p in input_dir.glob("*.gif") if p.stem.isdigit()}
    for syn_id, orig_name in SYNTHETIC_TO_SOURCE_FILENAME.items():
        if (input_dir / f"{syn_id}.gif").exists():
            existing_numeric[syn_id] = input_dir / f"{syn_id}.gif"
        elif (input_dir / orig_name).exists():
            existing_numeric[syn_id] = input_dir / orig_name

    if len(existing_numeric) >= 259:
        return sorted(existing_numeric.items(), key=lambda kv: kv[0])

    print(f"[import_ro_mobs] Listing Google Drive folder {drive_folder_id}...")
    drive_items = list_drive_gifs(drive_folder_id)
    missing: list[tuple[int, str, Path]] = []
    resolved: dict[int, Path] = {}

    for item in drive_items:
        fname = item["name"]
        fid = item["id"]
        mid = resolve_mob_id(fname)
        local_path = input_dir / f"{mid}.gif"
        resolved[mid] = local_path
        if not local_path.exists():
            alt_orig = input_dir / fname
            if alt_orig.exists():
                resolved[mid] = alt_orig
            else:
                missing.append((mid, fid, local_path))

    if missing:
        print(f"[import_ro_mobs] Downloading {len(missing)} GIF(s) into {input_dir}...")

        def fetch_one(job: tuple[int, str, Path]) -> None:
            _, fid, out_path = job
            subprocess.run(
                ["gdrive", "readonly", "download", fid, "--out", str(out_path)],
                capture_output=True,
                text=True,
                check=True,
            )

        with ThreadPoolExecutor(max_workers=12) as pool:
            list(pool.map(fetch_one, missing))

    return sorted(resolved.items(), key=lambda kv: kv[0])


def clean_frame_alpha(im: Image.Image) -> tuple[Image.Image, Image.Image]:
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
    return Image.frombytes("RGBA", rgba.size, bytes(raw)), Image.frombytes("L", rgba.size, bytes(mask_bytes))


def bleed_opaque_rgb_pillow(cell: Image.Image, iterations: int = 3) -> Image.Image:
    w, h = cell.size
    orig_a = cell.getchannel("A")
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
    fps = round(max(6.0, min(14.0, 1000.0 / avg_ms)), 2)
    return frames, fps


def convert_mob_gif(
    mob_id: int,
    gif_path: Path,
    output_dir: Path,
    zones: list[str],
) -> dict[str, Any]:
    frames_with_masks, fps = extract_gif_frames(gif_path)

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
        raise ValueError(f"GIF {gif_path} has zero opaque pixels")

    crop_w = x1_max - x0_min
    crop_h = y1_max - y0_min
    scale = 1.0
    if crop_h > MAX_CELL_HEIGHT:
        scale = MAX_CELL_HEIGHT / float(crop_h)

    crop_w_s = max(12, int(math.floor(crop_w * scale)))
    crop_h_s = max(12, int(math.floor(crop_h * scale)))
    frame_w = crop_w_s + CELL_PAD_X * 2
    frame_h = crop_h_s + CELL_PAD_TOP + CELL_PAD_BOTTOM

    frames = [rgba for rgba, _ in frames_with_masks]
    if len(frames) * frame_w > MAX_WEBGL_SHEET_WIDTH and len(frames) > 10:
        max_keep = max(8, MAX_WEBGL_SHEET_WIDTH // frame_w)
        indices = [
            min(len(frames) - 1, round(i * (len(frames) - 1) / (max_keep - 1)))
            for i in range(max_keep)
        ]
        old_count = len(frames)
        frames = [frames[i] for i in indices]
        fps = round(max(6.0, fps * (len(frames) / old_count)), 2)

    if len(frames) * frame_w > MAX_WEBGL_SHEET_WIDTH:
        fit_scale = MAX_WEBGL_SHEET_WIDTH / float(len(frames) * frame_w)
        scale *= fit_scale
        crop_w_s = max(12, int(math.floor(crop_w * scale)))
        crop_h_s = max(12, int(math.floor(crop_h * scale)))
        frame_w = crop_w_s + CELL_PAD_X * 2
        frame_h = crop_h_s + CELL_PAD_TOP + CELL_PAD_BOTTOM

    sheet_w = frame_w * len(frames)
    sheet_h = frame_h
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))

    for idx, frame_rgba in enumerate(frames):
        cropped = frame_rgba.crop((x0_min, y0_min, x1_max, y1_max))
        if scale < 0.999:
            cropped = cropped.resize((crop_w_s, crop_h_s), Image.Resampling.LANCZOS)

        cell = Image.new("RGBA", (frame_w, frame_h), (0, 0, 0, 0))
        dst_x = (frame_w - crop_w_s) // 2
        dst_y = frame_h - CELL_PAD_BOTTOM - crop_h_s
        cell.paste(cropped, (dst_x, dst_y))
        cell = bleed_opaque_rgb_pillow(cell, iterations=3)
        sheet.paste(cell, (idx * frame_w, 0))

    out_webp = output_dir / f"{mob_id}_sheet.webp"
    sheet.save(out_webp, format="WEBP", quality=WEBP_QUALITY, method=4)

    return {
        "mobId": mob_id,
        "frames": len(frames),
        "frameWidth": frame_w,
        "frameHeight": frame_h,
        "sheetWidth": sheet_w,
        "sheetHeight": sheet_h,
        "fps": fps,
        "sheetUrl": f"./assets/mobs/{mob_id}_sheet.webp",
        "zones": zones,
    }


def assign_mobs_to_42_zones(mob_meta_by_id: dict[int, dict[str, Any]]) -> tuple[dict[str, list[int]], dict[int, str]]:
    all_ids = set(mob_meta_by_id.keys())
    assigned: set[int] = set()
    zone_rosters: dict[str, list[int]] = {}
    mob_to_zone: dict[int, str] = {}

    # 1. Assign pinned iconic mobs first
    for spec in WORLD_ZONE_SPECS:
        zid = spec["id"]
        pinned = [mid for mid in PINNED_ZONE_MOBS.get(zid, []) if mid in all_ids and mid not in assigned]
        zone_rosters[zid] = pinned
        for mid in pinned:
            assigned.add(mid)
            mob_to_zone[mid] = zid

    # 2. Sort remaining IDs roughly by ascending numeric tier + visual pixel area so big flashy sprites serve as bosses
    remaining = sorted(
        all_ids - assigned,
        key=lambda mid: (
            0 if mid < 2000 else (1 if mid < 5000 else (3 if mid >= 20000 else 2)),
            mob_meta_by_id[mid]["frameWidth"] * mob_meta_by_id[mid]["frameHeight"],
            mid,
        ),
    )

    # First reserve larger unassigned sprites for zones missing a boss
    large_candidates = sorted(
        remaining,
        key=lambda mid: (
            mob_meta_by_id[mid]["frameHeight"] * mob_meta_by_id[mid]["frameWidth"],
            mid,
        ),
        reverse=True,
    )

    boss_by_zone: dict[str, int] = {}
    for spec in reversed(WORLD_ZONE_SPECS):
        zid = spec["id"]
        cur = zone_rosters[zid]
        if zid in PINNED_ZONE_MOBS and cur:
            # Pinned boss is already placed at end
            boss_by_zone[zid] = cur[-1]
        else:
            pick = next((mid for mid in large_candidates if mid not in assigned), None)
            if pick is not None:
                assigned.add(pick)
                boss_by_zone[zid] = pick
                mob_to_zone[pick] = zid

    # Remaining non-boss pool in level-progressive order
    field_pool = [mid for mid in remaining if mid not in assigned]
    idx = 0
    for spec in WORLD_ZONE_SPECS:
        zid = spec["id"]
        target_cnt = spec["count"]
        boss_id = boss_by_zone.get(zid)
        current = zone_rosters[zid]
        need_field = target_cnt - (1 if boss_id is not None and boss_id not in current else 0) - len(current)
        while need_field > 0 and idx < len(field_pool):
            mid = field_pool[idx]
            idx += 1
            if mid in assigned:
                continue
            assigned.add(mid)
            current.append(mid)
            mob_to_zone[mid] = zid
            need_field -= 1
        if boss_id is not None and boss_id not in current:
            current.append(boss_id)

    assert len(assigned) == len(all_ids), f"Assigned {len(assigned)} != {len(all_ids)}"
    return zone_rosters, mob_to_zone


def stable_hash_int(seed_val: int) -> int:
    digest = hashlib.sha256(str(seed_val).encode("utf-8")).digest()
    return int.from_bytes(digest[:4], "big")


def build_mob_name(mob_id: int, biome: str, is_boss: bool, seq_idx: int) -> str:
    if mob_id in KNOWN_MOB_NAMES:
        return KNOWN_MOB_NAMES[mob_id]
    prefixes = BIOME_PREFIXES[biome]
    prefix = prefixes[(mob_id + seq_idx) % len(prefixes)]
    arch = UNKNOWN_ARCHETYPES[stable_hash_int(mob_id) % len(UNKNOWN_ARCHETYPES)]
    if is_boss:
        return f"{prefix}{arch}・統領"
    return f"{prefix}{arch}"


def generate_ro_world_mobs_ts(
    out_ts_path: Path,
    mob_meta_by_id: dict[int, dict[str, Any]],
    zone_rosters: dict[str, list[int]],
) -> None:
    lines: list[str] = [
        "// AUTO-GENERATED BY scripts/import_ro_mobs.py — DO NOT EDIT BY HAND",
        "import type { RoElementLevel, RoElementType, RoMobDrop, RoRace, RoSize } from './mob_db';",
        "",
        "export interface GeneratedRoMobSeed {",
        "  id: number;",
        "  name: string;",
        "  level: number;",
        "  hp: number;",
        "  atk: number;",
        "  def: number;",
        "  mdef: number;",
        "  element: { type: RoElementType; level: RoElementLevel };",
        "  race: RoRace;",
        "  size: RoSize;",
        "  baseExp: number;",
        "  jobExp: number;",
        "  isBoss: boolean;",
        "  drops: RoMobDrop[];",
        "  zone: string;",
        "  naturalFacing: 1 | -1;",
        "  moveSpeed: number;",
        "}",
        "",
        "export const GENERATED_ZONE_RO_MOBS: Record<string, number[]> = {",
    ]

    for spec in WORLD_ZONE_SPECS:
        zid = spec["id"]
        lines.append(f"  {json.dumps(zid)}: {json.dumps(zone_rosters[zid])},")
    lines.append("};")
    lines.append("")
    lines.append("export const GENERATED_RO_MOBS: Record<number, GeneratedRoMobSeed> = {")

    used_materials: set[str] = set()
    used_cards: set[str] = set()

    for spec in WORLD_ZONE_SPECS:
        zid = spec["id"]
        biome = spec["biome"]
        min_lv = spec["minLv"]
        max_lv = spec["maxLv"]
        roster = zone_rosters[zid]
        total = len(roster)

        for idx, mid in enumerate(roster):
            is_boss = idx == total - 1
            meta = mob_meta_by_id[mid]
            fh = meta["frameHeight"]
            fw = meta["frameWidth"]
            h = stable_hash_int(mid * 31 + idx)

            name = build_mob_name(mid, biome, is_boss, idx)

            t = idx / max(1, total - 1)
            level = int(round(min_lv + (max_lv - min_lv) * t))
            if is_boss:
                level = max_lv

            # Smooth playable RO progression across Lv.1..180
            hp = int(round((140 + level * 52 + (level ** 1.45) * 4.2) * (5.2 if is_boss else 1.0)))
            atk = int(round(10 + level * 1.45 + (14 if is_boss else 0)))
            def_val = int(round(8 + level * 0.65 + (18 if is_boss else 0)))
            mdef_val = int(round(6 + level * 0.58 + (16 if is_boss else 0)))
            base_exp = int(round((28 + level * 14) * (5.5 if is_boss else 1.0)))
            job_exp = int(round(base_exp * 0.72))

            elems = BIOME_ELEMENTS[biome]
            races = BIOME_RACES[biome]
            elem_type = elems[h % len(elems)]
            elem_lv = 4 if is_boss else (1 + ((h // 7) % 3))
            race = races[(h // 13) % len(races)]

            if is_boss or fh >= 135 or fw >= 145:
                size = "large"
            elif fh <= 78 and fw <= 78:
                size = "small"
            else:
                size = "medium"

            # Guaranteed 100% unique exclusive material per monster
            suffix = MAT_SUFFIXES[(idx + h) % len(MAT_SUFFIXES)]
            mat_name = f"{name}的{suffix}"
            bump = 0
            while mat_name in used_materials:
                bump += 1
                suffix2 = MAT_SUFFIXES[(idx + h + bump) % len(MAT_SUFFIXES)]
                mat_name = f"{name}的{suffix2}"
                if bump > len(MAT_SUFFIXES):
                    mat_name = f"{name}・異化{suffix2}#{mid}"
            used_materials.add(mat_name)

            card_name = f"{name}卡片"
            if card_name in used_cards:
                card_name = f"{name}({mid})卡片"
            used_cards.add(card_name)

            sell_gold = max(18, int(round(18 + level * 3.8 + (95 if is_boss else 0))))
            mat_rate = 0.65 if is_boss else 0.48

            # Regional secondary consumable / gem ore
            if is_boss:
                sec_name, sec_kind, sec_rate = "星核原石", "core", 0.52
            elif idx % 3 == 0:
                sec_name, sec_kind, sec_rate = "赤紅藥水", "potion_hp", 0.24
            elif idx % 3 == 1:
                sec_name, sec_kind, sec_rate = "湛藍藥水", "potion_sp", 0.22
            else:
                sec_name, sec_kind, sec_rate = "覺醒藥水", "potion_awake", 0.16

            card_rate = 0.28 if is_boss else 0.045
            move_speed = round(2.35 + ((h % 9) * 0.12), 2)

            drops = [
                {"name": mat_name, "rate": mat_rate, "kind": "material", "sellValue": sell_gold},
                {"name": sec_name, "rate": sec_rate, "kind": sec_kind},
                {"name": card_name, "rate": card_rate, "isCard": True, "kind": "card"},
            ]

            rec = {
                "id": mid,
                "name": name,
                "level": level,
                "hp": hp,
                "atk": atk,
                "def": def_val,
                "mdef": mdef_val,
                "element": {"type": elem_type, "level": elem_lv},
                "race": race,
                "size": size,
                "baseExp": base_exp,
                "jobExp": job_exp,
                "isBoss": is_boss,
                "drops": drops,
                "zone": zid,
                "naturalFacing": -1,
                "moveSpeed": move_speed,
            }
            lines.append(f"  {mid}: {json.dumps(rec, ensure_ascii=False)},")

    assert len(used_materials) == len(mob_meta_by_id), "Material uniqueness check failed"
    assert len(used_cards) == len(mob_meta_by_id), "Card uniqueness check failed"

    lines.append("};")
    lines.append("")
    out_ts_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"[import_ro_mobs] Generated {out_ts_path} ({len(mob_meta_by_id)} mobs, {len(used_materials)} unique materials, {len(used_cards)} unique cards)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert all 259 RO animated GIFs into WebP sprite sheets + TS catalog.")
    parser.add_argument("--input-dir", type=Path, default=Path("assets_raw/m3_怪物"))
    parser.add_argument("--output-dir", type=Path, default=Path("public/assets/mobs"))
    parser.add_argument("--drive-folder-id", type=str, default=DEFAULT_GDRIVE_FOLDER_ID)
    parser.add_argument("--out-ts", type=Path, default=Path("src/data/ro_world_mobs_generated.ts"))
    args = parser.parse_args()

    mob_files = ensure_all_gifs_cached(args.input_dir, args.drive_folder_id)
    print(f"[import_ro_mobs] Found {len(mob_files)} RO monster GIF(s) in {args.input_dir}")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    # Remove any legacy PNG sheets
    removed_png = 0
    for old_png in args.output_dir.glob("*_sheet.png"):
        old_png.unlink()
        removed_png += 1
    if removed_png:
        print(f"[import_ro_mobs] Removed {removed_png} legacy PNG sheet(s)")

    mob_meta_by_id: dict[int, dict[str, Any]] = {}

    def process_one(job: tuple[int, Path]) -> dict[str, Any]:
        mid, gif_path = job
        return convert_mob_gif(mid, gif_path, args.output_dir, [])

    print(f"[import_ro_mobs] Converting {len(mob_files)} GIFs to WebP (quality={WEBP_QUALITY})...")
    with ThreadPoolExecutor(max_workers=8) as pool:
        for meta in pool.map(process_one, mob_files):
            mob_meta_by_id[meta["mobId"]] = meta

    zone_rosters, mob_to_zone = assign_mobs_to_42_zones(mob_meta_by_id)
    for mid, zid in mob_to_zone.items():
        mob_meta_by_id[mid]["zones"] = [zid]

    entries = [mob_meta_by_id[mid] for mid in sorted(mob_meta_by_id.keys())]
    manifest = {
        "version": 2,
        "format": "webp",
        "quality": WEBP_QUALITY,
        "pivot": "bottom-center",
        "totalMobs": len(entries),
        "zoneRosters": zone_rosters,
        "mobs": {str(e["mobId"]): e for e in entries},
    }
    manifest_path = args.output_dir / "mobs_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    total_bytes = sum(p.stat().st_size for p in args.output_dir.glob("*_sheet.webp"))
    print(f"[import_ro_mobs] Wrote {len(entries)} WebP sheets ({total_bytes / 1024 / 1024:.2f} MB) + {manifest_path}")

    generate_ro_world_mobs_ts(args.out_ts, mob_meta_by_id, zone_rosters)


if __name__ == "__main__":
    main()
