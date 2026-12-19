import * as THREE from 'three';
import type { BiomeId, ElementType, ZoneDangerTier, ZoneId } from '../types';

export interface BiomeMoodPalette {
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

export interface BiomeTemplate {
  id: BiomeId;
  label: string;
  badgeColor: string;
  liquidMode: 0 | 1 | 2 | 3 | 4 | 5; // 0=emerald creek, 1=frost lagoon, 2=lava, 3=aether, 4=desert oasis, 5=glacier
  particleRise: boolean;
  moodPrimaryLabel: string;
  moodAltLabel: string;
  primaryPalette: BiomeMoodPalette;
  altPalette: BiomeMoodPalette;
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
    microColA: string;
    microColB: string;
    speckCols: [string, string, string, string];
  };
  horizon: {
    nearCols: [number, number, number];
    midCols: [number, number, number];
    farCols: [number, number, number];
    islandCrystal: number;
    islandCanopyA: number;
    islandCanopyB: number;
    peakCol: number;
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
}

export const BIOME_TEMPLATES: Record<BiomeId, BiomeTemplate> = {
  prairie: {
    id: 'prairie',
    label: '草原',
    badgeColor: '#4ade80',
    liquidMode: 0,
    particleRise: false,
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
      sunDir: new THREE.Vector3(0.42, 0.42, -0.8).normalize(),
      keyDir: new THREE.Vector3(0.55, 0.74, 0.38).normalize(),
      fogDist: 185,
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
      fogDist: 165,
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
      microColA: '#e4ffb8',
      microColB: '#58a964',
      speckCols: ['#ffb8d6', '#ffd9ea', '#fff6bd', '#baefff'],
    },
    horizon: {
      nearCols: [0x79c6a0, 0x8ad2ac, 0x70ba94],
      midCols: [0x8ebce4, 0x9ec8ed, 0x81afd8],
      farCols: [0xa6b5ec, 0xb6c3f2, 0x98a8e3],
      islandCrystal: 0x45dfed,
      islandCanopyA: 0xffb4d2,
      islandCanopyB: 0x82dc8a,
      peakCol: 0xf2f8ff,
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
      land: 'rgba(134, 214, 132, 0.58)',
      water: 'rgba(56, 206, 214, 0.72)',
      road: 'rgba(248, 236, 212, 0.78)',
    },
  },

  forest: {
    id: 'forest',
    label: '櫻林',
    badgeColor: '#f472b6',
    liquidMode: 0,
    particleRise: false,
    moodPrimaryLabel: '櫻嵐',
    moodAltLabel: '暮霧',
    primaryPalette: {
      zenith: new THREE.Color(0x4b93d6),
      middle: new THREE.Color(0xa6d8ff),
      horizon: new THREE.Color(0xffe6f2),
      cloudLit: new THREE.Color(0xfff5fa),
      cloudShade: new THREE.Color(0xc9b4dc),
      sunColor: new THREE.Color(0xffe8da),
      keyColor: new THREE.Color(0xffe3e8),
      fogColor: new THREE.Color(0xf7d8eb),
      bounceCool: new THREE.Color(0x889bd8),
      bounceWarm: new THREE.Color(0xb2e4b8),
      sunDir: new THREE.Vector3(0.35, 0.44, -0.82).normalize(),
      keyDir: new THREE.Vector3(0.52, 0.75, 0.4).normalize(),
      fogDist: 175,
    },
    altPalette: {
      zenith: new THREE.Color(0x3a2b6e),
      middle: new THREE.Color(0xb8669e),
      horizon: new THREE.Color(0xf7a8c2),
      cloudLit: new THREE.Color(0xffd4e4),
      cloudShade: new THREE.Color(0x7d589c),
      sunColor: new THREE.Color(0xffa4c0),
      keyColor: new THREE.Color(0xffb5cf),
      fogColor: new THREE.Color(0xdc99c2),
      bounceCool: new THREE.Color(0x6e5ea6),
      bounceWarm: new THREE.Color(0xd893af),
      sunDir: new THREE.Vector3(0.42, 0.25, -0.87).normalize(),
      keyDir: new THREE.Vector3(0.55, 0.65, 0.52).normalize(),
      fogDist: 155,
    },
    ground: {
      gradTop: '#8cd896',
      gradMid: '#7acc8e',
      gradBot: '#6bc28c',
      washes: ['#a4e69f', '#6eb887', '#f7c5dc', '#7cd49c', '#98dfa3'],
      cliffDark: '#9e8f9e',
      cliffLight: '#cbbec9',
      bankDeep: '#6bc7c2',
      bankSand: '#e8d8ca',
      pebbles: ['#e8d0dc', '#c7b8c4', '#b8ddd2', '#f2dce6'],
      tileColors: ['#f7e8ef', '#ebd8e2', '#e0ccd8'],
      tileStroke: '#8c6e80',
      roadBed: '#d9c6cf',
      sealPrimary: '#f472b6',
      sealSecondary: '#34d399',
      microColA: '#ffd4e9',
      microColB: '#3e8f61',
      speckCols: ['#ff9fc6', '#ffd6e9', '#bef264', '#a5f3fc'],
    },
    horizon: {
      nearCols: [0x6bb893, 0x7dc7a2, 0x5ea885],
      midCols: [0x88acd9, 0x99bae3, 0x779cc9],
      farCols: [0xb49ed9, 0xc2aee3, 0xa28cc7],
      islandCrystal: 0xf472b6,
      islandCanopyA: 0xffa6cf,
      islandCanopyB: 0xffdfed,
      peakCol: 0xffeef7,
    },
    arch: {
      stoneLight: 0xe6dbe2,
      stoneMid: 0xc9b9c4,
      stoneAccent: 0xa494a6,
      woodLight: 0xb57b5b,
      woodDark: 0x754a3c,
      goldTrim: 0xfbbf24,
      crystalCore: 0xf472b6,
      crystalTip: 0xfff5fa,
      runeHex: 0xf9a8d4,
      lampRgb: [0.98, 0.56, 0.78],
      sealHex: 0xf9a8d4,
    },
    vegetation: {
      treePrimary: [0xff9fc6, 0xffbcd9, 0xffdfed, 0xf472b6],
      treeSecondary: [0x6ee7b7, 0x86efac, 0x5eead4, 0xffcbe0],
      trunkDark: 0x6b4540,
      trunkLight: 0x8c5c50,
      grassCols: [0x6bd48a, 0x86e09e, 0x59bd7b, 0xa3ebaa],
      flowerCols: [0xff9fc6, 0xf472b6, 0xfff0f7, 0xfde047, 0xc4b5fd],
      petalCols: [0xff9fc6, 0xffbcd9, 0xffdfed, 0xf472b6],
      sparkleHexA: 0xf9a8d4,
      sparkleHexB: 0xa7f3d0,
    },
    minimapBg: {
      land: 'rgba(116, 198, 138, 0.62)',
      water: 'rgba(56, 189, 206, 0.76)',
      road: 'rgba(247, 224, 236, 0.78)',
    },
  },

