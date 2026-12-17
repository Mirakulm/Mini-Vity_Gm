import * as THREE from 'three';
import type { ElementType, ZoneId } from '../types';

export interface ZoneMoodPalette {
  zenith: THREE.Color;
  middle: THREE.Color;
  horizon: THREE.Color;
  cloudLit: THREE.Color;
  cloudShade: THREE.Color;
  sunColor: THREE.Color;
  keyColor: THREE.Color;
  fogColor: THREE.Color;
  bounceCool: THREE.Color;
  bounceWarm: THREE.Color;
  sunDir: THREE.Vector3;
  keyDir: THREE.Vector3;
  fogDist: number;
}

export interface PortalPlacement {
  x: number;
  z: number;
  targetZone: ZoneId;
  label: string;
  colorHex: number;
}

export interface MonsterSpawnSpec {
  x: number;
  z: number;
  mobId: number;
  elite?: boolean;
  eliteTitle?: string;
}

export interface ZoneConfig {
  id: ZoneId;
  name: string;
  subtitle: string;
  badgeText: string;
  themeElement: ElementType;
  liquidMode: 0 | 1 | 2 | 3; // 0=emerald creek, 1=frost lagoon, 2=molten lava, 3=storm aether
  particleRise: boolean;
  heroSpawn: { x: number; z: number };
  moodPrimaryLabel: string;
  moodAltLabel: string;
  primaryPalette: ZoneMoodPalette;
  altPalette: ZoneMoodPalette;
  ground: {
    gradTop: string;
    gradMid: string;
    gradBot: string;
    washes: string[];
    cliffDark: string;
    cliffLight: string;
    bankDeep: string;
    bankSand: string;
    pebbles: string[];
    tileColors: [string, string, string];
    tileStroke: string;
    roadBed: string;
    sealPrimary: string;
    sealSecondary: string;
  };
  horizon: {
    nearCols: [number, number, number];
    midCols: [number, number, number];
    farCols: [number, number, number];
    islandCrystal: number;
    islandCanopyA: number;
    islandCanopyB: number;
  };
  arch: {
    stoneLight: number;
    stoneMid: number;
    stoneAccent: number;
    woodLight: number;
    woodDark: number;
    goldTrim: number;
    crystalCore: number;
    crystalTip: number;
    runeHex: number;
    lampRgb: [number, number, number];
    sealHex: number;
  };
  vegetation: {
    treePrimary: [number, number, number, number];
    treeSecondary: [number, number, number, number];
    trunkDark: number;
    trunkLight: number;
    grassCols: [number, number, number, number];
    flowerCols: [number, number, number, number, number];
    petalCols: [number, number, number, number];
    sparkleHexA: number;
    sparkleHexB: number;
  };
  minimapBg: {
    land: string;
    water: string;
    road: string;
  };
  portals: PortalPlacement[];
  shrinePos: { x: number; z: number };
  chestSpots: Array<[number, number]>;
  monsters: MonsterSpawnSpec[];
  hasBoss: boolean;
  bossSpawn?: { mobId: number; x: number; z: number };
}

