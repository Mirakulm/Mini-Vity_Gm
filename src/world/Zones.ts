import type { MonsterKind, PropKey, ZoneId } from '../types/game';

export interface PortalDef {
  x: number;
  y: number;
  targetZone: ZoneId;
  spawnX: number;
  spawnY: number;
  label: string;
  tint: number;
}

export interface SpawnPointDef {
  kind: MonsterKind;
  x: number;
  y: number;
  respawnSec: number;
  eliteChance?: number;
}

export interface PropDef {
  kind: PropKey;
  x: number;
  y: number;
  scaleMul?: number;
  flipX?: boolean;
}

export interface CobbleRectDef {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

export interface ChestDef {
  x: number;
  y: number;
  coins: number;
  gems: number;
  respawnSec?: number;
}

export interface ShrineDef {
  x: number;
  y: number;
  kind: 'speed' | 'cdr';
}

export interface NpcDef {
  kind: 'questBoard' | 'blessingStatue';
  x: number;
  y: number;
  label: string;
}

export interface RectArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  tag: string;
  tagKind: 'safe' | 'combat' | 'boss';
  halfW: number;
  halfH: number;
  bgColor: number;
  borderColor: number;
  ambientPetalTint: number | null;
  isTower?: boolean;
  cobbleRects?: CobbleRectDef[];
  dirtPaths?: Array<Array<[number, number]>>;
  waterRects?: RectArea[];
  bridgeRects?: RectArea[];
  healZone?: { x: number; y: number; radius: number };
  defaultEntry: { x: number; y: number };
  portals: PortalDef[];
  props: PropDef[];
  spawns: SpawnPointDef[];
  chests: ChestDef[];
  shrines: ShrineDef[];
  npcs?: NpcDef[];
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  haven: {
    id: 'haven',
    name: '暖陽城',
    tag: '主城據點',
    tagKind: 'safe',
    halfW: 1280,
    halfH: 850,
    bgColor: 0xddf3cf,
    borderColor: 0xb7da9f,
    ambientPetalTint: 0xfbcfe8,
    cobbleRects: [
      { x: -460, y: -220, w: 920, h: 460, r: 72 },
      { x: -780, y: -330, w: 1560, h: 140, r: 42 },
      { x: -960, y: -90, w: 540, h: 260, r: 48 },
      { x: 420, y: -75, w: 720, h: 150, r: 40 },
      { x: 520, y: -640, w: 140, h: 440, r: 36 },
    ],
    healZone: { x: 0, y: -10, radius: 165 },
    defaultEntry: { x: 0, y: 140 },
    portals: [
      {
        x: 1090,
        y: 0,
        targetZone: 'meadow',
        spawnX: -1050,
        spawnY: 0,
        label: '前往 南風大草原 →',
        tint: 0x38bdf8,
      },
      {
        x: 590,
        y: -670,
        targetZone: 'tower',
        spawnX: 0,
        spawnY: 560,
        label: '挑戰 無盡星塔 ↑',
        tint: 0xfacc15,
      },
    ],
    npcs: [
      { kind: 'questBoard', x: -290, y: -115, label: '懸賞任務板' },
      { kind: 'blessingStatue', x: 290, y: -115, label: '神殿祈福雕像' },
    ],
    chests: [
      { x: -1080, y: 660, coins: 40, gems: 3 },
      { x: 1080, y: -650, coins: 40, gems: 3 },
    ],
    shrines: [],
    props: [
      // Grand North Residential Avenue (5 Blue-Roofed Town Houses)
      { kind: 'town_house', x: -760, y: -420, scaleMul: 0.96 },
      { kind: 'town_house', x: -380, y: -440, scaleMul: 1.0 },
      { kind: 'town_house', x: 0, y: -455, scaleMul: 1.06 },
      { kind: 'town_house', x: 380, y: -440, scaleMul: 1.0 },
      { kind: 'town_house', x: 850, y: -420, scaleMul: 0.96 },

      // Center Square Healing Fountain & Street Lamps
      { kind: 'fountain', x: 0, y: -25, scaleMul: 1.08 },
      { kind: 'street_lamp', x: -360, y: -195 },
      { kind: 'street_lamp', x: 360, y: -195 },
      { kind: 'street_lamp', x: -360, y: 205 },
      { kind: 'street_lamp', x: 360, y: 205 },
      { kind: 'street_lamp', x: 860, y: -100 },
      { kind: 'street_lamp', x: 860, y: 100 },
      { kind: 'street_lamp', x: 495, y: -520 },
      { kind: 'street_lamp', x: 685, y: -520 },

      // West Well Quarter & Cozy Market
      { kind: 'water_well', x: -720, y: 20 },
      { kind: 'wood_barrel', x: -845, y: 75 },
      { kind: 'wood_barrel', x: -805, y: 105, scaleMul: 0.9 },
      { kind: 'wood_barrel', x: -580, y: 95 },
      { kind: 'flower_bush', x: -640, y: 140 },
      { kind: 'flower_bush', x: -200, y: -320 },
      { kind: 'flower_bush', x: 200, y: -320 },
      { kind: 'flower_bush', x: -560, y: -320 },

      // Lush City Groves
      { kind: 'tree_sakura', x: -1080, y: -560, scaleMul: 1.1 },
      { kind: 'tree_green', x: -1090, y: 240, scaleMul: 1.05 },
      { kind: 'tree_sakura', x: -1020, y: 580, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: 1060, y: -540, scaleMul: 1.08 },
      { kind: 'tree_green', x: 1060, y: 580, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: -175, y: 630, scaleMul: 1.02 },
      { kind: 'tree_green', x: 175, y: 630, scaleMul: 1.02 },
      { kind: 'mossy_rock', x: -1040, y: -160 },
      { kind: 'mossy_rock', x: 1040, y: 290 },

      // South-West Park Fences
      { kind: 'wood_fence', x: -820, y: 480 },
      { kind: 'wood_fence', x: -660, y: 480 },
      { kind: 'wood_fence', x: -500, y: 480 },
      { kind: 'flower_bush', x: -660, y: 540 },

      // South-East Fenced Training Yard (Dummies)
      { kind: 'wood_fence', x: 340, y: 310 },
      { kind: 'wood_fence', x: 640, y: 310 },
      { kind: 'wood_fence', x: 340, y: 610 },
      { kind: 'wood_fence', x: 490, y: 610 },
      { kind: 'wood_fence', x: 640, y: 610 },
      { kind: 'wood_barrel', x: 750, y: 450 },
      { kind: 'signpost', x: 940, y: -95 },
      { kind: 'signpost', x: 480, y: -620 },
    ],
    spawns: [
      { kind: 'dummy', x: 430, y: 410, respawnSec: 1 },
      { kind: 'dummy', x: 560, y: 465, respawnSec: 1 },
      { kind: 'dummy', x: 445, y: 535, respawnSec: 1 },
    ],
  },