  desert: {
    id: 'desert',
    label: '沙境',
    badgeColor: '#fbbf24',
    liquidMode: 4,
    particleRise: false,
    moodPrimaryLabel: '金陽',
    moodAltLabel: '沙暮',
    primaryPalette: {
      zenith: new THREE.Color(0x2a7cd4),
      middle: new THREE.Color(0x8ed1f5),
      horizon: new THREE.Color(0xfff1cc),
      cloudLit: new THREE.Color(0xfffaf0),
      cloudShade: new THREE.Color(0xdcc2a4),
      sunColor: new THREE.Color(0xffe6a3),
      keyColor: new THREE.Color(0xffdf9e),
      fogColor: new THREE.Color(0xfce7ba),
      bounceCool: new THREE.Color(0x9e92b8),
      bounceWarm: new THREE.Color(0xf5c882),
      sunDir: new THREE.Vector3(0.5, 0.5, -0.71).normalize(),
      keyDir: new THREE.Vector3(0.58, 0.78, 0.24).normalize(),
      fogDist: 185,
    },
    altPalette: {
      zenith: new THREE.Color(0x45225e),
      middle: new THREE.Color(0xc46874),
      horizon: new THREE.Color(0xffb470),
      cloudLit: new THREE.Color(0xffd2a8),
      cloudShade: new THREE.Color(0x7c4f7c),
      sunColor: new THREE.Color(0xffb066),
      keyColor: new THREE.Color(0xffb878),
      fogColor: new THREE.Color(0xe69f7e),
      bounceCool: new THREE.Color(0x6e4e7d),
      bounceWarm: new THREE.Color(0xd98f5c),
      sunDir: new THREE.Vector3(0.52, 0.24, -0.82).normalize(),
      keyDir: new THREE.Vector3(0.6, 0.65, 0.46).normalize(),
      fogDist: 162,
    },
    ground: {
      gradTop: '#f2cb8a',
      gradMid: '#eab974',
      gradBot: '#e0a862',
      washes: ['#f7d99e', '#d69754', '#fce6b6', '#cfa06b', '#ecc07a'],
      cliffDark: '#9e623d',
      cliffLight: '#cfa074',
      bankDeep: '#2dd4bf',
      bankSand: '#fef0c7',
      pebbles: ['#d6a874', '#b87d4b', '#edd0a4', '#9e6e4a'],
      tileColors: ['#f2dab6', '#e6c598', '#d9b282'],
      tileStroke: '#8f643c',
      roadBed: '#d6b084',
      sealPrimary: '#fbbf24',
      sealSecondary: '#2dd4bf',
      microColA: '#fef0c7',
      microColB: '#b87d48',
      speckCols: ['#fde68a', '#2dd4bf', '#fed7aa', '#ffffff'],
    },
    horizon: {
      nearCols: [0xd99e62, 0xe6ad73, 0xc78b50],
      midCols: [0xe3b888, 0xedc69a, 0xd1a475],
      farCols: [0xedcfad, 0xf5dcbe, 0xdcb995],
      islandCrystal: 0x2dd4bf,
      islandCanopyA: 0xfacc15,
      islandCanopyB: 0x84cc16,
      peakCol: 0xfff3d6,
    },
    arch: {
      stoneLight: 0xf2dec0,
      stoneMid: 0xd9b88c,
      stoneAccent: 0xb58e5e,
      woodLight: 0xb87b48,
      woodDark: 0x704626,
      goldTrim: 0xfbbf24,
      crystalCore: 0x14b8a6,
      crystalTip: 0xe6fffa,
      runeHex: 0xfbbf24,
      lampRgb: [1.0, 0.78, 0.34],
      sealHex: 0xfbbf24,
    },
    vegetation: {
      treePrimary: [0x84cc16, 0xa3e635, 0x65a30d, 0xbef264],
      treeSecondary: [0x4ade80, 0x86efac, 0xfacc15, 0xa3e635],
      trunkDark: 0x6e472b,
      trunkLight: 0x94623d,
      grassCols: [0xd9b664, 0xa3cc66, 0xc79e4a, 0xe6c875],
      flowerCols: [0xfde047, 0xfb923c, 0x2dd4bf, 0xffffff, 0xfecdd3],
      petalCols: [0xfef08a, 0xfde047, 0x99f6e4, 0xffffff],
      sparkleHexA: 0xfde047,
      sparkleHexB: 0x5eead4,
    },
    minimapBg: {
      land: 'rgba(232, 182, 110, 0.62)',
      water: 'rgba(45, 212, 191, 0.78)',
      road: 'rgba(246, 224, 184, 0.8)',
    },
  },