export const ZONE_CONFIGS: Record<ZoneId, ZoneConfig> = {
  southwind: {
    id: 'southwind',
    name: '南風高地',
    subtitle: '風之起點 · 晴朗櫻原與翡翠溪谷',
    badgeText: 'Lv.1+ 風/水棲地',
    themeElement: 'wind',
    liquidMode: 0,
    particleRise: false,
    heroSpawn: { x: 0.6, z: 4.6 },
    moodPrimaryLabel: '晴晝',
    moodAltLabel: '晚霞',
    primaryPalette: {
      zenith: new THREE.Color(0x3a99f2),
      middle: new THREE.Color(0x8cd5ff),
      horizon: new THREE.Color(0xfff0db),
      cloudLit: new THREE.Color(0xffffff),
      cloudShade: new THREE.Color(0xb2cef5),
      sunColor: new THREE.Color(0xfff4d2),
      keyColor: new THREE.Color(0xffeec9),
      fogColor: new THREE.Color(0xd5efff),
      bounceCool: new THREE.Color(0x78a2de),
      bounceWarm: new THREE.Color(0xa6e4c4),
      sunDir: new THREE.Vector3(0.42, 0.42, -0.80).normalize(),
      keyDir: new THREE.Vector3(0.55, 0.74, 0.38).normalize(),
      fogDist: 158,
    },
    altPalette: {
      zenith: new THREE.Color(0x3d3b7e),
      middle: new THREE.Color(0xc96fa0),
      horizon: new THREE.Color(0xffbe89),
      cloudLit: new THREE.Color(0xffe0c4),
      cloudShade: new THREE.Color(0x906eb0),
      sunColor: new THREE.Color(0xffc87d),
      keyColor: new THREE.Color(0xffba82),
      fogColor: new THREE.Color(0xf0a89b),
      bounceCool: new THREE.Color(0x8470b8),
      bounceWarm: new THREE.Color(0xdea08e),
      sunDir: new THREE.Vector3(0.48, 0.24, -0.84).normalize(),
      keyDir: new THREE.Vector3(0.58, 0.66, 0.48).normalize(),
      fogDist: 138,
    },
    ground: {
      gradTop: '#a2e496',
      gradMid: '#95df88',
      gradBot: '#8ad68c',
      washes: ['#b9f09d', '#7fd184', '#c9f3a3', '#8be19f', '#a4e895'],
      cliffDark: '#cfbebe',
      cliffLight: '#e6d8cb',
      bankDeep: '#9adfd2',
      bankSand: '#f4e3c4',
      pebbles: ['#efe1cf', '#d7cdca', '#c5dfd9', '#e5caba'],
      tileColors: ['#fbf2e3', '#f4e4d1', '#edd9c7'],
      tileStroke: '#97808f',
      roadBed: '#e8dcc7',
      sealPrimary: '#eab95c',
      sealSecondary: '#58d8e8',
    },
    horizon: {
      nearCols: [0x79c6a0, 0x8ad2ac, 0x70ba94],
      midCols: [0x8ebce4, 0x9ec8ed, 0x81afd8],
      farCols: [0xa6b5ec, 0xb6c3f2, 0x98a8e3],
      islandCrystal: 0x45dfed,
      islandCanopyA: 0xffb4d2,
      islandCanopyB: 0x82dc8a,
    },
    arch: {
      stoneLight: 0xe7d6c2,
      stoneMid: 0xd2beaa,
      stoneAccent: 0xbbc6b0,
      woodLight: 0xc68a57,
      woodDark: 0x8c5c43,
      goldTrim: 0xf2c56b,
      crystalCore: 0x26d8ec,
      crystalTip: 0xe8fdff,
      runeHex: 0x57ebff,
      lampRgb: [0.35, 0.88, 1.0],
      sealHex: 0x6ef3ff,
    },
    vegetation: {
      treePrimary: [0xffb4d2, 0xffcbe0, 0xffdfed, 0xff9fc6],
      treeSecondary: [0x84dd8b, 0xa2ec97, 0x6cd084, 0xbcf4a1],
      trunkDark: 0x7d5548,
      trunkLight: 0x9b6e59,
      grassCols: [0x82dc7f, 0x99e78d, 0x74ce83, 0xb2ef98],
      flowerCols: [0xffa6d0, 0xfff08a, 0x99e8ff, 0xffffff, 0xd8b4fe],
      petalCols: [0xffbcd9, 0xffd6e9, 0xffa6cf, 0xfff0f7],
      sparkleHexA: 0x7ff6ff,
      sparkleHexB: 0xffeb99,
    },
    minimapBg: {
      land: 'rgba(134, 214, 132, 0.55)',
      water: 'rgba(56, 206, 214, 0.72)',
      road: 'rgba(248, 236, 212, 0.78)',
    },
    portals: [
      { x: 4.8, z: -8.6, targetZone: 'emerald_lake', label: '前往 翡翠水境', colorHex: 0x38bdf8 },
      { x: -6.8, z: 3.4, targetZone: 'thunder_altar', label: '前往 雷雲祭壇', colorHex: 0xc084fc },
    ],
    shrinePos: { x: 8.6, z: 2.2 },
    chestSpots: [
      [-8.4, -2.6],
      [11.2, -5.8],
      [-5.2, -23.5],
    ],
    monsters: [
      { x: -2.6, z: 1.5, mobId: 1062 },
      { x: 1.4, z: 0.9, mobId: 1004 },
      { x: 4.5, z: 1.5, mobId: 1062 },
      { x: 2.5, z: -1.3, mobId: 1010 },
      { x: -1.5, z: -2.5, mobId: 1004 },
      { x: 6.0, z: -2.4, mobId: 1010 },
      { x: -4.8, z: -3.6, mobId: 1060 },
      { x: 3.6, z: -4.8, mobId: 1004 },
      { x: -0.4, z: -5.4, mobId: 1060 },
      { x: -2.0, z: 14.5, mobId: 1096, elite: true },
      { x: 4.4, z: -14.2, mobId: 1059, elite: true },
    ],
    hasBoss: true,
    bossSpawn: { mobId: 3810, x: 0.2, z: -22.2 },
  },

  emerald_lake: {
    id: 'emerald_lake',
    name: '翡翠水境',
    subtitle: '霜潮湖畔 · 淺水珊瑚湖與發光水晶簇',
    badgeText: 'Lv.2+ 水/雷棲地',
    themeElement: 'water',
    liquidMode: 1,
    particleRise: false,
    heroSpawn: { x: 0.8, z: 4.4 },
    moodPrimaryLabel: '冰晴',
    moodAltLabel: '極光',
    primaryPalette: {
      zenith: new THREE.Color(0x1668c4),
      middle: new THREE.Color(0x64e3f5),
      horizon: new THREE.Color(0xdcfef8),
      cloudLit: new THREE.Color(0xf4ffff),
      cloudShade: new THREE.Color(0x88cde6),
      sunColor: new THREE.Color(0xe6fff9),
      keyColor: new THREE.Color(0xdcf8ff),
      fogColor: new THREE.Color(0xbff6f5),
      bounceCool: new THREE.Color(0x52b8d8),
      bounceWarm: new THREE.Color(0x8ff5e2),
      sunDir: new THREE.Vector3(-0.36, 0.46, -0.81).normalize(),
      keyDir: new THREE.Vector3(-0.48, 0.78, 0.40).normalize(),
      fogDist: 152,
    },
    altPalette: {
      zenith: new THREE.Color(0x0f2d5e),
      middle: new THREE.Color(0x2596be),
      horizon: new THREE.Color(0x7ef7d4),
      cloudLit: new THREE.Color(0xc2fff0),
      cloudShade: new THREE.Color(0x3a6a9c),
      sunColor: new THREE.Color(0x9bf8ff),
      keyColor: new THREE.Color(0xa6f0ff),
      fogColor: new THREE.Color(0x7ad6e0),
      bounceCool: new THREE.Color(0x3d7ab8),
      bounceWarm: new THREE.Color(0x5eead4),
      sunDir: new THREE.Vector3(-0.42, 0.30, -0.85).normalize(),
      keyDir: new THREE.Vector3(-0.52, 0.70, 0.48).normalize(),
      fogDist: 138,
    },
    ground: {
      gradTop: '#7be0d0',
      gradMid: '#6bd4ca',
      gradBot: '#5bc7c4',
      washes: ['#9ef5e4', '#5ec8c8', '#b7f9ee', '#6de0d2', '#82ebd8'],
      cliffDark: '#86a9bc',
      cliffLight: '#b9dbe6',
      bankDeep: '#48cae4',
      bankSand: '#d9f7f2',
      pebbles: ['#d6f5f5', '#a5d8e6', '#ffffff', '#99e2d8'],
      tileColors: ['#e6f8fc', '#d2eff7', '#c4e7f2'],
      tileStroke: '#6693ab',
      roadBed: '#bfe8e8',
      sealPrimary: '#38bdf8',
      sealSecondary: '#5eead4',
    },
    horizon: {
      nearCols: [0x58c4c6, 0x6dd6d2, 0x4bb2b8],
      midCols: [0x6bb4e6, 0x82c5f0, 0x5aa2d6],
      farCols: [0x88a8f0, 0x9cb8f7, 0x7696e3],
      islandCrystal: 0x67f6ff,
      islandCanopyA: 0x99f6e4,
      islandCanopyB: 0x7dd3fc,
    },
    arch: {
      stoneLight: 0xdff4fa,
      stoneMid: 0xb5d6e3,
      stoneAccent: 0x94c9cc,
      woodLight: 0x9bb7c9,
      woodDark: 0x5c7c94,
      goldTrim: 0x7dd3fc,
      crystalCore: 0x22d3ee,
      crystalTip: 0xf0ffff,
      runeHex: 0x5eead4,
      lampRgb: [0.25, 0.95, 0.92],
      sealHex: 0x5eead4,
    },
    vegetation: {
      treePrimary: [0x80edff, 0xa8f5ff, 0xcffafe, 0x5eead4],
      treeSecondary: [0x6ee7b7, 0x99f6e4, 0x5eead4, 0xa7f3d0],
      trunkDark: 0x526b80,
      trunkLight: 0x7390a8,
      grassCols: [0x5eead4, 0x6ee7b7, 0x67e8f9, 0x99f6e4],
      flowerCols: [0xffffff, 0x7dd3fc, 0x5eead4, 0xc4b5fd, 0xa5f3fc],
      petalCols: [0xe0f2fe, 0xa5f3fc, 0x99f6e4, 0xffffff],
      sparkleHexA: 0x5eead4,
      sparkleHexB: 0xbae6fd,
    },
    minimapBg: {
      land: 'rgba(102, 217, 206, 0.55)',
      water: 'rgba(34, 188, 238, 0.82)',
      road: 'rgba(224, 248, 255, 0.8)',
    },
    portals: [
      { x: 4.8, z: -8.6, targetZone: 'flame_canyon', label: '前往 烈焰赤谷', colorHex: 0xfb923c },
      { x: -6.8, z: 3.4, targetZone: 'southwind', label: '返回 南風高地', colorHex: 0x5eead4 },
    ],
    shrinePos: { x: 11.8, z: 1.5 }, // End of East Lagoon boardwalk pier!
    chestSpots: [
      [-11.8, -3.5], // End of West Lagoon boardwalk pier!
      [6.4, -4.2],
      [-5.2, -23.5],
    ],
    monsters: [
      { x: -2.4, z: 1.5, mobId: 1120 },
      { x: 1.4, z: 0.9, mobId: 20774 },
      { x: 4.6, z: 1.5, mobId: 1312 },
      { x: 2.8, z: -1.4, mobId: 1630 },
      { x: -1.4, z: -2.6, mobId: 1065 },
      { x: -7.8, z: -3.5, mobId: 1065 }, // On West Boardwalk
      { x: 8.2, z: 1.5, mobId: 20774 }, // On East Boardwalk
      { x: 3.2, z: -5.0, mobId: 1312 },
      { x: -0.6, z: -5.4, mobId: 1120 },
      { x: -2.0, z: 15.2, mobId: 1630 },
      { x: 3.8, z: -13.8, mobId: 1252, elite: true },
    ],
    hasBoss: true,
    bossSpawn: { mobId: 2529, x: 0.2, z: -22.2 },
  },

  flame_canyon: {
    id: 'flame_canyon',
    name: '烈焰赤谷',
    subtitle: '暖霞峽谷 · 紅岩熔岩光溝與高密度獸群',
    badgeText: 'Lv.4+ 火/風峽谷',
    themeElement: 'fire',
    liquidMode: 2,
    particleRise: true,
    heroSpawn: { x: 0.6, z: 4.6 },
    moodPrimaryLabel: '赤霞',
    moodAltLabel: '熔夜',
    primaryPalette: {
      zenith: new THREE.Color(0x8c2318),
      middle: new THREE.Color(0xef6c33),
      horizon: new THREE.Color(0xffe099),
      cloudLit: new THREE.Color(0xffe8bd),
      cloudShade: new THREE.Color(0xb84a39),
      sunColor: new THREE.Color(0xffd27d),
      keyColor: new THREE.Color(0xffc988),
      fogColor: new THREE.Color(0xf5a676),
      bounceCool: new THREE.Color(0x9e4747),
      bounceWarm: new THREE.Color(0xff944d),
      sunDir: new THREE.Vector3(0.46, 0.28, -0.84).normalize(),
      keyDir: new THREE.Vector3(0.56, 0.68, 0.46).normalize(),
      fogDist: 144,
    },
    altPalette: {
      zenith: new THREE.Color(0x3b0d11),
      middle: new THREE.Color(0x9e2a2b),
      horizon: new THREE.Color(0xff7b29),
      cloudLit: new THREE.Color(0xffb570),
      cloudShade: new THREE.Color(0x5c1a24),
      sunColor: new THREE.Color(0xff9248),
      keyColor: new THREE.Color(0xff9b5e),
      fogColor: new THREE.Color(0xc4553a),
      bounceCool: new THREE.Color(0x6e2b3e),
      bounceWarm: new THREE.Color(0xff6b2b),
      sunDir: new THREE.Vector3(0.48, 0.20, -0.85).normalize(),
      keyDir: new THREE.Vector3(0.56, 0.64, 0.52).normalize(),
      fogDist: 130,
    },
    ground: {
      gradTop: '#d97845',
      gradMid: '#c86437',
      gradBot: '#b5522c',
      washes: ['#eb945e', '#b84b28', '#f2aa6b', '#a83e22', '#de7a47'],
      cliffDark: '#6e2e26',
      cliffLight: '#a84f38',
      bankDeep: '#ff6b1a',
      bankSand: '#592922',
      pebbles: ['#4a2522', '#78392d', '#ff9442', '#61322c'],
      tileColors: ['#8c5446', '#78453a', '#9c6252'],
      tileStroke: '#3d1d1a',
      roadBed: '#6e382d',
      sealPrimary: '#fbbf24',
      sealSecondary: '#fb923c',
    },
    horizon: {
      nearCols: [0xa6462d, 0xba5538, 0x8f3924],
      midCols: [0xc26346, 0xd47455, 0xad5339],
      farCols: [0xd98768, 0xe6987a, 0xc47558],
      islandCrystal: 0xff7b29,
      islandCanopyA: 0xfb923c,
      islandCanopyB: 0xfacc15,
    },
    arch: {
      stoneLight: 0xb87662,
      stoneMid: 0x8c5042,
      stoneAccent: 0x5c342e,
      woodLight: 0x945238,
      woodDark: 0x4d271e,
      goldTrim: 0xfbbf24,
      crystalCore: 0xff6219,
      crystalTip: 0xfff0b3,
      runeHex: 0xff9436,
      lampRgb: [1.0, 0.50, 0.16],
      sealHex: 0xfb923c,
    },
    vegetation: {
      treePrimary: [0xff7b36, 0xff9e54, 0xffbd70, 0xf43f5e],
      treeSecondary: [0xf59e0b, 0xfbbf24, 0xf97316, 0xfde047],
      trunkDark: 0x3d221e,
      trunkLight: 0x59342d,
      grassCols: [0xe07a3c, 0xf29c50, 0xc95f2b, 0xf5b762],
      flowerCols: [0xffedd5, 0xfbbf24, 0xf97316, 0xfb7185, 0xfef08a],
      petalCols: [0xff7b29, 0xffb74d, 0xffe066, 0xff5219],
      sparkleHexA: 0xff8c38,
      sparkleHexB: 0xffe478,
    },
    minimapBg: {
      land: 'rgba(204, 102, 58, 0.62)',
      water: 'rgba(255, 102, 26, 0.86)',
      road: 'rgba(130, 78, 66, 0.82)',
    },
    portals: [
      { x: 4.8, z: -8.6, targetZone: 'thunder_altar', label: '前往 雷雲祭壇', colorHex: 0xc084fc },
      { x: -6.8, z: 3.4, targetZone: 'emerald_lake', label: '返回 翡翠水境', colorHex: 0x38bdf8 },
    ],
    shrinePos: { x: 8.6, z: 1.8 },
    chestSpots: [
      [-8.2, -1.8],
      [11.4, -6.2],
      [-5.2, -23.5],
    ],
    // High-density RO Fire, Demon & Dragon canyon packs + Baphomet Elite + Detale MVP!
    monsters: [
      { x: -2.6, z: 1.6, mobId: 1101 },
      { x: 0.8, z: 1.1, mobId: 1385 },
      { x: 4.2, z: 1.6, mobId: 1101 },
      { x: 2.5, z: -1.0, mobId: 1366 },
      { x: -1.3, z: -2.2, mobId: 1385 },
      { x: 5.8, z: -2.2, mobId: 1283 },
      { x: -4.6, z: -3.2, mobId: 1366 },
      { x: 3.6, z: -4.4, mobId: 1098 },
      { x: -0.2, z: -4.8, mobId: 1283 },
      { x: 6.8, z: 0.4, mobId: 1101 },
      { x: -4.4, z: 2.6, mobId: 1385 },
      { x: 1.8, z: -3.1, mobId: 1098 },
      { x: 2.4, z: -12.8, mobId: 1039, elite: true },
    ],
    hasBoss: true,
    bossSpawn: { mobId: 1719, x: 0.2, z: -22.2 },
  },

  thunder_altar: {
    id: 'thunder_altar',
    name: '雷雲祭壇',
    subtitle: '星霆王座 · 暮紫遺跡石柱與死靈騎士 MVP',
    badgeText: 'Lv.28+ 冥淵王座',
    themeElement: 'thunder',
    liquidMode: 3,
    particleRise: true,
    heroSpawn: { x: 0.6, z: 5.2 },
    moodPrimaryLabel: '暮雷',
    moodAltLabel: '星夜',
    primaryPalette: {
      zenith: new THREE.Color(0x23174d),
      middle: new THREE.Color(0x6b46ab),
      horizon: new THREE.Color(0xd59bf6),
      cloudLit: new THREE.Color(0xe9d5ff),
      cloudShade: new THREE.Color(0x4c3282),
      sunColor: new THREE.Color(0xe8c2ff),
      keyColor: new THREE.Color(0xdfc7ff),
      fogColor: new THREE.Color(0x9b7bd4),
      bounceCool: new THREE.Color(0x5a489c),
      bounceWarm: new THREE.Color(0xb07cd6),
      sunDir: new THREE.Vector3(0.35, 0.34, -0.87).normalize(),
      keyDir: new THREE.Vector3(0.48, 0.72, 0.50).normalize(),
      fogDist: 146,
    },
    altPalette: {
      zenith: new THREE.Color(0x110b29),
      middle: new THREE.Color(0x3b2375),
      horizon: new THREE.Color(0x8b5cf6),
      cloudLit: new THREE.Color(0xc4b5fd),
      cloudShade: new THREE.Color(0x291a52),
      sunColor: new THREE.Color(0xc084fc),
      keyColor: new THREE.Color(0xc4b5fd),
      fogColor: new THREE.Color(0x63489e),
      bounceCool: new THREE.Color(0x3c2e78),
      bounceWarm: new THREE.Color(0x7e57c2),
      sunDir: new THREE.Vector3(0.38, 0.25, -0.89).normalize(),
      keyDir: new THREE.Vector3(0.50, 0.68, 0.53).normalize(),
      fogDist: 132,
    },
    ground: {
      gradTop: '#76689e',
      gradMid: '#685a91',
      gradBot: '#594c82',
      washes: ['#8c7db8', '#5b4d85', '#9d8ec9', '#675996', '#7e6fad'],
      cliffDark: '#413761',
      cliffLight: '#6e6294',
      bankDeep: '#a855f7',
      bankSand: '#514575',
      pebbles: ['#8e82b8', '#c4b5fd', '#5c4e85', '#dcd4f7'],
      tileColors: ['#d8d0f0', '#c5bae6', '#b5a8db'],
      tileStroke: '#4c3f73',
      roadBed: '#584b80',
      sealPrimary: '#e879f9',
      sealSecondary: '#67e8f9',
    },
    horizon: {
      nearCols: [0x584987, 0x68589c, 0x4b3d75],
      midCols: [0x6e5ca6, 0x7e6cb8, 0x5d4c91],
      farCols: [0x8875c2, 0x9986d1, 0x7764b0],
      islandCrystal: 0xe879f9,
      islandCanopyA: 0xc084fc,
      islandCanopyB: 0x67e8f9,
    },
    arch: {
      stoneLight: 0xded6f5,
      stoneMid: 0xb2a5d6,
      stoneAccent: 0x8678b0,
      woodLight: 0x8876ad,
      woodDark: 0x4e4070,
      goldTrim: 0xfacc15,
      crystalCore: 0xc084fc,
      crystalTip: 0xfaf5ff,
      runeHex: 0xe879f9,
      lampRgb: [0.84, 0.48, 1.0],
      sealHex: 0xe879f9,
    },
    vegetation: {
      treePrimary: [0xc084fc, 0xd8b4fe, 0xe9d5ff, 0xa855f7],
      treeSecondary: [0x818cf8, 0xa5b4fc, 0x67e8f9, 0xc4b5fd],
      trunkDark: 0x362c52,
      trunkLight: 0x524578,
      grassCols: [0x8b7cc2, 0xa393d9, 0x7364ab, 0x67e8f9],
      flowerCols: [0xf0abfc, 0x67e8f9, 0xfef08a, 0xffffff, 0xc4b5fd],
      petalCols: [0xe879f9, 0x67e8f9, 0xfef08a, 0xd8b4fe],
      sparkleHexA: 0xe879f9,
      sparkleHexB: 0x67f2ff,
    },
    minimapBg: {
      land: 'rgba(108, 92, 158, 0.62)',
      water: 'rgba(174, 88, 248, 0.78)',
      road: 'rgba(216, 206, 246, 0.8)',
    },
    portals: [
      { x: 5.8, z: 5.2, targetZone: 'southwind', label: '返回 南風高地', colorHex: 0x5eead4 },
      { x: -6.8, z: 5.2, targetZone: 'flame_canyon', label: '返回 烈焰赤谷', colorHex: 0xfb923c },
    ],
    shrinePos: { x: 8.8, z: 0.6 },
    chestSpots: [
      [-8.8, -0.6],
      [8.6, -7.8],
      [-5.2, -23.5],
    ],
    monsters: [
      { x: -3.6, z: 1.2, mobId: 1509 },
      { x: 4.6, z: 1.2, mobId: 1191 },
      { x: -4.8, z: -4.2, mobId: 1131 },
      { x: 5.4, z: -4.2, mobId: 20844 },
      { x: -6.2, z: -1.8, mobId: 1219 },
      { x: 6.4, z: -1.8, mobId: 1509 },
      { x: -3.2, z: -14.5, mobId: 1191 },
      { x: 3.2, z: -14.5, mobId: 1131 },
      { x: -2.6, z: -22.5, mobId: 20844 },
      { x: 2.4, z: -22.5, mobId: 1219 },
      { x: 0.0, z: -23.8, mobId: 1751, elite: true },
    ],
    hasBoss: true,
    bossSpawn: { mobId: 1373, x: 0.4, z: -3.2 },
  },
};