  meadow: {
    id: 'meadow',
    name: '南風大草原',
    tag: '區域 1',
    tagKind: 'combat',
    halfW: 1340,
    halfH: 880,
    bgColor: 0xd5f2c6,
    borderColor: 0xaed998,
    ambientPetalTint: 0xa7f3d0,
    cobbleRects: [
      { x: -1160, y: -70, w: 320, h: 140, r: 42 },
      { x: -170, y: -140, w: 340, h: 280, r: 72 },
    ],
    dirtPaths: [
      [
        [-900, 0],
        [-420, -45],
        [0, 15],
        [520, -240],
        [1130, -440],
      ],
      [
        [0, 15],
        [540, 260],
        [1130, 440],
      ],
      [
        [-80, 0],
        [-280, -480],
        [-880, -640],
      ],
    ],
    defaultEntry: { x: -1020, y: 0 },
    portals: [
      {
        x: -1160,
        y: 0,
        targetZone: 'haven',
        spawnX: 880,
        spawnY: 0,
        label: '← 返回 暖陽城',
        tint: 0x34d399,
      },
      {
        x: 1150,
        y: -440,
        targetZone: 'lake',
        spawnX: -1100,
        spawnY: 260,
        label: '前往 翡翠湖畔 ↗',
        tint: 0x38bdf8,
      },
      {
        x: 1150,
        y: 440,
        targetZone: 'woods',
        spawnX: -1100,
        spawnY: 0,
        label: '前往 櫻花幽林 ↘',
        tint: 0xf472b6,
      },
    ],
    chests: [
      { x: -960, y: -670, coins: 60, gems: 4, respawnSec: 45 },
      { x: 180, y: 690, coins: 65, gems: 4, respawnSec: 45 },
      { x: 1080, y: 0, coins: 75, gems: 5, respawnSec: 45 },
    ],
    shrines: [{ x: 0, y: -480, kind: 'speed' }],
    props: [
      { kind: 'tree_green', x: -1140, y: -640, scaleMul: 1.12 },
      { kind: 'tree_sakura', x: -640, y: -710, scaleMul: 1.02 },
      { kind: 'tree_green', x: -180, y: -730, scaleMul: 1.06 },
      { kind: 'tree_green', x: 460, y: -710, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: 1060, y: -690, scaleMul: 1.08 },
      { kind: 'tree_green', x: -1120, y: 640, scaleMul: 1.1 },
      { kind: 'tree_sakura', x: -540, y: 710, scaleMul: 1.04 },
      { kind: 'tree_green', x: 640, y: 710, scaleMul: 1.06 },
      { kind: 'tree_sakura', x: 1120, y: 680, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: -720, y: -360, scaleMul: 1.05 },
      { kind: 'mossy_rock', x: 420, y: -20, scaleMul: 1.05 },
      { kind: 'mossy_rock', x: 760, y: 120, scaleMul: 0.96 },
      { kind: 'wood_fence', x: -780, y: 310 },
      { kind: 'wood_fence', x: -620, y: 310 },
      { kind: 'wood_barrel', x: -840, y: 240 },
      { kind: 'wood_barrel', x: 930, y: -60 },
      { kind: 'flower_bush', x: -520, y: -180 },
      { kind: 'flower_bush', x: -240, y: 260 },
      { kind: 'flower_bush', x: 260, y: -330 },
      { kind: 'flower_bush', x: 650, y: -380 },
      { kind: 'flower_bush', x: 640, y: 420 },
      { kind: 'signpost', x: -990, y: -110 },
      { kind: 'signpost', x: 990, y: -350 },
      { kind: 'signpost', x: 990, y: 340 },
    ],
    spawns: [
      { kind: 'strawberry_slime', x: -660, y: -130, respawnSec: 2.2 },
      { kind: 'strawberry_slime', x: -580, y: -50, respawnSec: 2.2 },
      { kind: 'strawberry_slime', x: -690, y: 70, respawnSec: 2.2 },
      { kind: 'shell_chick', x: -540, y: 110, respawnSec: 2.3 },
      { kind: 'shell_chick', x: -620, y: -210, respawnSec: 2.3 },

      { kind: 'strawberry_slime', x: -340, y: -420, respawnSec: 2.3 },
      { kind: 'shell_chick', x: -460, y: -510, respawnSec: 2.4 },
      { kind: 'polka_ladybug', x: -680, y: -560, respawnSec: 2.5, eliteChance: 0.35 },
      { kind: 'strawberry_slime', x: -240, y: -590, respawnSec: 2.3 },

      { kind: 'strawberry_slime', x: -80, y: -190, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 80, y: -140, respawnSec: 2.3 },
      { kind: 'polka_ladybug', x: 140, y: 40, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: -90, y: 180, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 60, y: 240, respawnSec: 2.3 },

      { kind: 'strawberry_slime', x: -160, y: 520, respawnSec: 2.3 },
      { kind: 'polka_ladybug', x: 40, y: 560, respawnSec: 2.5, eliteChance: 0.4 },
      { kind: 'shell_chick', x: 240, y: 490, respawnSec: 2.4 },

      { kind: 'strawberry_slime', x: 520, y: -440, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 680, y: -520, respawnSec: 2.3 },
      { kind: 'polka_ladybug', x: 780, y: -380, respawnSec: 2.5, eliteChance: 0.35 },
      { kind: 'strawberry_slime', x: 880, y: -290, respawnSec: 2.2 },

      { kind: 'strawberry_slime', x: 540, y: 290, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 680, y: 220, respawnSec: 2.3 },
      { kind: 'polka_ladybug', x: 780, y: 360, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: 880, y: 270, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 960, y: 120, respawnSec: 2.3 },
      { kind: 'polka_ladybug', x: 940, y: -90, respawnSec: 2.5, eliteChance: 0.35 },
      { kind: 'strawberry_slime', x: 380, y: -260, respawnSec: 2.2 },
    ],
  },