  water: {
    id: 'water',
    label: '水境',
    badgeColor: '#38bdf8',
    liquidMode: 1,
    particleRise: false,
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
      keyDir: new THREE.Vector3(-0.48, 0.78, 0.4).normalize(),
      fogDist: 175,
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
      sunDir: new THREE.Vector3(-0.42, 0.3, -0.85).normalize(),
      keyDir: new THREE.Vector3(-0.52, 0.7, 0.48).normalize(),
      fogDist: 155,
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
      microColA: '#ccfbf1',
      microColB: '#0d9488',
      speckCols: ['#a5f3fc', '#99f6e4', '#ffffff', '#bae6fd'],
    },
    horizon: {
      nearCols: [0x58c4c6, 0x6dd6d2, 0x4bb2b8],
      midCols: [0x6bb4e6, 0x82c5f0, 0x5aa2d6],
      farCols: [0x88a8f0, 0x9cb8f7, 0x7696e3],
      islandCrystal: 0x67f6ff,
      islandCanopyA: 0x99f6e4,
      islandCanopyB: 0x7dd3fc,
      peakCol: 0xf0ffff,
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
  },

  volcano: {
    id: 'volcano',
    label: '火山',
    badgeColor: '#fb923c',
    liquidMode: 2,
    particleRise: true,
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
      fogDist: 162,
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
      sunDir: new THREE.Vector3(0.48, 0.2, -0.85).normalize(),
      keyDir: new THREE.Vector3(0.56, 0.64, 0.52).normalize(),
      fogDist: 145,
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
      microColA: '#ff9d42',
      microColB: '#7c2d12',
      speckCols: ['#ffb74d', '#ff7043', '#ffe082', '#ff5722'],
    },
    horizon: {
      nearCols: [0xa6462d, 0xba5538, 0x8f3924],
      midCols: [0xc26346, 0xd47455, 0xad5339],
      farCols: [0xd98768, 0xe6987a, 0xc47558],
      islandCrystal: 0xff7b29,
      islandCanopyA: 0xfb923c,
      islandCanopyB: 0xfacc15,
      peakCol: 0xffb36b,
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
      lampRgb: [1.0, 0.5, 0.16],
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
  },

  snow: {
    id: 'snow',
    label: '冰原',
    badgeColor: '#bae6fd',
    liquidMode: 5,
    particleRise: false,
    moodPrimaryLabel: '粉雪',
    moodAltLabel: '極夜',
    primaryPalette: {
      zenith: new THREE.Color(0x3a82d6),
      middle: new THREE.Color(0xa6ddff),
      horizon: new THREE.Color(0xf5fbff),
      cloudLit: new THREE.Color(0xffffff),
      cloudShade: new THREE.Color(0xc4ddf5),
      sunColor: new THREE.Color(0xf2f9ff),
      keyColor: new THREE.Color(0xebf6ff),
      fogColor: new THREE.Color(0xdff2ff),
      bounceCool: new THREE.Color(0x88b4e6),
      bounceWarm: new THREE.Color(0xd6eeff),
      sunDir: new THREE.Vector3(-0.32, 0.44, -0.84).normalize(),
      keyDir: new THREE.Vector3(-0.42, 0.72, 0.55).normalize(),
      fogDist: 178,
    },
    altPalette: {
      zenith: new THREE.Color(0x11254f),
      middle: new THREE.Color(0x28649e),
      horizon: new THREE.Color(0x6ee7b7),
      cloudLit: new THREE.Color(0xcffafe),
      cloudShade: new THREE.Color(0x39588c),
      sunColor: new THREE.Color(0x93c5fd),
      keyColor: new THREE.Color(0xa5f3fc),
      fogColor: new THREE.Color(0x67b8d4),
      bounceCool: new THREE.Color(0x3c64a8),
      bounceWarm: new THREE.Color(0x67e8f9),
      sunDir: new THREE.Vector3(-0.38, 0.28, -0.88).normalize(),
      keyDir: new THREE.Vector3(-0.46, 0.68, 0.57).normalize(),
      fogDist: 156,
    },
    ground: {
      gradTop: '#eef7ff',
      gradMid: '#dceeff',
      gradBot: '#cde6fc',
      washes: ['#ffffff', '#bae6fd', '#e0f2fe', '#c7d2fe', '#e0e7ff'],
      cliffDark: '#7b9cb8',
      cliffLight: '#b9d4ea',
      bankDeep: '#38bdf8',
      bankSand: '#e0f7ff',
      pebbles: ['#ffffff', '#bae6fd', '#cbd5e1', '#e0f2fe'],
      tileColors: ['#f1f8ff', '#dcecfc', '#c9e1f8'],
      tileStroke: '#6488ad',
      roadBed: '#cfe4f7',
      sealPrimary: '#38bdf8',
      sealSecondary: '#a78bfa',
      microColA: '#ffffff',
      microColB: '#7dd3fc',
      speckCols: ['#ffffff', '#bae6fd', '#a5f3fc', '#e9d5ff'],
    },
    horizon: {
      nearCols: [0x9dc2e6, 0xb4d4f2, 0x8db2d6],
      midCols: [0x82acd9, 0x9ac0e8, 0x6f98c7],
      farCols: [0x8e9ce6, 0xa3b0f0, 0x7a88d4],
      islandCrystal: 0x67e8f9,
      islandCanopyA: 0xe0f2fe,
      islandCanopyB: 0x93c5fd,
      peakCol: 0xffffff,
    },
    arch: {
      stoneLight: 0xf1f7ff,
      stoneMid: 0xc2d8ed,
      stoneAccent: 0x91b0cc,
      woodLight: 0xa2887d,
      woodDark: 0x644f4c,
      goldTrim: 0x93c5fd,
      crystalCore: 0x38bdf8,
      crystalTip: 0xffffff,
      runeHex: 0xa5f3fc,
      lampRgb: [0.45, 0.88, 1.0],
      sealHex: 0x7dd3fc,
    },
    vegetation: {
      treePrimary: [0xe0f2fe, 0xffffff, 0xbae6fd, 0xcffafe],
      treeSecondary: [0x93c5fd, 0x67e8f9, 0xa5b4fc, 0xe0f2fe],
      trunkDark: 0x4f4a5c,
      trunkLight: 0x716c80,
      grassCols: [0xdbeafe, 0xbae6fd, 0x93c5fd, 0xf0f9ff],
      flowerCols: [0xffffff, 0x7dd3fc, 0xc4b5fd, 0xa5f3fc, 0xfef08a],
      petalCols: [0xffffff, 0xe0f2fe, 0xbae6fd, 0xf0f9ff],
      sparkleHexA: 0x7dd3fc,
      sparkleHexB: 0xffffff,
    },
    minimapBg: {
      land: 'rgba(210, 234, 255, 0.68)',
      water: 'rgba(56, 189, 248, 0.78)',
      road: 'rgba(255, 255, 255, 0.84)',
    },
  },

