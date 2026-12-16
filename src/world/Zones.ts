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
  cobbleRects?: CobbleRectDef[];
  dirtPaths?: Array<Array<[number, number]>>;
  healZone?: { x: number; y: number; radius: number };
  defaultEntry: { x: number; y: number };
  portals: PortalDef[];
  props: PropDef[];
  spawns: SpawnPointDef[];
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  haven: {
    id: 'haven',
    name: '暖陽據點',
    tag: '安全區',
    tagKind: 'safe',
    halfW: 840,
    halfH: 540,
    bgColor: 0xddf3cf,
    borderColor: 0xb7da9f,
    ambientPetalTint: 0xfbcfe8,
    cobbleRects: [
      // Central Town Square
      { x: -340, y: -155, w: 600, h: 330, r: 64 },
      // Avenue under the 3 Houses
      { x: -420, y: -230, w: 840, h: 110, r: 36 },
      // West Well Court
      { x: -530, y: -65, w: 220, h: 210, r: 44 },
      // East Road to Warp Portal
      { x: 220, y: -55, w: 500, h: 110, r: 36 },
    ],
    healZone: { x: -70, y: -15, radius: 148 },
    defaultEntry: { x: -70, y: 120 },
    portals: [
      {
        x: 695,
        y: 0,
        targetZone: 'meadow',
        spawnX: -580,
        spawnY: 0,
        label: '前往 南風草地 →',
        tint: 0x38bdf8,
      },
    ],
    props: [
      // North Town Avenue: 3 Houses + Sakura & Mint Trees + Lamps
      { kind: 'town_house', x: -370, y: -265, scaleMul: 0.96 },
      { kind: 'town_house', x: 0, y: -285, scaleMul: 1.02 },
      { kind: 'town_house', x: 370, y: -265, scaleMul: 0.96 },
      { kind: 'tree_sakura', x: -640, y: -280, scaleMul: 1.04 },
      { kind: 'tree_green', x: -195, y: -330, scaleMul: 0.9 },
      { kind: 'tree_sakura', x: 195, y: -330, scaleMul: 0.92 },
      { kind: 'tree_sakura', x: 635, y: -270, scaleMul: 1.02 },
      { kind: 'flower_bush', x: -465, y: -220, scaleMul: 0.92 },
      { kind: 'flower_bush', x: -255, y: -225, scaleMul: 0.85 },
      { kind: 'flower_bush', x: 115, y: -235, scaleMul: 0.85 },
      { kind: 'flower_bush', x: 475, y: -220, scaleMul: 0.92 },
      { kind: 'wood_barrel', x: -275, y: -250, scaleMul: 0.95 },
      { kind: 'wood_barrel', x: 270, y: -250, scaleMul: 0.95 },

      // Center Square: Healing Fountain & Street Lamps
      { kind: 'fountain', x: -70, y: -20, scaleMul: 1.02 },
      { kind: 'street_lamp', x: -245, y: -135 },
      { kind: 'street_lamp', x: 125, y: -135 },
      { kind: 'street_lamp', x: -245, y: 145 },
      { kind: 'street_lamp', x: 125, y: 145 },
      { kind: 'street_lamp', x: 525, y: -85 },
      { kind: 'street_lamp', x: 525, y: 85 },

      // West Court: Stone Well, Barrels, Fences & Garden
      { kind: 'water_well', x: -445, y: 35 },
      { kind: 'wood_barrel', x: -545, y: 95 },
      { kind: 'wood_barrel', x: -505, y: 120, scaleMul: 0.88 },
      { kind: 'flower_bush', x: -375, y: 135, scaleMul: 0.95 },
      { kind: 'tree_green', x: -690, y: -35, scaleMul: 1.05 },
      { kind: 'tree_sakura', x: -650, y: 315, scaleMul: 1.0 },
      { kind: 'mossy_rock', x: -690, y: 175, scaleMul: 0.9 },

      // South-West Cozy Border
      { kind: 'wood_fence', x: -450, y: 360 },
      { kind: 'wood_fence', x: -300, y: 360 },
      { kind: 'wood_fence', x: -150, y: 360 },
      { kind: 'flower_bush', x: -220, y: 400 },
      { kind: 'tree_green', x: -40, y: 400, scaleMul: 0.96 },

      // South-East Fenced Training Yard (with Dummies)
      { kind: 'wood_fence', x: 195, y: 205 },
      { kind: 'wood_fence', x: 465, y: 205 },
      { kind: 'wood_fence', x: 210, y: 425 },
      { kind: 'wood_fence', x: 350, y: 425 },
      { kind: 'wood_fence', x: 490, y: 425 },
      { kind: 'wood_barrel', x: 560, y: 270 },
      { kind: 'tree_sakura', x: 685, y: 335, scaleMul: 1.02 },
      { kind: 'flower_bush', x: 575, y: 390 },

      // East Gate Signpost
      { kind: 'signpost', x: 585, y: -75 },
    ],
    spawns: [
      { kind: 'dummy', x: 280, y: 270, respawnSec: 1 },
      { kind: 'dummy', x: 405, y: 315, respawnSec: 1 },
      { kind: 'dummy', x: 300, y: 375, respawnSec: 1 },
    ],
  },

  meadow: {
    id: 'meadow',
    name: '南風草地',
    tag: '區域 1',
    tagKind: 'combat',
    halfW: 900,
    halfH: 570,
    bgColor: 0xd5f2c6,
    borderColor: 0xaed998,
    ambientPetalTint: 0xa7f3d0,
    dirtPaths: [
      [
        [-730, 0],
        [-360, -30],
        [0, 35],
        [370, -25],
        [730, 0],
      ],
      [
        [-60, 20],
        [-20, -220],
      ],
      [
        [40, 30],
        [95, 250],
      ],
    ],
    defaultEntry: { x: -580, y: 0 },
    portals: [
      {
        x: -750,
        y: 0,
        targetZone: 'haven',
        spawnX: 540,
        spawnY: 0,
        label: '← 返回 暖陽據點',
        tint: 0x34d399,
      },
      {
        x: 750,
        y: 0,
        targetZone: 'woods',
        spawnX: -600,
        spawnY: 0,
        label: '前往 花瓣林地 →',
        tint: 0xf472b6,
      },
    ],
    props: [
      // Lush Perimeter Trees
      { kind: 'tree_green', x: -755, y: -385, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: -420, y: -430, scaleMul: 0.98 },
      { kind: 'tree_green', x: -45, y: -445, scaleMul: 1.02 },
      { kind: 'tree_green', x: 360, y: -430, scaleMul: 1.05 },
      { kind: 'tree_sakura', x: 745, y: -375, scaleMul: 1.05 },
      { kind: 'tree_green', x: -745, y: 395, scaleMul: 1.06 },
      { kind: 'tree_sakura', x: -340, y: 445, scaleMul: 0.96 },
      { kind: 'tree_green', x: 185, y: 440, scaleMul: 1.04 },
      { kind: 'tree_green', x: 735, y: 390, scaleMul: 1.05 },

      // Rocks, Fences, Barrels, Flowers & Signposts
      { kind: 'mossy_rock', x: -520, y: -275, scaleMul: 1.02 },
      { kind: 'mossy_rock', x: 520, y: -260, scaleMul: 0.95 },
      { kind: 'mossy_rock', x: 485, y: 325, scaleMul: 1.05 },
      { kind: 'wood_fence', x: -555, y: 235 },
      { kind: 'wood_fence', x: -410, y: 235 },
      { kind: 'wood_barrel', x: -595, y: 185 },
      { kind: 'wood_barrel', x: 585, y: -155 },
      { kind: 'flower_bush', x: -445, y: -135 },
      { kind: 'flower_bush', x: -165, y: 175 },
      { kind: 'flower_bush', x: 165, y: -195 },
      { kind: 'flower_bush', x: 355, y: 195 },
      { kind: 'flower_bush', x: 600, y: 165 },
      { kind: 'signpost', x: -620, y: -85 },
      { kind: 'signpost', x: 625, y: -85 },
    ],
    spawns: [
      // Pack 1 (West Meadow): Strawberry Slimes & Shell Chicks
      { kind: 'strawberry_slime', x: -340, y: -110, respawnSec: 2.2 },
      { kind: 'strawberry_slime', x: -275, y: -45, respawnSec: 2.2 },
      { kind: 'strawberry_slime', x: -355, y: 55, respawnSec: 2.2 },
      { kind: 'shell_chick', x: -245, y: 85, respawnSec: 2.4 },
      { kind: 'shell_chick', x: -305, y: -165, respawnSec: 2.4 },

      // Pack 2 (Center-North): Chicks & Ladybugs
      { kind: 'shell_chick', x: -45, y: -215, respawnSec: 2.3 },
      { kind: 'shell_chick', x: 35, y: -165, respawnSec: 2.3 },
      { kind: 'strawberry_slime', x: -95, y: -120, respawnSec: 2.2 },
      { kind: 'polka_ladybug', x: 90, y: -215, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: 25, y: -80, respawnSec: 2.2 },

      // Pack 3 (Center-South): Slimes & Ladybugs
      { kind: 'strawberry_slime', x: -55, y: 145, respawnSec: 2.2 },
      { kind: 'polka_ladybug', x: 35, y: 195, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: 120, y: 145, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 175, y: 225, respawnSec: 2.4 },
      { kind: 'polka_ladybug', x: 245, y: 160, respawnSec: 2.5 },

      // Pack 4 (East Meadow): Mixed Swarm
      { kind: 'strawberry_slime', x: 385, y: -85, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 455, y: -15, respawnSec: 2.3 },
      { kind: 'polka_ladybug', x: 405, y: 75, respawnSec: 2.5 },
      { kind: 'strawberry_slime', x: 495, y: 45, respawnSec: 2.2 },
      { kind: 'shell_chick', x: 325, y: 15, respawnSec: 2.3 },
    ],
  },

  woods: {
    id: 'woods',
    name: '花瓣林地',
    tag: '區域 2',
    tagKind: 'combat',
    halfW: 920,
    halfH: 580,
    bgColor: 0xd9edd2,
    borderColor: 0xbad9b0,
    ambientPetalTint: 0xf9a8d4,
    dirtPaths: [
      [
        [-750, 0],
        [-320, 40],
        [0, 0],
        [330, -35],
        [750, 0],
      ],
      [
        [0, 0],
        [0, 445],
      ],
    ],
    defaultEntry: { x: -600, y: 0 },
    portals: [
      {
        x: -765,
        y: 0,
        targetZone: 'meadow',
        spawnX: 590,
        spawnY: 0,
        label: '← 返回 南風草地',
        tint: 0x38bdf8,
      },
      {
        x: 0,
        y: 455,
        targetZone: 'haven',
        spawnX: -70,
        spawnY: 120,
        label: '↓ 傳送回 暖陽據點',
        tint: 0x34d399,
      },
      {
        x: 765,
        y: 0,
        targetZone: 'altar',
        spawnX: -540,
        spawnY: 0,
        label: '挑戰 雷雲祭壇 →',
        tint: 0xa78bfa,
      },
    ],
    props: [
      // Sakura & Mint Woodland Groves
      { kind: 'tree_sakura', x: -755, y: -400, scaleMul: 1.1 },
      { kind: 'tree_sakura', x: -450, y: -435, scaleMul: 1.02 },
      { kind: 'tree_green', x: -135, y: -445, scaleMul: 1.0 },
      { kind: 'tree_sakura', x: 205, y: -435, scaleMul: 1.06 },
      { kind: 'tree_sakura', x: 525, y: -420, scaleMul: 0.98 },
      { kind: 'tree_sakura', x: 765, y: -380, scaleMul: 1.08 },
      { kind: 'tree_sakura', x: -735, y: 395, scaleMul: 1.05 },
      { kind: 'tree_green', x: -395, y: 435, scaleMul: 1.02 },
      { kind: 'tree_sakura', x: 395, y: 435, scaleMul: 1.04 },
      { kind: 'tree_green', x: 745, y: 395, scaleMul: 1.06 },

      // Mid-Glade Landmarks
      { kind: 'mossy_rock', x: -335, y: -215, scaleMul: 1.05 },
      { kind: 'mossy_rock', x: 350, y: -215, scaleMul: 1.0 },
      { kind: 'mossy_rock', x: 295, y: 265, scaleMul: 1.04 },
      { kind: 'street_lamp', x: -480, y: -85 },
      { kind: 'street_lamp', x: 480, y: -85 },
      { kind: 'street_lamp', x: -115, y: 295 },
      { kind: 'street_lamp', x: 115, y: 295 },
      { kind: 'flower_bush', x: -510, y: 185 },
      { kind: 'flower_bush', x: -155, y: -205 },
      { kind: 'flower_bush', x: 175, y: -195 },
      { kind: 'flower_bush', x: 525, y: 185 },
      { kind: 'wood_barrel', x: -600, y: 135 },
      { kind: 'wood_barrel', x: 605, y: -145 },
      { kind: 'signpost', x: -635, y: -85 },
      { kind: 'signpost', x: 635, y: -85 },
    ],
    spawns: [
      // Agile Woodland Spirits, Lilac Bats & Polka Ladybugs
      { kind: 'leaf_spirit', x: -340, y: -105, respawnSec: 2.6 },
      { kind: 'leaf_spirit', x: -245, y: 95, respawnSec: 2.6 },
      { kind: 'lilac_bat', x: -185, y: -35, respawnSec: 2.8 },
      { kind: 'polka_ladybug', x: -375, y: 145, respawnSec: 2.8 },

      { kind: 'leaf_spirit', x: -25, y: -185, respawnSec: 2.6 },
      { kind: 'lilac_bat', x: 75, y: -105, respawnSec: 2.8 },
      { kind: 'leaf_spirit', x: 25, y: 145, respawnSec: 2.6 },
      { kind: 'polka_ladybug', x: 145, y: 185, respawnSec: 2.8 },

      { kind: 'lilac_bat', x: 255, y: -155, respawnSec: 2.8 },
      { kind: 'leaf_spirit', x: 335, y: -55, respawnSec: 2.6 },
      { kind: 'lilac_bat', x: 295, y: 95, respawnSec: 2.8 },
      { kind: 'polka_ladybug', x: 205, y: 15, respawnSec: 2.8 },

      { kind: 'leaf_spirit', x: 465, y: -105, respawnSec: 2.6 },
      { kind: 'lilac_bat', x: 505, y: 65, respawnSec: 2.8 },
      { kind: 'polka_ladybug', x: 415, y: 165, respawnSec: 2.8 },
      { kind: 'leaf_spirit', x: -115, y: 205, respawnSec: 2.6 },
    ],
  },

  altar: {
    id: 'altar',
    name: '雷雲祭壇',
    tag: '小王房',
    tagKind: 'boss',
    halfW: 860,
    halfH: 540,
    bgColor: 0xe5e1f8,
    borderColor: 0xc5bdee,
    ambientPetalTint: 0xc4b5fd,
    cobbleRects: [
      { x: -230, y: -140, w: 460, h: 280, r: 140 },
      { x: -700, y: -50, w: 500, h: 100, r: 36 },
      { x: -55, y: 120, w: 110, h: 310, r: 36 },
    ],
    defaultEntry: { x: -540, y: 0 },
    portals: [
      {
        x: -700,
        y: 0,
        targetZone: 'woods',
        spawnX: 600,
        spawnY: 0,
        label: '← 返回 花瓣林地',
        tint: 0xf472b6,
      },
      {
        x: 0,
        y: 415,
        targetZone: 'haven',
        spawnX: -70,
        spawnY: 120,
        label: '↓ 傳送回 暖陽據點',
        tint: 0x34d399,
      },
    ],
    props: [
      // Ancient Altar Ring Framing: Rocks, Lamps, Sakura Trees, Fences & Barrels
      { kind: 'mossy_rock', x: -395, y: -255, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: 395, y: -255, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: -395, y: 245, scaleMul: 1.08 },
      { kind: 'mossy_rock', x: 395, y: 245, scaleMul: 1.08 },
      { kind: 'street_lamp', x: -265, y: -195 },
      { kind: 'street_lamp', x: 265, y: -195 },
      { kind: 'street_lamp', x: -265, y: 185 },
      { kind: 'street_lamp', x: 265, y: 185 },
      { kind: 'tree_sakura', x: -690, y: -340, scaleMul: 1.04 },
      { kind: 'tree_sakura', x: 690, y: -340, scaleMul: 1.04 },
      { kind: 'tree_sakura', x: -670, y: 345, scaleMul: 1.02 },
      { kind: 'tree_sakura', x: 670, y: 345, scaleMul: 1.02 },
      { kind: 'flower_bush', x: -165, y: -320 },
      { kind: 'flower_bush', x: 165, y: -320 },
      { kind: 'flower_bush', x: 540, y: 130 },
      { kind: 'wood_fence', x: -490, y: -375 },
      { kind: 'wood_fence', x: 490, y: -375 },
      { kind: 'wood_barrel', x: 550, y: -175 },
      { kind: 'signpost', x: -575, y: -85 },
    ],
    spawns: [
      { kind: 'thunder_sheep_king', x: 165, y: -10, respawnSec: 6.0 },
      { kind: 'lilac_bat', x: 15, y: -145, respawnSec: 5.5 },
      { kind: 'lilac_bat', x: 335, y: -135, respawnSec: 5.5 },
      { kind: 'strawberry_slime', x: 40, y: 145, respawnSec: 5.5 },
      { kind: 'strawberry_slime', x: 325, y: 140, respawnSec: 5.5 },
    ],
  },
};