  woods: {
    id: 'woods',
    name: '櫻花幽林',
    tag: '區域 2',
    tagKind: 'combat',
    halfW: 1360,
    halfH: 900,
    bgColor: 0xd9edd2,
    borderColor: 0xbad9b0,
    ambientPetalTint: 0xf9a8d4,
    dirtPaths: [
      [
        [-1150, 0],
        [-520, 80],
        [0, 0],
        [540, -60],
        [1150, 0],
      ],
      [
        [0, 0],
        [-80, -390],
        [0, -720],
      ],
    ],
    defaultEntry: { x: -1020, y: 0 },
    portals: [
      {
        x: -1160,
        y: 0,
        targetZone: 'meadow',
        spawnX: 980,
        spawnY: 360,
        label: '← 返回 南風大草原',
        tint: 0x38bdf8,
      },
      {
        x: 0,
        y: -730,
        targetZone: 'lake',
        spawnX: 0,
        spawnY: 660,
        label: '↑ 前往 翡翠湖畔',
        tint: 0x34d399,
      },
      {
        x: 1160,
        y: 0,
        targetZone: 'canyon',
        spawnX: -1080,
        spawnY: 0,
        label: '前往 烈焰峽谷 →',
        tint: 0xfb923c,
      },
    ],
    chests: [
      { x: -960, y: -660, coins: 85, gems: 6, respawnSec: 45 },
      { x: 920, y: -650, coins: 90, gems: 6, respawnSec: 45 },
      { x: -160, y: 690, coins: 95, gems: 7, respawnSec: 45 },
    ],
    shrines: [{ x: 340, y: 480, kind: 'cdr' }],
    props: [
      { kind: 'tree_sakura', x: -1150, y: -640, scaleMul: 1.15 },
      { kind: 'tree_sakura', x: -720, y: -710, scaleMul: 1.06 },
      { kind: 'tree_green', x: -340, y: -730, scaleMul: 1.02 },
      { kind: 'tree_sakura', x: 380, y: -720, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: 1120, y: -660, scaleMul: 1.12 },
      { kind: 'tree_sakura', x: -1130, y: 630, scaleMul: 1.1 },
      { kind: 'tree_sakura', x: -580, y: 700, scaleMul: 1.06 },
      { kind: 'tree_green', x: 560, y: 710, scaleMul: 1.05 },
      { kind: 'tree_sakura', x: 1120, y: 650, scaleMul: 1.1 },
      { kind: 'tree_sakura', x: -460, y: -250, scaleMul: 1.02 },
      { kind: 'tree_sakura', x: 460, y: -240, scaleMul: 1.04 },
      { kind: 'tree_sakura', x: -440, y: 310, scaleMul: 1.0 },
      { kind: 'mossy_rock', x: -740, y: -320, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: 740, y: -320, scaleMul: 1.05 },
      { kind: 'mossy_rock', x: 760, y: 330, scaleMul: 1.08 },
      { kind: 'street_lamp', x: -240, y: -130 },
      { kind: 'street_lamp', x: 240, y: -130 },
      { kind: 'street_lamp', x: -160, y: -530 },
      { kind: 'street_lamp', x: 160, y: -530 },
      { kind: 'flower_bush', x: -640, y: 180 },
      { kind: 'flower_bush', x: 220, y: 200 },
      { kind: 'flower_bush', x: 780, y: -150 },
      { kind: 'wood_barrel', x: -940, y: 170 },
      { kind: 'wood_barrel', x: 960, y: 160 },
      { kind: 'signpost', x: -1010, y: -105 },
      { kind: 'signpost', x: 1010, y: -105 },
    ],
    spawns: [
      { kind: 'leaf_spirit', x: -720, y: -120, respawnSec: 2.5 },
      { kind: 'lilac_bat', x: -640, y: 40, respawnSec: 2.6 },
      { kind: 'leaf_spirit', x: -560, y: -180, respawnSec: 2.5 },
      { kind: 'polka_ladybug', x: -740, y: 180, respawnSec: 2.7 },

      { kind: 'leaf_spirit', x: -320, y: -420, respawnSec: 2.5, eliteChance: 0.45 },
      { kind: 'lilac_bat', x: -220, y: -520, respawnSec: 2.6 },
      { kind: 'leaf_spirit', x: 240, y: -460, respawnSec: 2.5 },
      { kind: 'lilac_bat', x: 560, y: -510, respawnSec: 2.6, eliteChance: 0.45 },

      { kind: 'leaf_spirit', x: -120, y: -120, respawnSec: 2.5 },
      { kind: 'lilac_bat', x: 40, y: -60, respawnSec: 2.6, eliteChance: 0.4 },
      { kind: 'polka_ladybug', x: 120, y: 90, respawnSec: 2.7 },
      { kind: 'leaf_spirit', x: -140, y: 190, respawnSec: 2.5 },

      { kind: 'lilac_bat', x: -540, y: 480, respawnSec: 2.6 },
      { kind: 'leaf_spirit', x: -320, y: 540, respawnSec: 2.5, eliteChance: 0.45 },
      { kind: 'polka_ladybug', x: -80, y: 510, respawnSec: 2.7 },

      { kind: 'leaf_spirit', x: 460, y: -140, respawnSec: 2.5 },
      { kind: 'lilac_bat', x: 580, y: 30, respawnSec: 2.6 },
      { kind: 'leaf_spirit', x: 740, y: -80, respawnSec: 2.5, eliteChance: 0.45 },
      { kind: 'lilac_bat', x: 840, y: 120, respawnSec: 2.6 },
      { kind: 'polka_ladybug', x: 640, y: 210, respawnSec: 2.7 },

      { kind: 'leaf_spirit', x: 820, y: 460, respawnSec: 2.5 },
      { kind: 'lilac_bat', x: 960, y: 340, respawnSec: 2.6 },
      { kind: 'leaf_spirit', x: 860, y: -420, respawnSec: 2.5 },
      { kind: 'lilac_bat', x: -880, y: -450, respawnSec: 2.6 },
      { kind: 'polka_ladybug', x: -940, y: 420, respawnSec: 2.7 },
      { kind: 'leaf_spirit', x: 340, y: 290, respawnSec: 2.5 },
    ],
  },