  cavern: {
    id: 'cavern',
    label: '晶洞',
    badgeColor: '#c084fc',
    liquidMode: 3,
    particleRise: true,
    moodPrimaryLabel: '晶光',
    moodAltLabel: '深淵',
    primaryPalette: {
      zenith: new THREE.Color(0x1b1940),
      middle: new THREE.Color(0x463d82),
      horizon: new THREE.Color(0x88b4d8),
      cloudLit: new THREE.Color(0xc4d4f7),
      cloudShade: new THREE.Color(0x3a3269),
      sunColor: new THREE.Color(0x99f6e4),
      keyColor: new THREE.Color(0xc4d7ff),
      fogColor: new THREE.Color(0x6c6ca8),
      bounceCool: new THREE.Color(0x48427d),
      bounceWarm: new THREE.Color(0x7099b8),
      sunDir: new THREE.Vector3(0.32, 0.36, -0.87).normalize(),
      keyDir: new THREE.Vector3(0.48, 0.7, 0.52).normalize(),
      fogDist: 148,
    },
    altPalette: {
      zenith: new THREE.Color(0x0d0b24),
      middle: new THREE.Color(0x281e59),
      horizon: new THREE.Color(0x7e22ce),
      cloudLit: new THREE.Color(0xd8b4fe),
      cloudShade: new THREE.Color(0x1c1540),
      sunColor: new THREE.Color(0xc084fc),
      keyColor: new THREE.Color(0xa78bfa),
      fogColor: new THREE.Color(0x4d3c7a),
      bounceCool: new THREE.Color(0x2e265c),
      bounceWarm: new THREE.Color(0x6b489c),
      sunDir: new THREE.Vector3(0.36, 0.24, -0.9).normalize(),
      keyDir: new THREE.Vector3(0.5, 0.65, 0.56).normalize(),
      fogDist: 134,
    },
    ground: {
      gradTop: '#565985',
      gradMid: '#484a75',
      gradBot: '#3a3b61',
      washes: ['#6a6d9e', '#36385e', '#5d7b9e', '#7b589c', '#4e5280'],
      cliffDark: '#262745',
      cliffLight: '#545785',
      bankDeep: '#22d3ee',
      bankSand: '#3f426b',
      pebbles: ['#6b6f9e', '#22d3ee', '#c084fc', '#4e5178'],
      tileColors: ['#7a7ea6', '#676b91', '#565a7d'],
      tileStroke: '#282a47',
      roadBed: '#464a70',
      sealPrimary: '#22d3ee',
      sealSecondary: '#e879f9',
      microColA: '#67e8f9',
      microColB: '#2d2f52',
      speckCols: ['#22d3ee', '#c084fc', '#fde047', '#f0abfc'],
    },
    horizon: {
      nearCols: [0x3d3f66, 0x4b4d78, 0x313254],
      midCols: [0x4c487a, 0x5d588f, 0x3e3a66],
      farCols: [0x5d548c, 0x6f65a3, 0x4c4478],
      islandCrystal: 0x22d3ee,
      islandCanopyA: 0xa78bfa,
      islandCanopyB: 0x5eead4,
      peakCol: 0x99f6e4,
    },
    arch: {
      stoneLight: 0x999dc2,
      stoneMid: 0x6c7096,
      stoneAccent: 0x4a4d70,
      woodLight: 0x6d6185,
      woodDark: 0x3d3452,
      goldTrim: 0x67e8f9,
      crystalCore: 0x22d3ee,
      crystalTip: 0xf0ffff,
      runeHex: 0xc084fc,
      lampRgb: [0.35, 0.9, 1.0],
      sealHex: 0x22d3ee,
    },
    vegetation: {
      treePrimary: [0xa78bfa, 0x67e8f9, 0xc4b5fd, 0x5eead4],
      treeSecondary: [0x818cf8, 0x22d3ee, 0xe879f9, 0x99f6e4],
      trunkDark: 0x2a2947,
      trunkLight: 0x43416b,
      grassCols: [0x5973a6, 0x5eead4, 0x7c68b8, 0x67e8f9],
      flowerCols: [0x67e8f9, 0xe879f9, 0xfef08a, 0x5eead4, 0xc4b5fd],
      petalCols: [0x22d3ee, 0xc084fc, 0x5eead4, 0xfef08a],
      sparkleHexA: 0x22d3ee,
      sparkleHexB: 0xe879f9,
    },
    minimapBg: {
      land: 'rgba(72, 74, 118, 0.72)',
      water: 'rgba(34, 211, 238, 0.8)',
      road: 'rgba(136, 142, 186, 0.8)',
    },
  },