  lake: {
    id: 'lake',
    name: '翡翠湖畔',
    tag: '區域 3',
    tagKind: 'combat',
    halfW: 1380,
    halfH: 900,
    bgColor: 0xd2f4e2,
    borderColor: 0x8ee2c1,
    ambientPetalTint: 0xbae6fd,
    waterRects: [
      { x: -360, y: -760, w: 220, h: 1520 },
      { x: 160, y: -760, w: 220, h: 1520 },
    ],
    bridgeRects: [
      { x: -415, y: -290, w: 330, h: 135 },
      { x: -415, y: 210, w: 330, h: 135 },
      { x: 105, y: -70, w: 330, h: 135 },
      { x: 105, y: 320, w: 330, h: 135 },
    ],
    defaultEntry: { x: -1020, y: 240 },
    portals: [
      {
        x: -1160,
        y: 340,
        targetZone: 'meadow',
        spawnX: 980,
        spawnY: -360,
        label: '↙ 返回 南風大草原',
        tint: 0x34d399,
      },
      {
        x: 0,
        y: 745,
        targetZone: 'woods',
        spawnX: 0,
        spawnY: -560,
        label: '↓ 返回 櫻花幽林',
        tint: 0xf472b6,
      },
      {
        x: 1180,
        y: 0,
        targetZone: 'altar',
        spawnX: -1020,
        spawnY: 0,
        label: '前往 雷雲祭壇 →',
        tint: 0xa78bfa,
      },
    ],
    chests: [
      { x: -980, y: -670, coins: 110, gems: 7, respawnSec: 45 },
      { x: 10, y: -610, coins: 130, gems: 8, respawnSec: 45 },
      { x: 1080, y: 660, coins: 120, gems: 8, respawnSec: 45 },
    ],
    shrines: [{ x: 10, y: 40, kind: 'speed' }],
    props: [
      { kind: 'tree_green', x: -1160, y: -640, scaleMul: 1.1 },
      { kind: 'tree_sakura', x: -640, y: -710, scaleMul: 1.05 },
      { kind: 'tree_green', x: 640, y: -710, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: 1160, y: -630, scaleMul: 1.1 },
      { kind: 'tree_green', x: -1150, y: 650, scaleMul: 1.08 },
      { kind: 'tree_green', x: 680, y: 710, scaleMul: 1.05 },
      { kind: 'tree_sakura', x: 1160, y: 630, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: -540, y: -440, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: -540, y: 450, scaleMul: 1.06 },
      { kind: 'mossy_rock', x: 560, y: -420, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: 560, y: 480, scaleMul: 1.06 },
      { kind: 'flower_bush', x: -460, y: -120 },
      { kind: 'flower_bush', x: -460, y: 120 },
      { kind: 'flower_bush', x: 480, y: -200 },
      { kind: 'flower_bush', x: 480, y: 160 },
      { kind: 'flower_bush', x: 10, y: -420 },
      { kind: 'wood_barrel', x: -850, y: 120 },
      { kind: 'wood_barrel', x: 860, y: -180 },
      { kind: 'street_lamp', x: -450, y: -320 },
      { kind: 'street_lamp', x: 470, y: -110 },
      { kind: 'signpost', x: -1010, y: 225 },
      { kind: 'signpost', x: 1020, y: -105 },
    ],
    spawns: [
      // West Shore Packs
      { kind: 'aqua_slime', x: -860, y: -220, respawnSec: 2.3 },
      { kind: 'aqua_slime', x: -780, y: -130, respawnSec: 2.3 },
      { kind: 'bubble_shooter', x: -910, y: -360, respawnSec: 2.6 },
      { kind: 'aqua_slime', x: -640, y: -260, respawnSec: 2.3 },
      { kind: 'bubble_shooter', x: -690, y: -510, respawnSec: 2.6, eliteChance: 0.35 },
      { kind: 'aqua_slime', x: -760, y: 310, respawnSec: 2.3 },
      { kind: 'bubble_shooter', x: -620, y: 260, respawnSec: 2.6 },
      { kind: 'aqua_slime', x: -840, y: 480, respawnSec: 2.3 },
      { kind: 'leaf_spirit', x: -640, y: 560, respawnSec: 2.6 },

      // Central Emerald Island Packs
      { kind: 'aqua_slime', x: 10, y: -380, respawnSec: 2.4 },
      { kind: 'bubble_shooter', x: -50, y: -260, respawnSec: 2.6, eliteChance: 0.45 },
      { kind: 'aqua_slime', x: 70, y: -180, respawnSec: 2.4 },
      { kind: 'aqua_slime', x: -40, y: 240, respawnSec: 2.4 },
      { kind: 'bubble_shooter', x: 75, y: 360, respawnSec: 2.6 },
      { kind: 'leaf_spirit', x: 10, y: 510, respawnSec: 2.6, eliteChance: 0.4 },

      // East Shore Packs
      { kind: 'aqua_slime', x: 640, y: -240, respawnSec: 2.3 },
      { kind: 'bubble_shooter', x: 740, y: -140, respawnSec: 2.6 },
      { kind: 'aqua_slime', x: 860, y: -290, respawnSec: 2.3 },
      { kind: 'leaf_spirit', x: 940, y: -440, respawnSec: 2.6, eliteChance: 0.4 },
      { kind: 'aqua_slime', x: 640, y: 120, respawnSec: 2.3 },
      { kind: 'bubble_shooter', x: 740, y: 240, respawnSec: 2.6 },
      { kind: 'aqua_slime', x: 860, y: 180, respawnSec: 2.3 },
      { kind: 'bubble_shooter', x: 960, y: 340, respawnSec: 2.6, eliteChance: 0.4 },
      { kind: 'aqua_slime', x: 760, y: 490, respawnSec: 2.3 },
      { kind: 'leaf_spirit', x: 1040, y: -120, respawnSec: 2.6 },
    ],
  },