  sanctum: {
    id: 'sanctum',
    label: '聖殿',
    badgeColor: '#e879f9',
    liquidMode: 3,
    particleRise: true,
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
      keyDir: new THREE.Vector3(0.48, 0.72, 0.5).normalize(),
      fogDist: 165,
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
      keyDir: new THREE.Vector3(0.5, 0.68, 0.53).normalize(),
      fogDist: 146,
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
      microColA: '#c4b5fd',
      microColB: '#4c1d95',
      speckCols: ['#e879f9', '#67e8f9', '#fef08a', '#c4b5fd'],
    },
    horizon: {
      nearCols: [0x584987, 0x68589c, 0x4b3d75],
      midCols: [0x6e5ca6, 0x7e6cb8, 0x5d4c91],
      farCols: [0x8875c2, 0x9986d1, 0x7764b0],
      islandCrystal: 0xe879f9,
      islandCanopyA: 0xc084fc,
      islandCanopyB: 0x67e8f9,
      peakCol: 0xd8b4fe,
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
  },
};

export interface WorldZoneMeta {
  id: ZoneId;
  mapCode: string;
  name: string;
  subtitle: string;
  regionTag: string;
  biome: BiomeId;
  themeElement: ElementType;
  minLv: number;
  maxLv: number;
  dangerTier: ZoneDangerTier;
  safeCamp: boolean;
  gridCol: number; // 0..6
  gridRow: number; // 0..5
  seed: number;
}

export const WORLD_GRID_COLS = 7;
export const WORLD_GRID_ROWS = 6;