  canyon: {
    id: 'canyon',
    name: '烈焰峽谷',
    tag: '區域 4',
    tagKind: 'combat',
    halfW: 1400,
    halfH: 920,
    bgColor: 0xf6d9b8,
    borderColor: 0xe3a872,
    ambientPetalTint: 0xfb923c,
    dirtPaths: [
      [
        [-1180, 0],
        [-450, -60],
        [0, 20],
        [520, -240],
        [1160, -450],
      ],
      [
        [0, 20],
        [450, 290],
        [980, 560],
      ],
    ],
    defaultEntry: { x: -1040, y: 0 },
    portals: [
      {
        x: -1200,
        y: 0,
        targetZone: 'woods',
        spawnX: 980,
        spawnY: 0,
        label: '← 返回 櫻花幽林',
        tint: 0xf472b6,
      },
      {
        x: 1180,
        y: -450,
        targetZone: 'altar',
        spawnX: -980,
        spawnY: 360,
        label: '前往 雷雲祭壇 ↗',
        tint: 0xa78bfa,
      },
      {
        x: 980,
        y: 660,
        targetZone: 'tower',
        spawnX: -880,
        spawnY: -360,
        label: '挑戰 無盡星塔 ↓',
        tint: 0xfacc15,
      },
    ],
    chests: [
      { x: -1020, y: -690, coins: 140, gems: 9, respawnSec: 45 },
      { x: 120, y: -710, coins: 150, gems: 10, respawnSec: 45 },
      { x: -960, y: 690, coins: 145, gems: 9, respawnSec: 45 },
    ],
    shrines: [{ x: 460, y: 120, kind: 'cdr' }],
    props: [
      { kind: 'mossy_rock', x: -1160, y: -640, scaleMul: 1.25 },
      { kind: 'mossy_rock', x: -640, y: -720, scaleMul: 1.18 },
      { kind: 'mossy_rock', x: -160, y: -740, scaleMul: 1.2 },
      { kind: 'mossy_rock', x: 560, y: -720, scaleMul: 1.18 },
      { kind: 'mossy_rock', x: 1160, y: -660, scaleMul: 1.25 },
      { kind: 'mossy_rock', x: -1160, y: 640, scaleMul: 1.2 },
      { kind: 'mossy_rock', x: -440, y: 720, scaleMul: 1.18 },
      { kind: 'mossy_rock', x: 340, y: 720, scaleMul: 1.15 },
      { kind: 'mossy_rock', x: 1160, y: 660, scaleMul: 1.2 },
      { kind: 'mossy_rock', x: -420, y: -260, scaleMul: 1.1 },
      { kind: 'mossy_rock', x: 420, y: -280, scaleMul: 1.1 },
      { kind: 'mossy_rock', x: -380, y: 310, scaleMul: 1.12 },
      { kind: 'wood_barrel', x: -940, y: 180 },
      { kind: 'wood_barrel', x: 860, y: 140 },
      { kind: 'wood_barrel', x: 240, y: -220 },
      { kind: 'wood_fence', x: -720, y: 390 },
      { kind: 'wood_fence', x: -560, y: 390 },
      { kind: 'street_lamp', x: -240, y: -110 },
      { kind: 'street_lamp', x: 240, y: 110 },
      { kind: 'signpost', x: -1020, y: -110 },
      { kind: 'signpost', x: 1020, y: -360 },
      { kind: 'signpost', x: 820, y: 570 },
    ],
    spawns: [
      // Dense High-Intensity Fire Swarms & Chargers
      { kind: 'flame_charger', x: -720, y: -120, respawnSec: 2.4 },
      { kind: 'flame_charger', x: -620, y: 40, respawnSec: 2.4 },
      { kind: 'lilac_bat', x: -760, y: 160, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: -540, y: -180, respawnSec: 2.2 },
      { kind: 'flame_charger', x: -640, y: -420, respawnSec: 2.4, eliteChance: 0.45 },
      { kind: 'lilac_bat', x: -460, y: -520, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: -240, y: -460, respawnSec: 2.2 },
      { kind: 'flame_charger', x: -160, y: -160, respawnSec: 2.4 },
      { kind: 'flame_charger', x: 20, y: -90, respawnSec: 2.4, eliteChance: 0.4 },
      { kind: 'lilac_bat', x: 140, y: 60, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: -120, y: 180, respawnSec: 2.2 },
      { kind: 'flame_charger', x: -40, y: 310, respawnSec: 2.4 },
      { kind: 'lilac_bat', x: -520, y: 510, respawnSec: 2.5 },
      { kind: 'flame_charger', x: -280, y: 540, respawnSec: 2.4 },
      { kind: 'strawberry_slime', x: -40, y: 560, respawnSec: 2.2 },
      { kind: 'flame_charger', x: 160, y: 490, respawnSec: 2.4, eliteChance: 0.45 },

      { kind: 'flame_charger', x: 460, y: -440, respawnSec: 2.4 },
      { kind: 'lilac_bat', x: 640, y: -510, respawnSec: 2.5 },
      { kind: 'flame_charger', x: 780, y: -380, respawnSec: 2.4, eliteChance: 0.45 },
      { kind: 'strawberry_slime', x: 880, y: -260, respawnSec: 2.2 },
      { kind: 'flame_charger', x: 740, y: -90, respawnSec: 2.4 },
      { kind: 'lilac_bat', x: 960, y: 40, respawnSec: 2.5 },
      { kind: 'flame_charger', x: 640, y: 240, respawnSec: 2.4 },
      { kind: 'strawberry_slime', x: 780, y: 340, respawnSec: 2.2 },
      { kind: 'flame_charger', x: 540, y: 460, respawnSec: 2.4 },
      { kind: 'lilac_bat', x: 880, y: 360, respawnSec: 2.5 },
      { kind: 'flame_charger', x: -880, y: -440, respawnSec: 2.4 },
      { kind: 'strawberry_slime', x: 320, y: -140, respawnSec: 2.2 },
    ],
  },

  altar: {
    id: 'altar',
    name: '雷雲祭壇',
    tag: '王房',
    tagKind: 'boss',
    halfW: 1260,
    halfH: 840,
    bgColor: 0xe5e1f8,
    borderColor: 0xc5bdee,
    ambientPetalTint: 0xc4b5fd,
    cobbleRects: [
      { x: -380, y: -230, w: 760, h: 460, r: 220 },
      { x: -1160, y: -65, w: 840, h: 130, r: 40 },
      { x: -75, y: 180, w: 150, h: 560, r: 40 },
    ],
    defaultEntry: { x: -960, y: 0 },
    portals: [
      {
        x: -1100,
        y: 0,
        targetZone: 'lake',
        spawnX: 980,
        spawnY: 0,
        label: '← 返回 翡翠湖畔',
        tint: 0x38bdf8,
      },
      {
        x: -1020,
        y: 520,
        targetZone: 'canyon',
        spawnX: 960,
        spawnY: -360,
        label: '↙ 返回 烈焰峽谷',
        tint: 0xfb923c,
      },
      {
        x: 0,
        y: 700,
        targetZone: 'haven',
        spawnX: 0,
        spawnY: 140,
        label: '↓ 傳送回 暖陽城',
        tint: 0x34d399,
      },
    ],
    chests: [
      { x: -1040, y: -630, coins: 160, gems: 10, respawnSec: 50 },
      { x: 1040, y: -630, coins: 180, gems: 12, respawnSec: 50 },
    ],
    shrines: [{ x: 0, y: -560, kind: 'speed' }],
    props: [
      { kind: 'mossy_rock', x: -560, y: -380, scaleMul: 1.15 },
      { kind: 'mossy_rock', x: 560, y: -380, scaleMul: 1.15 },
      { kind: 'mossy_rock', x: -560, y: 380, scaleMul: 1.15 },
      { kind: 'mossy_rock', x: 560, y: 380, scaleMul: 1.15 },
      { kind: 'street_lamp', x: -380, y: -280 },
      { kind: 'street_lamp', x: 380, y: -280 },
      { kind: 'street_lamp', x: -380, y: 280 },
      { kind: 'street_lamp', x: 380, y: 280 },
      { kind: 'tree_sakura', x: -1060, y: -440, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: 1060, y: -440, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: 1060, y: 480, scaleMul: 1.08 },
      { kind: 'flower_bush', x: -240, y: -460 },
      { kind: 'flower_bush', x: 240, y: -460 },
      { kind: 'flower_bush', x: 760, y: 120 },
      { kind: 'wood_fence', x: -640, y: -580 },
      { kind: 'wood_fence', x: 640, y: -580 },
      { kind: 'wood_barrel', x: 780, y: -220 },
      { kind: 'signpost', x: -910, y: -105 },
    ],
    spawns: [
      { kind: 'thunder_sheep_king', x: 220, y: -15, respawnSec: 6.0 },
      { kind: 'lilac_bat', x: 20, y: -220, respawnSec: 6.0 },
      { kind: 'lilac_bat', x: 460, y: -210, respawnSec: 6.0 },
      { kind: 'aqua_slime', x: 40, y: 220, respawnSec: 6.0 },
      { kind: 'flame_charger', x: 460, y: 210, respawnSec: 6.0 },
    ],
  },