export const WORLD_MAP_ZONES: readonly WorldZoneMeta[] = [
  // Row 0: Far North Frost / Abyss / God Sanctums (Lv.110..180)
  { id: 'frost_village', mapCode: 'xmas_fild01', name: '雪原前線營', subtitle: '北境雪堡安全據點・溫暖營火哨站', regionTag: '北境雪域', biome: 'snow', themeElement: 'water', minLv: 110, maxLv: 122, dangerTier: 'normal', safeCamp: true, gridCol: 0, gridRow: 0, seed: 1001 },
  { id: 'lutie_snowfield', mapCode: 'xmas_dun01', name: '姜餅雪原', subtitle: '極光粉雪松林・卡崙狼群徘徊處', regionTag: '北境雪域', biome: 'snow', themeElement: 'water', minLv: 115, maxLv: 128, dangerTier: 'normal', safeCamp: false, gridCol: 1, gridRow: 0, seed: 1002 },
  { id: 'toy_cavern', mapCode: 'xmas_dun02', name: '玩具夢魘深層', subtitle: '危險洞穴・咒怨玩偶潛伏地下', regionTag: '北境雪域', biome: 'cavern', themeElement: 'thunder', minLv: 125, maxLv: 140, dangerTier: 'dungeon', safeCamp: false, gridCol: 2, gridRow: 0, seed: 1003 },
  { id: 'thunder_altar', mapCode: 'thana_boss', name: '雷雲祭壇', subtitle: '星霆王座・暮紫遺跡石柱與死靈騎士', regionTag: '諸神聖域', biome: 'sanctum', themeElement: 'thunder', minLv: 135, maxLv: 155, dangerTier: 'mvp', safeCamp: false, gridCol: 3, gridRow: 0, seed: 1004 },
  { id: 'valkyrie_hall', mapCode: 'odin_tem03', name: '奧丁女武神殿', subtitle: 'MVP 禁區・巴基力蘭特克莉斯降臨', regionTag: '諸神聖域', biome: 'sanctum', themeElement: 'wind', minLv: 145, maxLv: 165, dangerTier: 'mvp', safeCamp: false, gridCol: 4, gridRow: 0, seed: 1005 },
  { id: 'niflheim_abyss', mapCode: 'nif_fild02', name: '尼芙菲姆冥淵', subtitle: '危險亡者禁地・幽冥騎士盤踞谷地', regionTag: '亡者冥域', biome: 'cavern', themeElement: 'thunder', minLv: 158, maxLv: 172, dangerTier: 'dungeon', safeCamp: false, gridCol: 5, gridRow: 0, seed: 1006 },
  { id: 'biolab_sanctum', mapCode: 'lhz_dun03', name: '禁忌實驗中樞', subtitle: '終極 MVP 聖殿・六大轉生英靈鎮守', regionTag: '終極秘境', biome: 'sanctum', themeElement: 'fire', minLv: 168, maxLv: 180, dangerTier: 'mvp', safeCamp: false, gridCol: 6, gridRow: 0, seed: 1007 },

  // Row 1: Northern Highlands & Sky Plateaus (Lv.76..160)
  { id: 'ice_cave_1', mapCode: 'ice_dun01', name: '霜凍冰穴一層', subtitle: '冰原裂谷外圍・結晶雪原與寒溪', regionTag: '北境雪域', biome: 'snow', themeElement: 'water', minLv: 85, maxLv: 98, dangerTier: 'normal', safeCamp: false, gridCol: 0, gridRow: 1, seed: 1101 },
  { id: 'ice_cave_deep', mapCode: 'ice_dun03', name: '深淵冰冠洞窟', subtitle: '危險冰穴・冰霜海龍王極寒領域', regionTag: '北境雪域', biome: 'cavern', themeElement: 'water', minLv: 98, maxLv: 114, dangerTier: 'dungeon', safeCamp: false, gridCol: 1, gridRow: 1, seed: 1102 },
  { id: 'juperos_ruins', mapCode: 'jupe_core', name: '朱比特古機廊', subtitle: '危險遺跡洞窟・古代魔導核心守衛', regionTag: '秀發茲谷', biome: 'cavern', themeElement: 'thunder', minLv: 88, maxLv: 104, dangerTier: 'dungeon', safeCamp: false, gridCol: 2, gridRow: 1, seed: 1103 },
  { id: 'juno_plateau', mapCode: 'yuno_fild06', name: '朱諾星辰高嶺', subtitle: '賢者之都近郊・晴朗浮空草原帶', regionTag: '秀發茲谷', biome: 'prairie', themeElement: 'wind', minLv: 76, maxLv: 90, dangerTier: 'normal', safeCamp: false, gridCol: 3, gridRow: 1, seed: 1104 },
  { id: 'glast_outskirts', mapCode: 'glast_01', name: '克雷斯特外郭', subtitle: '古王城邊境幽林・風蝕斷柱古道', regionTag: '古城遺址', biome: 'forest', themeElement: 'wind', minLv: 82, maxLv: 96, dangerTier: 'normal', safeCamp: false, gridCol: 4, gridRow: 1, seed: 1105 },
  { id: 'glast_chivalry', mapCode: 'gl_knt02', name: '古城騎士聖殿', subtitle: 'MVP 禁區・黑暗之王與魔神巴風特', regionTag: '古城遺址', biome: 'sanctum', themeElement: 'fire', minLv: 105, maxLv: 126, dangerTier: 'mvp', safeCamp: false, gridCol: 5, gridRow: 1, seed: 1106 },
  { id: 'thanatos_tower', mapCode: 'tha_t12', name: '達納托斯頂層', subtitle: 'MVP 高塔・絕望魔神與怨懟鎮守', regionTag: '諸神聖域', biome: 'sanctum', themeElement: 'thunder', minLv: 140, maxLv: 160, dangerTier: 'mvp', safeCamp: false, gridCol: 6, gridRow: 1, seed: 1107 },

  // Row 2: Flame Ridge & Magic Woods (Lv.54..116)
  { id: 'einbroch_mine', mapCode: 'ein_dun02', name: '艾音礦坑深道', subtitle: '危險地下礦坑・RSX 巨神機械迴廊', regionTag: '熔岩礦脈', biome: 'cavern', themeElement: 'fire', minLv: 68, maxLv: 82, dangerTier: 'dungeon', safeCamp: false, gridCol: 0, gridRow: 2, seed: 1201 },
  { id: 'thor_outskirts', mapCode: 've_fild03', name: '熔岩山麓坡', subtitle: '火山外圍碎岩帶・火星飛舞峽谷', regionTag: '熔岩礦脈', biome: 'volcano', themeElement: 'fire', minLv: 72, maxLv: 86, dangerTier: 'normal', safeCamp: false, gridCol: 1, gridRow: 2, seed: 1202 },
  { id: 'flame_canyon', mapCode: 'thor_v01', name: '烈焰赤谷', subtitle: '暖霞峽谷・紅岩熔岩溝與紅蓮魔龍', regionTag: '熔岩礦脈', biome: 'volcano', themeElement: 'fire', minLv: 62, maxLv: 78, dangerTier: 'mvp', safeCamp: false, gridCol: 2, gridRow: 2, seed: 1203 },
  { id: 'thor_volcano', mapCode: 'thor_v03', name: '托爾熔心窟', subtitle: 'MVP 火山深穴・炎魔軍團巢穴', regionTag: '熔岩礦脈', biome: 'volcano', themeElement: 'fire', minLv: 95, maxLv: 116, dangerTier: 'mvp', safeCamp: false, gridCol: 3, gridRow: 2, seed: 1204 },
  { id: 'geffen_woods', mapCode: 'gef_fild07', name: '吉芬魔法迷林', subtitle: '魔導之森・奇花異草與秘術微光', regionTag: '吉芬魔法', biome: 'forest', themeElement: 'wind', minLv: 54, maxLv: 68, dangerTier: 'normal', safeCamp: false, gridCol: 4, gridRow: 2, seed: 1205 },
  { id: 'geffen_tower', mapCode: 'gef_dun02', name: '吉芬地下鬼城', subtitle: '危險地下墓穴・巫妖與魔導古靈', regionTag: '吉芬魔法', biome: 'cavern', themeElement: 'thunder', minLv: 74, maxLv: 90, dangerTier: 'dungeon', safeCamp: false, gridCol: 5, gridRow: 2, seed: 1206 },
  { id: 'rachel_sanctum', mapCode: 'ra_san05', name: '拉赫女神聖域', subtitle: '危險聖殿禁區・神罰守護陣地', regionTag: '教國聖域', biome: 'sanctum', themeElement: 'wind', minLv: 90, maxLv: 108, dangerTier: 'dungeon', safeCamp: false, gridCol: 6, gridRow: 2, seed: 1207 },

  // Row 3: Central Seas & Eastern Sakura (Lv.20..68)
  { id: 'umbala_jungle', mapCode: 'um_fild02', name: '汶巴拉秘境', subtitle: '南洋雨林古藤道・奇異花靈聚落', regionTag: '東方諸島', biome: 'forest', themeElement: 'wind', minLv: 36, maxLv: 48, dangerTier: 'normal', safeCamp: false, gridCol: 0, gridRow: 3, seed: 1301 },
  { id: 'louyang_grove', mapCode: 'lou_fild01', name: '洛陽古剎櫻林', subtitle: '水墨古剎石道・漫天花瓣修行場', regionTag: '東方諸島', biome: 'forest', themeElement: 'wind', minLv: 42, maxLv: 55, dangerTier: 'normal', safeCamp: false, gridCol: 1, gridRow: 3, seed: 1302 },
  { id: 'emerald_lake', mapCode: 'iz_dun02', name: '翡翠水境', subtitle: '霜潮湖畔・淺水珊瑚湖與深淵水王', regionTag: '翡翠海域', biome: 'water', themeElement: 'water', minLv: 26, maxLv: 38, dangerTier: 'normal', safeCamp: false, gridCol: 2, gridRow: 3, seed: 1303 },
  { id: 'byalan_island', mapCode: 'iz_dun04', name: '海底神殿遺窟', subtitle: '危險水域秘窟・海神侍衛守護珊瑚堂', regionTag: '翡翠海域', biome: 'water', themeElement: 'water', minLv: 34, maxLv: 48, dangerTier: 'dungeon', safeCamp: false, gridCol: 3, gridRow: 3, seed: 1304 },
  { id: 'payon_cherry', mapCode: 'pay_fild08', name: '斐揚粉櫻林', subtitle: '東山櫻林秘道・落花與柔草古壇', regionTag: '斐揚山麓', biome: 'forest', themeElement: 'wind', minLv: 20, maxLv: 32, dangerTier: 'normal', safeCamp: false, gridCol: 4, gridRow: 3, seed: 1305 },
  { id: 'payon_cave', mapCode: 'pay_dun04', name: '斐揚九尾古洞', subtitle: 'MVP 洞穴・月夜貓與蒼炎鬼女巢穴', regionTag: '斐揚山麓', biome: 'cavern', themeElement: 'fire', minLv: 40, maxLv: 56, dangerTier: 'mvp', safeCamp: false, gridCol: 5, gridRow: 3, seed: 1306 },
  { id: 'amatsu_shrine', mapCode: 'ama_dun03', name: '天津櫻吹本殿', subtitle: '東方櫻之天守閣・元靈武士鎮守', regionTag: '東方諸島', biome: 'sanctum', themeElement: 'thunder', minLv: 52, maxLv: 68, dangerTier: 'normal', safeCamp: false, gridCol: 6, gridRow: 3, seed: 1307 },

  // Row 4: Southern Fields & Chapter 1 Heart (Lv.1..74)
  { id: 'prontera_west', mapCode: 'prt_fild05', name: '普隆德拉西坡', subtitle: '王都外圍翠綠牧場・新手獵魔原野', regionTag: '王都盧恩', biome: 'prairie', themeElement: 'wind', minLv: 8, maxLv: 16, dangerTier: 'normal', safeCamp: false, gridCol: 0, gridRow: 4, seed: 1401 },
  { id: 'southwind', mapCode: 'prt_fild08', name: '南風高地', subtitle: '第一章 220m 開放高地・村莊/營地/雙瀑/瞭望塔/王台', regionTag: '王都盧恩', biome: 'prairie', themeElement: 'wind', minLv: 1, maxLv: 12, dangerTier: 'normal', safeCamp: true, gridCol: 1, gridRow: 4, seed: 1402 },
  { id: 'prontera_north', mapCode: 'prt_fild01', name: '普隆德拉北森', subtitle: '微風密林小徑・大腳熊與毒蜂聚集地', regionTag: '王都盧恩', biome: 'forest', themeElement: 'wind', minLv: 14, maxLv: 24, dangerTier: 'normal', safeCamp: false, gridCol: 2, gridRow: 4, seed: 1403 },
  { id: 'alberta_bay', mapCode: 'alb_fild01', name: '艾爾貝塔海灣', subtitle: '港都蔚藍淺灘・珊瑚棧道與海風草坪', regionTag: '翡翠海域', biome: 'water', themeElement: 'water', minLv: 18, maxLv: 28, dangerTier: 'normal', safeCamp: false, gridCol: 3, gridRow: 4, seed: 1404 },
  { id: 'turtle_shore', mapCode: 'tur_dun01', name: '烏龜島珊瑚岸', subtitle: '碧藍離島淺岸・水靈龜與海潮結晶', regionTag: '龜島秘境', biome: 'water', themeElement: 'water', minLv: 44, maxLv: 58, dangerTier: 'normal', safeCamp: false, gridCol: 4, gridRow: 4, seed: 1405 },
  { id: 'turtle_palace', mapCode: 'tur_dun04', name: '烏龜島陽居殿', subtitle: 'MVP 古宮・烏龜將軍率五大忍龜守護', regionTag: '龜島秘境', biome: 'cavern', themeElement: 'water', minLv: 58, maxLv: 74, dangerTier: 'mvp', safeCamp: false, gridCol: 5, gridRow: 4, seed: 1406 },
  { id: 'izlude_arena', mapCode: 'iz_arena', name: '水星試煉諸島', subtitle: '蔚藍浮島水域・海皇靈獸練兵區', regionTag: '翡翠海域', biome: 'water', themeElement: 'water', minLv: 48, maxLv: 62, dangerTier: 'normal', safeCamp: false, gridCol: 6, gridRow: 4, seed: 1407 },

  // Row 5: Deep South Deserts & Pharaoh Tombs (Lv.12..145)
  { id: 'sograt_west', mapCode: 'moc_fild07', name: '蘇克拉特大漠', subtitle: '暖陽金沙丘陵・流砂遺跡與沙漠狼群', regionTag: '夢羅克荒漠', biome: 'desert', themeElement: 'fire', minLv: 12, maxLv: 22, dangerTier: 'normal', safeCamp: false, gridCol: 0, gridRow: 5, seed: 1501 },
  { id: 'morroc_oasis', mapCode: 'moc_fild12', name: '夢羅克綠洲驛', subtitle: '大漠翡翠綠洲・旅人營火休憩據點', regionTag: '夢羅克荒漠', biome: 'desert', themeElement: 'water', minLv: 16, maxLv: 28, dangerTier: 'normal', safeCamp: true, gridCol: 1, gridRow: 5, seed: 1502 },
  { id: 'ant_hell', mapCode: 'anthell02', name: '蟻地獄深蟲穴', subtitle: '危險地下蟲穴・蟻后瑪雅深沙王座', regionTag: '夢羅克荒漠', biome: 'cavern', themeElement: 'fire', minLv: 24, maxLv: 36, dangerTier: 'dungeon', safeCamp: false, gridCol: 2, gridRow: 5, seed: 1503 },
  { id: 'sphinx_tomb', mapCode: 'in_sphinx5', name: '史芬克斯王陵', subtitle: 'MVP 金字塔窟・俄塞里斯與美杜莎祭堂', regionTag: '夢羅克荒漠', biome: 'cavern', themeElement: 'thunder', minLv: 46, maxLv: 62, dangerTier: 'mvp', safeCamp: false, gridCol: 3, gridRow: 5, seed: 1504 },
  { id: 'pyramid_deep', mapCode: 'moc_pryd06', name: '冥神金字塔殿', subtitle: 'MVP 禁區・古埃及王與法老王降臨', regionTag: '夢羅克荒漠', biome: 'sanctum', themeElement: 'thunder', minLv: 65, maxLv: 82, dangerTier: 'mvp', safeCamp: false, gridCol: 4, gridRow: 5, seed: 1505 },
  { id: 'veins_canyon', mapCode: 've_fild07', name: '菲音斯赤砂谷', subtitle: '灼熱砂岩高台・日落沙漠冒險地帶', regionTag: '教國聖域', biome: 'desert', themeElement: 'fire', minLv: 78, maxLv: 94, dangerTier: 'normal', safeCamp: false, gridCol: 5, gridRow: 5, seed: 1506 },
  { id: 'morroc_crack', mapCode: 'moc_fild22', name: '次元裂隙深淵', subtitle: 'MVP 次元禁域・魔王裂隙焚燒邊界', regionTag: '終極秘境', biome: 'volcano', themeElement: 'fire', minLv: 120, maxLv: 145, dangerTier: 'mvp', safeCamp: false, gridCol: 6, gridRow: 5, seed: 1507 },
];