  tower: {
    id: 'tower',
    name: '無盡星塔',
    tag: '挑戰區',
    tagKind: 'boss',
    halfW: 1220,
    halfH: 820,
    bgColor: 0xe0e7ff,
    borderColor: 0xa5b4fc,
    ambientPetalTint: 0xfde047,
    isTower: true,
    cobbleRects: [
      { x: -480, y: -320, w: 960, h: 640, r: 280 },
      { x: -75, y: 260, w: 150, h: 480, r: 40 },
    ],
    defaultEntry: { x: 0, y: 540 },
    portals: [
      {
        x: 0,
        y: 690,
        targetZone: 'haven',
        spawnX: 590,
        spawnY: -490,
        label: '↓ 返回 暖陽城',
        tint: 0x34d399,
      },
      {
        x: -1020,
        y: -440,
        targetZone: 'canyon',
        spawnX: 840,
        spawnY: 500,
        label: '↖ 前往 烈焰峽谷',
        tint: 0xfb923c,
      },
    ],
    chests: [{ x: 960, y: -540, coins: 180, gems: 12, respawnSec: 60 }],
    shrines: [
      { x: -640, y: 0, kind: 'speed' },
      { x: 640, y: 0, kind: 'cdr' },
    ],
    props: [
      { kind: 'street_lamp', x: -460, y: -330 },
      { kind: 'street_lamp', x: 460, y: -330 },
      { kind: 'street_lamp', x: -460, y: 330 },
      { kind: 'street_lamp', x: 460, y: 330 },
      { kind: 'mossy_rock', x: -880, y: -240, scaleMul: 1.1 },
      { kind: 'mossy_rock', x: 880, y: -240, scaleMul: 1.1 },
      { kind: 'mossy_rock', x: -880, y: 240, scaleMul: 1.1 },
      { kind: 'mossy_rock', x: 880, y: 240, scaleMul: 1.1 },
      { kind: 'tree_sakura', x: -1020, y: 520, scaleMul: 1.05 },
      { kind: 'tree_sakura', x: 1020, y: 520, scaleMul: 1.05 },
      { kind: 'flower_bush', x: -240, y: -480 },
      { kind: 'flower_bush', x: 240, y: -480 },
      { kind: 'signpost', x: -160, y: 630 },
    ],
    spawns: [],
  },
};