export const WORLD_ZONES_BY_ID: Record<ZoneId, WorldZoneMeta> = Object.fromEntries(
  WORLD_MAP_ZONES.map((z) => [z.id, z]),
);

const BY_GRID_KEY = new Map<string, WorldZoneMeta>();
for (const z of WORLD_MAP_ZONES) {
  BY_GRID_KEY.set(`${z.gridCol},${z.gridRow}`, z);
}

export function getZoneMeta(zoneId: ZoneId): WorldZoneMeta {
  return WORLD_ZONES_BY_ID[zoneId] ?? WORLD_ZONES_BY_ID.southwind;
}

export function getZoneByGrid(col: number, row: number): WorldZoneMeta | null {
  return BY_GRID_KEY.get(`${col},${row}`) ?? null;
}

export function getZoneNeighbors(zoneId: ZoneId): Array<{ dir: 'N' | 'S' | 'W' | 'E'; zone: WorldZoneMeta }> {
  const cur = getZoneMeta(zoneId);
  const dirs: Array<{ dir: 'N' | 'S' | 'W' | 'E'; dc: number; dr: number }> = [
    { dir: 'N', dc: 0, dr: -1 },
    { dir: 'S', dc: 0, dr: 1 },
    { dir: 'W', dc: -1, dr: 0 },
    { dir: 'E', dc: 1, dr: 0 },
  ];
  const out: Array<{ dir: 'N' | 'S' | 'W' | 'E'; zone: WorldZoneMeta }> = [];
  for (const d of dirs) {
    const nb = getZoneByGrid(cur.gridCol + d.dc, cur.gridRow + d.dr);
    if (nb) out.push({ dir: d.dir, zone: nb });
  }
  return out;
}

export function isZoneUnlockedInOfficialMode(
  zoneId: ZoneId,
  heroLevel: number,
  visitedZones: readonly string[],
): boolean {
  const meta = getZoneMeta(zoneId);
  if (zoneId === 'southwind' || visitedZones.includes(zoneId)) return true;
  // Adjacent to any visited zone AND within comfortable exploration margin
  const visitedSet = new Set(visitedZones);
  const isAdjacentToVisited = getZoneNeighbors(zoneId).some((n) => visitedSet.has(n.zone.id));
  if (isAdjacentToVisited && heroLevel + 8 >= meta.minLv) return true;
  return heroLevel >= meta.minLv;
}
