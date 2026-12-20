import * as THREE from 'three';
import { getWalkableHeight } from '../world/TerrainHeightmap';

const _col0 = new THREE.Color();
const _col1 = new THREE.Color();

function lerpColor(hexA: number, hexB: number, t: number): [number, number, number] {
  _col0.setHex(hexA, THREE.SRGBColorSpace);
  _col1.setHex(hexB, THREE.SRGBColorSpace);
  _col0.lerp(_col1, t);
  return [_col0.r, _col0.g, _col0.b];
}

export class Stream3D {
  public readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly shadeAttr: THREE.BufferAttribute;
  private readonly cap: number;
  private count = 0;

  constructor(scene: THREE.Scene, additive: boolean, cap = 36000, order = 6) {
    this.cap = cap;
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.shadeAttr = new THREE.BufferAttribute(new Float32Array(cap * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('shade', this.shadeAttr);
    this.geo.setDrawRange(0, 0);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 shade;
        varying vec4 vShade;
        void main() {
          vShade = shade;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec4 vShade;
        void main() {
          gl_FragColor = vShade;
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.name = additive ? 'Stream3DAdditive' : 'Stream3DNormal';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  public v(x: number, y: number, z: number, r: number, g: number, b: number, a: number): void {
    const i = this.count;
    if (i >= this.cap) return;
    this.posAttr.setXYZ(i, x, y, z);
    this.shadeAttr.setXYZW(i, r, g, b, a);
    this.count++;
  }

  public tri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    colA: [number, number, number],
    alA: number,
    colC: [number, number, number] = colA,
    alC: number = alA,
  ): void {
    if (this.count + 3 > this.cap) return;
    this.v(a[0], a[1], a[2], colA[0], colA[1], colA[2], alA);
    this.v(b[0], b[1], b[2], colA[0], colA[1], colA[2], alA);
    this.v(c[0], c[1], c[2], colC[0], colC[1], colC[2], alC);
  }

  public quad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    colAB: [number, number, number],
    alAB: number,
    colCD: [number, number, number] = colAB,
    alCD: number = alAB,
  ): void {
    if (this.count + 6 > this.cap) return;
    this.v(a[0], a[1], a[2], colAB[0], colAB[1], colAB[2], alAB);
    this.v(b[0], b[1], b[2], colAB[0], colAB[1], colAB[2], alAB);
    this.v(c[0], c[1], c[2], colCD[0], colCD[1], colCD[2], alCD);
    this.v(c[0], c[1], c[2], colCD[0], colCD[1], colCD[2], alCD);
    this.v(d[0], d[1], d[2], colCD[0], colCD[1], colCD[2], alCD);
    this.v(a[0], a[1], a[2], colAB[0], colAB[1], colAB[2], alAB);
  }

  /** Feathered multi-layer 3D tilted crescent sword slash ribbon */
  public slashArc3D(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    width: number,
    startAng: number,
    sweepAng: number,
    tiltX: number,
    tiltZ: number,
    innerHex: number,
    outerHex: number,
    alpha: number,
    steps = 26,
  ): void {
    const outerCol = lerpColor(outerHex, innerHex, 0.22);
    const coreCol = lerpColor(innerHex, 0xffffff, 0.65);
    const trailCol = lerpColor(outerHex, innerHex, 0.08);
    let prevOut: [number, number, number] = [0, 0, 0];
    let prevMid: [number, number, number] = [0, 0, 0];
    let prevIn: [number, number, number] = [0, 0, 0];
    let prevAlpha = 0;

    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const taper = Math.sin(k * Math.PI);
      const leadBias = Math.pow(k, 0.68); // Brighter near leading blade tip
      const a = startAng + k * sweepAng;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const lxOut = ca * radius;
      const lzOut = sa * radius;
      const wCur = width * (0.20 + 0.80 * taper);
      const lxMid = ca * Math.max(0.28, radius - wCur * 0.24);
      const lzMid = sa * Math.max(0.28, radius - wCur * 0.24);
      const lxIn = ca * Math.max(0.20, radius - wCur);
      const lzIn = sa * Math.max(0.20, radius - wCur);

      const yOut = cy + lxOut * tiltX + lzOut * tiltZ;
      const yMid = cy + lxMid * tiltX + lzMid * tiltZ;
      const yIn = cy + lxIn * tiltX + lzIn * tiltZ;

      const curOut: [number, number, number] = [cx + lxOut, yOut, cz + lzOut];
      const curMid: [number, number, number] = [cx + lxMid, yMid, cz + lzMid];
      const curIn: [number, number, number] = [cx + lxIn, yIn, cz + lzIn];
      const curAlpha = alpha * taper * (0.42 + 0.58 * leadBias);

      if (i > 0) {
        const segA = (prevAlpha + curAlpha) * 0.5;
        // Thin luminous white-tinted blade spine
        this.quad(prevOut, curOut, curMid, prevMid, coreCol, segA * 0.92, outerCol, segA * 0.65);
        // Wide feathered translucent trail fading smoothly to 0
        this.quad(prevMid, curMid, curIn, prevIn, outerCol, segA * 0.52, trailCol, 0.0);
      }
      prevOut = curOut;
      prevMid = curMid;
      prevIn = curIn;
      prevAlpha = curAlpha;
    }
  }

  /** Feathered double-bevel terrain-conforming 3D energy ring (soft outer/inner fade + bright core ridge) */
  public groundRing3D(
    cx: number,
    cz: number,
    radius: number,
    width: number,
    hex: number,
    alpha: number,
    yOffset = 0.08,
    startAng = 0,
    sweepAng = Math.PI * 2,
    steps = 30,
  ): void {
    if (radius <= 0.04 || width <= 0.005 || alpha <= 0.004) return;
    const edgeCol = lerpColor(hex, hex, 0);
    const coreCol = lerpColor(hex, 0xffffff, 0.36);
    const rOut = radius + width * 0.55;
    const rMid = radius;
    const rIn = Math.max(0.03, radius - width * 0.55);
    const taperEnds = Math.abs(sweepAng) < Math.PI * 1.98;
    let prevOut: [number, number, number] = [0, 0, 0];
    let prevMid: [number, number, number] = [0, 0, 0];
    let prevIn: [number, number, number] = [0, 0, 0];
    let prevA = 0;

    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const a = startAng + k * sweepAng;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ox = cx + ca * rOut;
      const oz = cz + sa * rOut;
      const mx = cx + ca * rMid;
      const mz = cz + sa * rMid;
      const ix = cx + ca * rIn;
      const iz = cz + sa * rIn;
      const curOut: [number, number, number] = [ox, getWalkableHeight(ox, oz) + yOffset, oz];
      const curMid: [number, number, number] = [mx, getWalkableHeight(mx, mz) + yOffset + 0.008, mz];
      const curIn: [number, number, number] = [ix, getWalkableHeight(ix, iz) + yOffset, iz];
      const curA = taperEnds ? alpha * Math.sin(k * Math.PI) : alpha;
      if (i > 0) {
        const segA = (prevA + curA) * 0.5;
        this.quad(prevOut, curOut, curMid, prevMid, edgeCol, 0, coreCol, segA);
        this.quad(prevMid, curMid, curIn, prevIn, coreCol, segA, edgeCol, 0);
      }
      prevOut = curOut;
      prevMid = curMid;
      prevIn = curIn;
      prevA = curA;
    }
  }

  /** Terrain-conforming feathered radial glow pad (smooth center-to-rim falloff, no harsh pizza edge) */
  public groundDisc3D(
    cx: number,
    cz: number,
    radius: number,
    hex: number,
    alpha: number,
    yOffset = 0.06,
    steps = 26,
  ): void {
    if (radius <= 0.04 || alpha <= 0.004) return;
    const innerCol = lerpColor(hex, 0xffffff, 0.25);
    const outerCol = lerpColor(hex, hex, 0);
    const cy = getWalkableHeight(cx, cz) + yOffset;
    const center: [number, number, number] = [cx, cy + 0.008, cz];
    const rInner = radius * 0.58;
    let prevIn: [number, number, number] = [0, 0, 0];
    let prevOut: [number, number, number] = [0, 0, 0];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ix = cx + ca * rInner;
      const iz = cz + sa * rInner;
      const ox = cx + ca * radius;
      const oz = cz + sa * radius;
      const curIn: [number, number, number] = [ix, getWalkableHeight(ix, iz) + yOffset + 0.004, iz];
      const curOut: [number, number, number] = [ox, getWalkableHeight(ox, oz) + yOffset, oz];
      if (i > 0) {
        this.tri(center, prevIn, curIn, innerCol, alpha * 0.78, outerCol, alpha * 0.56);
        this.quad(prevIn, curIn, curOut, prevOut, outerCol, alpha * 0.56, outerCol, 0);
      }
      prevIn = curIn;
      prevOut = curOut;
    }
  }

  /** Helper: tapered diamond spear/petal blade lying flat on terrain */
  private groundDiamond(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    halfW: number,
    yOffset: number,
    colCore: [number, number, number],
    colEdge: [number, number, number],
    alpha: number,
    peakT = 0.42,
  ): void {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const px = (-dz / len) * halfW;
    const pz = (dx / len) * halfW;
    const mx = ax + dx * peakT;
    const mz = az + dz * peakT;
    const ay = getWalkableHeight(ax, az) + yOffset;
    const by = getWalkableHeight(bx, bz) + yOffset;
    const my = getWalkableHeight(mx, mz) + yOffset + 0.01;
    const pA: [number, number, number] = [ax, ay, az];
    const pB: [number, number, number] = [bx, by, bz];
    const pL: [number, number, number] = [mx + px, my, mz + pz];
    const pR: [number, number, number] = [mx - px, my, mz - pz];
    this.tri(pA, pL, pB, colCore, alpha, colEdge, alpha * 0.45);
    this.tri(pA, pB, pR, colCore, alpha, colEdge, alpha * 0.45);
  }

  /** Helper: tapered feathered bar lying flat on terrain */
  private groundFeatheredBar(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    halfW: number,
    yOffset: number,
    colCore: [number, number, number],
    colEdge: [number, number, number],
    alpha: number,
  ): void {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const px = (-dz / len) * halfW;
    const pz = (dx / len) * halfW;
    const ay = getWalkableHeight(ax, az) + yOffset;
    const by = getWalkableHeight(bx, bz) + yOffset;
    this.quad(
      [ax - px, ay, az - pz],
      [ax, ay + 0.008, az],
      [bx, by + 0.008, bz],
      [bx - px, by, bz - pz],
      colEdge,
      0,
      colCore,
      alpha,
    );
    this.quad(
      [ax, ay + 0.008, az],
      [ax + px, ay, az + pz],
      [bx + px, by, bz + pz],
      [bx, by + 0.008, bz],
      colCore,
      alpha,
      colEdge,
      0,
    );
  }

  /** Multi-layer Sacred Mandala / Lotus Seal (feathered rings, petal arcs, diamond spokes, zero draw calls added) */
  public magicCircle3D(
    cx: number,
    cz: number,
    radius: number,
    outerHex: number,
    innerHex: number,
    alpha: number,
    spin: number,
    yOffset = 0.09,
    starPoints = 6,
  ): void {
    if (radius <= 0.25 || alpha <= 0.01) return;
    const colOut = lerpColor(outerHex, 0xffffff, 0.28);
    const colOutEdge = lerpColor(outerHex, outerHex, 0);
    const colIn = lerpColor(innerHex, 0xffffff, 0.45);
    const colInEdge = lerpColor(innerHex, innerHex, 0);

    // Outer segmented feathered arcs + bright bevel inner seal
    const arcCount = Math.max(4, starPoints);
    const arcSpan = ((Math.PI * 2) / arcCount) * 0.72;
    for (let i = 0; i < arcCount; i++) {
      const a0 = spin * 0.55 + (i / arcCount) * Math.PI * 2;
      this.groundRing3D(cx, cz, radius, Math.max(0.18, radius * 0.085), outerHex, alpha * 0.94, yOffset, a0, arcSpan, 8);
    }
    this.groundRing3D(cx, cz, radius * 0.84, Math.max(0.11, radius * 0.044), innerHex, alpha * 0.82, yOffset + 0.012, 0, Math.PI * 2, 28);
    this.groundRing3D(cx, cz, radius * 0.42, Math.max(0.09, radius * 0.036), outerHex, alpha * 0.72, yOffset + 0.015, 0, Math.PI * 2, 20);
    this.groundDisc3D(cx, cz, radius * 0.46, innerHex, alpha * 0.28, yOffset, 18);

    // Feathered star polygon (6-point hexagram or 8-point lotus mandala)
    const starR = radius * 0.83;
    const barW = Math.max(0.055, radius * 0.032);
    const halfStep = starPoints === 8 ? 3 : 2;
    for (let i = 0; i < starPoints; i++) {
      const a0 = spin + (i / starPoints) * Math.PI * 2;
      const a1 = spin + ((i + halfStep) / starPoints) * Math.PI * 2;
      this.groundFeatheredBar(
        cx + Math.cos(a0) * starR,
        cz + Math.sin(a0) * starR,
        cx + Math.cos(a1) * starR,
        cz + Math.sin(a1) * starR,
        barW,
        yOffset + 0.02,
        colIn,
        colInEdge,
        alpha * 0.9,
      );
    }

    // Radiating diamond lotus petals around rim
    for (let i = 0; i < starPoints; i++) {
      const a = -spin * 0.65 + (i / starPoints) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      this.groundDiamond(
        cx + ca * radius * 0.78,
        cz + sa * radius * 0.78,
        cx + ca * radius * 1.12,
        cz + sa * radius * 1.12,
        radius * 0.11,
        yOffset + 0.025,
        colOut,
        colOutEdge,
        alpha * 0.9,
        0.38,
      );
      // Secondary micro-node ticks
      const ab = a + Math.PI / starPoints;
      this.groundDiamond(
        cx + Math.cos(ab) * radius * 0.84,
        cz + Math.sin(ab) * radius * 0.84,
        cx + Math.cos(ab) * radius * 1.0,
        cz + Math.sin(ab) * radius * 1.0,
        radius * 0.055,
        yOffset + 0.022,
        colIn,
        colInEdge,
        alpha * 0.72,
        0.5,
      );
    }
  }

  /** Ornate segmented role/prop halo replacing ugly solid rings underfoot */
  public roleAura3D(
    cx: number,
    cz: number,
    radius: number,
    hex: number,
    accentHex: number,
    spin: number,
    alpha: number,
    style: 'hero' | 'ally' | 'npc' | 'elite' | 'chest' | 'crystal' | 'auto' | 'portal',
    yOffset = 0.065,
  ): void {
    if (radius <= 0.1 || alpha <= 0.006) return;
    const core = lerpColor(hex, 0xffffff, 0.42);
    const edge = lerpColor(hex, hex, 0);
    const accCore = lerpColor(accentHex, 0xffffff, 0.35);
    const accEdge = lerpColor(accentHex, accentHex, 0);

    if (style === 'hero') {
      // 4 sleek cardinal compass arcs + 4 glowing diamond points (clean, unmistakable Hero emblem)
      for (let i = 0; i < 4; i++) {
        const a = spin + i * Math.PI * 0.5;
        this.groundRing3D(cx, cz, radius, 0.22, hex, alpha * 0.88, yOffset, a + 0.24, Math.PI * 0.5 - 0.48, 8);
        this.groundDiamond(
          cx + Math.cos(a) * (radius * 0.74),
          cz + Math.sin(a) * (radius * 0.74),
          cx + Math.cos(a) * (radius * 1.24),
          cz + Math.sin(a) * (radius * 1.24),
          radius * 0.14,
          yOffset + 0.015,
          accCore,
          accEdge,
          alpha * 0.96,
          0.42,
        );
      }
      this.groundDisc3D(cx, cz, radius * 0.82, hex, alpha * 0.14, yOffset - 0.01, 16);
      return;
    }

    if (style === 'ally') {
      // Delicate 3-wing triad crest
      for (let i = 0; i < 3; i++) {
        const a = spin + (i / 3) * Math.PI * 2;
        this.groundRing3D(cx, cz, radius, 0.16, hex, alpha * 0.78, yOffset, a + 0.28, (Math.PI * 2) / 3 - 0.56, 7);
        this.groundDiamond(
          cx + Math.cos(a) * (radius * 0.8),
          cz + Math.sin(a) * (radius * 0.8),
          cx + Math.cos(a) * (radius * 1.18),
          cz + Math.sin(a) * (radius * 1.18),
          radius * 0.12,
          yOffset + 0.012,
          core,
          edge,
          alpha * 0.85,
          0.45,
        );
      }
      return;
    }

    if (style === 'elite') {
      // Crowned sunburst octagon w/ sharp outer flares
      for (let i = 0; i < 8; i++) {
        const a = spin + (i / 8) * Math.PI * 2;
        const isMajor = i % 2 === 0;
        this.groundDiamond(
          cx + Math.cos(a) * (radius * (isMajor ? 0.68 : 0.82)),
          cz + Math.sin(a) * (radius * (isMajor ? 0.68 : 0.82)),
          cx + Math.cos(a) * (radius * (isMajor ? 1.28 : 1.06)),
          cz + Math.sin(a) * (radius * (isMajor ? 1.28 : 1.06)),
          radius * (isMajor ? 0.16 : 0.09),
          yOffset + 0.015,
          isMajor ? accCore : core,
          isMajor ? accEdge : edge,
          alpha * (isMajor ? 0.96 : 0.74),
          0.35,
        );
      }
      this.groundRing3D(cx, cz, radius * 0.86, 0.18, hex, alpha * 0.72, yOffset, 0, Math.PI * 2, 24);
      this.groundDisc3D(cx, cz, radius * 0.78, hex, alpha * 0.18, yOffset - 0.01, 16);
      return;
    }

    if (style === 'npc') {
      // Gentle warm 6-petal lotus badge
      for (let i = 0; i < 6; i++) {
        const a = spin + (i / 6) * Math.PI * 2;
        this.groundDiamond(
          cx + Math.cos(a) * (radius * 0.76),
          cz + Math.sin(a) * (radius * 0.76),
          cx + Math.cos(a) * (radius * 1.12),
          cz + Math.sin(a) * (radius * 1.12),
          radius * 0.11,
          yOffset + 0.01,
          core,
          edge,
          alpha * 0.82,
          0.48,
        );
      }
      this.groundRing3D(cx, cz, radius * 0.86, 0.14, hex, alpha * 0.62, yOffset, 0, Math.PI * 2, 20);
      return;
    }

    if (style === 'chest' || style === 'portal') {
      // 4-point royal glint star + twin swirling crescent arcs
      const count = style === 'portal' ? 6 : 4;
      const span = ((Math.PI * 2) / count) * 0.62;
      for (let i = 0; i < count; i++) {
        const a = spin + (i / count) * Math.PI * 2;
        this.groundRing3D(cx, cz, radius, style === 'portal' ? 0.24 : 0.18, hex, alpha * 0.9, yOffset, a, span, 8);
        this.groundDiamond(
          cx + Math.cos(a) * (radius * 0.7),
          cz + Math.sin(a) * (radius * 0.7),
          cx + Math.cos(a) * (radius * 1.28),
          cz + Math.sin(a) * (radius * 1.28),
          radius * 0.13,
          yOffset + 0.02,
          accCore,
          accEdge,
          alpha * 0.96,
          0.4,
        );
      }
      this.groundDisc3D(cx, cz, radius * 0.68, accentHex, alpha * 0.22, yOffset - 0.01, 16);
      return;
    }

    if (style === 'crystal') {
      // Hexagonal carved rune socket
      for (let i = 0; i < 6; i++) {
        const a0 = spin + (i / 6) * Math.PI * 2;
        const a1 = spin + ((i + 1) / 6) * Math.PI * 2;
        this.groundFeatheredBar(
          cx + Math.cos(a0) * radius,
          cz + Math.sin(a0) * radius,
          cx + Math.cos(a1) * radius,
          cz + Math.sin(a1) * radius,
          0.11,
          yOffset + 0.01,
          core,
          edge,
          alpha * 0.92,
        );
        this.groundDiamond(
          cx + Math.cos(a0) * (radius * 0.85),
          cz + Math.sin(a0) * (radius * 0.85),
          cx + Math.cos(a0) * (radius * 1.26),
          cz + Math.sin(a0) * (radius * 1.26),
          0.12,
          yOffset + 0.016,
          accCore,
          accEdge,
          alpha * 0.88,
          0.45,
        );
      }
      this.groundDisc3D(cx, cz, radius * 0.72, hex, alpha * 0.18, yOffset - 0.01, 14);
      return;
    }

    // 'auto' — clean tactical dashed compass brackets
    for (let i = 0; i < 8; i++) {
      const a = spin * 0.18 + (i / 8) * Math.PI * 2;
      this.groundRing3D(cx, cz, radius, 0.2, hex, alpha * 0.65, yOffset, a, Math.PI / 8, 5);
      if (i % 2 === 0) {
        this.groundDiamond(
          cx + Math.cos(a) * (radius - 0.35),
          cz + Math.sin(a) * (radius - 0.35),
          cx + Math.cos(a) * (radius + 0.52),
          cz + Math.sin(a) * (radius + 0.52),
          0.16,
          yOffset + 0.01,
          accCore,
          accEdge,
          alpha * 0.78,
          0.42,
        );
      }
    }
  }

  /** Ornate expanding shockwave burst with feathered ridge + trailing curved flare crescents + cardinal spikes */
  public shockwaveBurst3D(
    cx: number,
    cz: number,
    radius: number,
    width: number,
    hex: number,
    alpha: number,
    spin = 0,
    yOffset = 0.11,
  ): void {
    if (radius <= 0.12 || alpha <= 0.01) return;
    const core = lerpColor(hex, 0xffffff, 0.52);
    const edge = lerpColor(hex, hex, 0);
    const segs = radius > 4.5 ? 6 : 4;
    const span = ((Math.PI * 2) / segs) * 0.78;
    for (let i = 0; i < segs; i++) {
      const a = spin + (i / segs) * Math.PI * 2;
      this.groundRing3D(cx, cz, radius, Math.max(0.24, width * 1.4), hex, alpha * 0.94, yOffset, a, span, 7);
      // Trailing inward flare ribbon
      this.groundRing3D(
        cx,
        cz,
        Math.max(0.15, radius - width * 0.85),
        Math.max(0.18, width * 0.9),
        hex,
        alpha * 0.42,
        yOffset - 0.01,
        a + 0.18,
        span * 0.65,
        5,
      );
      // Radiating pointed spark diamond
      const tipR = radius + width * 1.1;
      const baseR = Math.max(0.08, radius - width * 0.8);
      this.groundDiamond(
        cx + Math.cos(a) * baseR,
        cz + Math.sin(a) * baseR,
        cx + Math.cos(a) * tipR,
        cz + Math.sin(a) * tipR,
        Math.max(0.1, width * 0.34),
        yOffset + 0.016,
        core,
        edge,
        alpha * 0.9,
        0.36,
      );
    }
  }

  /** Distinct silhouette elemental sigil for Boss AoEs, Elites, Fields & Windups */
  public elementalSigil3D(
    cx: number,
    cz: number,
    radius: number,
    elem: string,
    hex: number,
    coreHex: number,
    alpha: number,
    progress: number,
    spin: number,
    yOffset = 0.075,
  ): void {
    if (radius <= 0.15 || alpha <= 0.01) return;
    const prog = Math.max(0, Math.min(1, progress));
    const core = lerpColor(coreHex, 0xffffff, 0.38);
    const edge = lerpColor(hex, hex, 0);
    const fillR = radius * Math.max(0.08, prog);

    if (elem === 'fire') {
      // 8-point solar flame star + pulsing molten inner core + jagged rim arcs
      this.groundDisc3D(cx, cz, fillR, hex, alpha * 0.34, yOffset - 0.01, 18);
      for (let i = 0; i < 8; i++) {
        const a = spin + (i / 8) * Math.PI * 2;
        const longR = i % 2 === 0 ? 1.18 : 0.94;
        this.groundDiamond(
          cx + Math.cos(a) * radius * 0.25,
          cz + Math.sin(a) * radius * 0.25,
          cx + Math.cos(a) * radius * longR,
          cz + Math.sin(a) * radius * longR,
          radius * (i % 2 === 0 ? 0.18 : 0.11),
          yOffset + 0.018,
          core,
          edge,
          alpha * (i % 2 === 0 ? 0.95 : 0.72),
          0.56,
        );
      }
      this.groundRing3D(cx, cz, radius * 0.92, Math.max(0.2, radius * 0.11), hex, alpha * 0.92, yOffset, 0, Math.PI * 2, 24);
      this.groundRing3D(cx, cz, fillR, Math.max(0.16, radius * 0.08), coreHex, alpha * 0.85, yOffset + 0.01, 0, Math.PI * 2, 20);
      return;
    }

    if (elem === 'water') {
      // 6-point crystalline snowflake hexagram w/ forked frost prongs
      this.groundDisc3D(cx, cz, fillR, hex, alpha * 0.28, yOffset - 0.01, 18);
      for (let i = 0; i < 6; i++) {
        const a = spin + (i / 6) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        this.groundDiamond(
          cx,
          cz,
          cx + ca * radius * 1.16,
          cz + sa * radius * 1.16,
          radius * 0.095,
          yOffset + 0.018,
          core,
          edge,
          alpha * 0.94,
          0.62,
        );
        // Side crystal barbs
        const bx = cx + ca * radius * 0.62;
        const bz = cz + sa * radius * 0.62;
        for (const sgn of [-1, 1]) {
          const ba = a + sgn * 0.62;
          this.groundFeatheredBar(
            bx,
            bz,
            bx + Math.cos(ba) * radius * 0.34,
            bz + Math.sin(ba) * radius * 0.34,
            Math.max(0.05, radius * 0.045),
            yOffset + 0.018,
            core,
            edge,
            alpha * 0.86,
          );
        }
        // Hexagonal outer crystal edges
        const aNext = spin + ((i + 1) / 6) * Math.PI * 2;
        this.groundFeatheredBar(
          cx + ca * radius * 0.92,
          cz + sa * radius * 0.92,
          cx + Math.cos(aNext) * radius * 0.92,
          cz + Math.sin(aNext) * radius * 0.92,
          Math.max(0.08, radius * 0.055),
          yOffset + 0.012,
          core,
          edge,
          alpha * 0.86,
        );
      }
      this.groundRing3D(cx, cz, fillR * 0.92, Math.max(0.14, radius * 0.07), coreHex, alpha * 0.78, yOffset + 0.01, 0, Math.PI * 2, 18);
      return;
    }

    if (elem === 'wind') {
      // 3 swept sickle cyclone spiral arcs + swirling tail ribbons
      this.groundDisc3D(cx, cz, fillR, hex, alpha * 0.24, yOffset - 0.01, 16);
      for (let i = 0; i < 3; i++) {
        const a = spin * 2.1 + (i / 3) * Math.PI * 2;
        this.groundRing3D(cx, cz, radius * 0.96, Math.max(0.22, radius * 0.13), hex, alpha * 0.92, yOffset + 0.01, a, Math.PI * 0.48, 8);
        this.groundRing3D(cx, cz, radius * 0.62, Math.max(0.16, radius * 0.095), coreHex, alpha * 0.82, yOffset + 0.015, a + 0.45, Math.PI * 0.56, 7);
        this.groundDiamond(
          cx + Math.cos(a + 0.12) * radius * 0.75,
          cz + Math.sin(a + 0.12) * radius * 0.75,
          cx + Math.cos(a + 0.75) * radius * 1.12,
          cz + Math.sin(a + 0.75) * radius * 1.12,
          radius * 0.09,
          yOffset + 0.02,
          core,
          edge,
          alpha * 0.9,
          0.3,
        );
      }
      return;
    }

    if (elem === 'earth') {
      // Heavy octagonal carved stone seal + jagged radial tectonic crack rays
      this.groundDisc3D(cx, cz, fillR, hex, alpha * 0.34, yOffset - 0.01, 16);
      for (let i = 0; i < 8; i++) {
        const a0 = spin * 0.15 + (i / 8) * Math.PI * 2;
        const a1 = spin * 0.15 + ((i + 1) / 8) * Math.PI * 2;
        this.groundFeatheredBar(
          cx + Math.cos(a0) * radius,
          cz + Math.sin(a0) * radius,
          cx + Math.cos(a1) * radius,
          cz + Math.sin(a1) * radius,
          Math.max(0.12, radius * 0.085),
          yOffset + 0.012,
          core,
          edge,
          alpha * 0.94,
        );
        // Crack spike pointing inward/outward
        const rCrack = radius * (0.28 + prog * 0.78);
        this.groundDiamond(
          cx + Math.cos(a0) * radius * 0.18,
          cz + Math.sin(a0) * radius * 0.18,
          cx + Math.cos(a0 + 0.12) * rCrack,
          cz + Math.sin(a0 + 0.12) * rCrack,
          radius * 0.075,
          yOffset + 0.018,
          core,
          edge,
          alpha * 0.85,
          0.66,
        );
      }
      return;
    }

    if (elem === 'holy') {
      // 8-petal radiant lotus halo + cathedral cross rays
      this.groundDisc3D(cx, cz, fillR, coreHex, alpha * 0.28, yOffset - 0.01, 18);
      for (let i = 0; i < 4; i++) {
        const a = spin * 0.5 + i * Math.PI * 0.5;
        this.groundDiamond(
          cx + Math.cos(a) * radius * 0.12,
          cz + Math.sin(a) * radius * 0.12,
          cx + Math.cos(a) * radius * 1.28,
          cz + Math.sin(a) * radius * 1.28,
          radius * 0.15,
          yOffset + 0.02,
          core,
          edge,
          alpha * 0.96,
          0.45,
        );
        const ab = a + Math.PI * 0.25;
        this.groundDiamond(
          cx + Math.cos(ab) * radius * 0.35,
          cz + Math.sin(ab) * radius * 0.35,
          cx + Math.cos(ab) * radius * 1.04,
          cz + Math.sin(ab) * radius * 1.04,
          radius * 0.19,
          yOffset + 0.015,
          core,
          edge,
          alpha * 0.82,
          0.55,
        );
      }
      this.groundRing3D(cx, cz, radius * 0.86, Math.max(0.16, radius * 0.08), hex, alpha * 0.88, yOffset, 0, Math.PI * 2, 24);
      return;
    }

    if (elem === 'shadow' || elem === 'undead') {
      // Eclipse crescent + inverted thorn spokes + sharp outer runic brackets
      this.groundDisc3D(cx, cz, fillR, hex, alpha * 0.32, yOffset - 0.01, 18);
      const count = elem === 'shadow' ? 6 : 8;
      for (let i = 0; i < count; i++) {
        const a = -spin * 0.85 + (i / count) * Math.PI * 2;
        this.groundRing3D(cx, cz, radius * 0.95, Math.max(0.2, radius * 0.1), hex, alpha * 0.92, yOffset, a, ((Math.PI * 2) / count) * 0.56, 6);
        // Hooked thorn pointing inward/outward
        const rBase = radius * 1.06;
        const rTip = radius * 0.54;
        this.groundDiamond(
          cx + Math.cos(a) * rBase,
          cz + Math.sin(a) * rBase,
          cx + Math.cos(a + 0.18) * rTip,
          cz + Math.sin(a + 0.18) * rTip,
          radius * 0.11,
          yOffset + 0.02,
          core,
          edge,
          alpha * 0.92,
          0.35,
        );
      }
      this.groundRing3D(cx, cz, fillR * 0.96, Math.max(0.18, radius * 0.09), coreHex, alpha * 0.84, yOffset + 0.015, spin, Math.PI * 1.55, 16);
      return;
    }

    if (elem === 'poison') {
      // Bubbling triple-lobe toxic bio-miasma sigil
      this.groundDisc3D(cx, cz, fillR, hex, alpha * 0.3, yOffset - 0.01, 16);
      for (let i = 0; i < 3; i++) {
        const a = spin * 0.75 + (i / 3) * Math.PI * 2;
        const lx = cx + Math.cos(a) * radius * 0.36;
        const lz = cz + Math.sin(a) * radius * 0.36;
        this.groundDisc3D(lx, lz, radius * (0.48 + 0.08 * Math.sin(spin * 4 + i * 2.1)), coreHex, alpha * 0.28, yOffset + 0.005, 12);
        this.groundRing3D(lx, lz, radius * 0.52, Math.max(0.14, radius * 0.08), hex, alpha * 0.78, yOffset + 0.01, a, Math.PI * 1.35, 10);
      }
      this.groundRing3D(cx, cz, radius * 0.95, Math.max(0.18, radius * 0.09), coreHex, alpha * 0.85, yOffset + 0.012, -spin * 0.4, Math.PI * 2, 22);
      return;
    }

    if (elem === 'ghost') {
      // Phantasmal double-wave counter-rotating diamond orbit arcs
      this.groundDisc3D(cx, cz, fillR * 0.88, hex, alpha * 0.26, yOffset - 0.01, 16);
      for (let i = 0; i < 4; i++) {
        const a1 = spin * 1.3 + i * Math.PI * 0.5;
        const a2 = -spin * 1.1 + i * Math.PI * 0.5 + 0.38;
        this.groundRing3D(cx, cz, radius * 0.96, Math.max(0.18, radius * 0.1), hex, alpha * 0.88, yOffset, a1, Math.PI * 0.34, 7);
        this.groundRing3D(cx, cz, radius * 0.68, Math.max(0.14, radius * 0.08), coreHex, alpha * 0.8, yOffset + 0.012, a2, Math.PI * 0.36, 6);
        this.groundDiamond(
          cx + Math.cos(a1) * radius * 0.72,
          cz + Math.sin(a1) * radius * 0.72,
          cx + Math.cos(a1) * radius * 1.18,
          cz + Math.sin(a1) * radius * 1.18,
          radius * 0.11,
          yOffset + 0.02,
          core,
          edge,
          alpha * 0.92,
          0.45,
        );
      }
      return;
    }

    // 'neutral' — royal 4-point star compass emblem
    this.groundDisc3D(cx, cz, fillR, hex, alpha * 0.28, yOffset - 0.01, 16);
    this.magicCircle3D(cx, cz, radius * 0.98, hex, coreHex, alpha * 0.88, spin, yOffset + 0.01, 6);
  }

  /** Directional Boss charge lane with feathered side rails & animated chevron arrows (no flat red box!) */
  public lineTelegraph3D(
    x0: number,
    z0: number,
    dx: number,
    dz: number,
    length: number,
    halfW: number,
    hex: number,
    coreHex: number,
    alpha: number,
    progress: number,
    flowPhase: number,
    yOffset = 0.08,
  ): void {
    if (length <= 0.2 || alpha <= 0.01) return;
    const prog = Math.max(0, Math.min(1, progress));
    const px = -dz;
    const pz = dx;
    const edge = lerpColor(hex, hex, 0);
    const core = lerpColor(coreHex, 0xffffff, 0.36);

    // Sweeping soft progress wash from origin toward target
    const fillLen = length * prog;
    const fx0 = x0;
    const fz0 = z0;
    const fx1 = x0 + dx * fillLen;
    const fz1 = z0 + dz * fillLen;
    const y0 = getWalkableHeight(fx0, fz0) + yOffset;
    const y1 = getWalkableHeight(fx1, fz1) + yOffset;
    const fHalf = halfW * 0.92;
    this.quad(
      [fx0 - px * fHalf, y0, fz0 - pz * fHalf],
      [fx0 + px * fHalf, y0, fz0 + pz * fHalf],
      [fx1 + px * fHalf, y1, fz1 + pz * fHalf],
      [fx1 - px * fHalf, y1, fz1 - pz * fHalf],
      edge,
      alpha * 0.34,
      core,
      alpha * 0.56,
    );

    // Twin feathered glowing side rails
    const ex = x0 + dx * length;
    const ez = z0 + dz * length;
    for (const sgn of [-1, 1]) {
      this.groundFeatheredBar(
        x0 + px * halfW * sgn,
        z0 + pz * halfW * sgn,
        ex + px * halfW * sgn,
        ez + pz * halfW * sgn,
        0.16,
        yOffset + 0.012,
        core,
        edge,
        alpha * 0.95,
      );
    }

    // Animated directional chevron arrows (>>>) marching along lane
    const spacing = 2.05;
    const numArrows = Math.max(2, Math.floor(length / spacing));
    for (let i = 0; i < numArrows; i++) {
      const dist = ((i * spacing + flowPhase * 4.5) % length);
      const ax = x0 + dx * dist;
      const az = z0 + dz * dist;
      const tipDist = Math.min(length, dist + 0.72);
      const tipX = x0 + dx * tipDist;
      const tipZ = z0 + dz * tipDist;
      const fade = Math.sin((dist / length) * Math.PI);
      const cAlpha = alpha * (0.45 + 0.55 * fade);
      this.groundFeatheredBar(
        ax - px * halfW * 0.72,
        az - pz * halfW * 0.72,
        tipX,
        tipZ,
        0.16,
        yOffset + 0.02,
        core,
        edge,
        cAlpha,
      );
      this.groundFeatheredBar(
        ax + px * halfW * 0.72,
        az + pz * halfW * 0.72,
        tipX,
        tipZ,
        0.16,
        yOffset + 0.02,
        core,
        edge,
        cAlpha,
      );
    }

    // Sharp front impact diamond tip
    this.groundDiamond(
      x0 + dx * (length - 0.55),
      z0 + dz * (length - 0.55),
      x0 + dx * (length + 0.75),
      z0 + dz * (length + 0.75),
      halfW * 0.65,
      yOffset + 0.024,
      core,
      edge,
      alpha * 0.92,
      0.38,
    );
  }

  /** Camera-facing 3D ribbon beam (light pillars, jagged lightning, dash rays) */
  public beam3D(
    a: [number, number, number],
    b: [number, number, number],
    w0: number,
    w1: number,
    camPos: THREE.Vector3,
    hex0: number,
    alpha0: number,
    hex1: number = hex0,
    alpha1: number = alpha0,
  ): void {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const vx = camPos.x - a[0];
    const vy = camPos.y - a[1];
    const vz = camPos.z - a[2];
    // Cross product dir x view
    let sx = dy * vz - dz * vy;
    let sy = dz * vx - dx * vz;
    let sz = dx * vy - dy * vx;
    const len = Math.hypot(sx, sy, sz) || 1;
    sx /= len;
    sy /= len;
    sz /= len;

    if (this.count + 12 > this.cap) return;
    const c0Core = lerpColor(hex0, 0xffffff, 0.42);
    const c0Edge = lerpColor(hex0, hex0, 0);
    const c1Core = lerpColor(hex1, 0xffffff, 0.42);
    const c1Edge = lerpColor(hex1, hex1, 0);

    const alX = a[0] + sx * w0;
    const alY = a[1] + sy * w0;
    const alZ = a[2] + sz * w0;
    const arX = a[0] - sx * w0;
    const arY = a[1] - sy * w0;
    const arZ = a[2] - sz * w0;

    const blX = b[0] + sx * w1;
    const blY = b[1] + sy * w1;
    const blZ = b[2] + sz * w1;
    const brX = b[0] - sx * w1;
    const brY = b[1] - sy * w1;
    const brZ = b[2] - sz * w1;

    // Left feathered half (edge -> bright center spine)
    this.v(alX, alY, alZ, c0Edge[0], c0Edge[1], c0Edge[2], 0);
    this.v(a[0], a[1], a[2], c0Core[0], c0Core[1], c0Core[2], alpha0);
    this.v(b[0], b[1], b[2], c1Core[0], c1Core[1], c1Core[2], alpha1);
    this.v(b[0], b[1], b[2], c1Core[0], c1Core[1], c1Core[2], alpha1);
    this.v(blX, blY, blZ, c1Edge[0], c1Edge[1], c1Edge[2], 0);
    this.v(alX, alY, alZ, c0Edge[0], c0Edge[1], c0Edge[2], 0);

    // Right feathered half (bright center spine -> edge)
    this.v(a[0], a[1], a[2], c0Core[0], c0Core[1], c0Core[2], alpha0);
    this.v(arX, arY, arZ, c0Edge[0], c0Edge[1], c0Edge[2], 0);
    this.v(brX, brY, brZ, c1Edge[0], c1Edge[1], c1Edge[2], 0);
    this.v(brX, brY, brZ, c1Edge[0], c1Edge[1], c1Edge[2], 0);
    this.v(b[0], b[1], b[2], c1Core[0], c1Core[1], c1Core[2], alpha1);
    this.v(a[0], a[1], a[2], c0Core[0], c0Core[1], c0Core[2], alpha0);
  }

  /** True 3D continuous helical energy ribbon (shared vertices across segments, zero sawtooth seams) */
  public helix3D(
    a: [number, number, number],
    b: [number, number, number],
    r0: number,
    r1: number,
    turns: number,
    width: number,
    camPos: THREE.Vector3,
    hex: number,
    alpha: number,
    phase = 0,
    steps = 28,
  ): void {
    const ax = b[0] - a[0];
    const ay = b[1] - a[1];
    const az = b[2] - a[2];
    const alen = Math.hypot(ax, ay, az) || 1;
    const dx = ax / alen;
    const dy = ay / alen;
    const dz = az / alen;
    const ref: [number, number, number] = Math.abs(dy) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    let ux = dy * ref[2] - dz * ref[1];
    let uy = dz * ref[0] - dx * ref[2];
    let uz = dx * ref[1] - dy * ref[0];
    const ulen = Math.hypot(ux, uy, uz) || 1;
    ux /= ulen;
    uy /= ulen;
    uz /= ulen;
    const wx = dy * uz - dz * uy;
    const wy = dz * ux - dx * uz;
    const wz = dx * uy - dy * ux;

    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const rad = r0 + (r1 - r0) * k;
      const ang = phase + k * turns * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      pts.push([
        a[0] + ax * k + (ux * ca + wx * sa) * rad,
        a[1] + ay * k + (uy * ca + wy * sa) * rad,
        a[2] + az * k + (uz * ca + wz * sa) * rad,
      ]);
    }

    const cCore = lerpColor(hex, 0xffffff, 0.36);
    const cEdge = lerpColor(hex, hex, 0);
    let prevL: [number, number, number] = [0, 0, 0];
    let prevC: [number, number, number] = [0, 0, 0];
    let prevR: [number, number, number] = [0, 0, 0];
    let prevAlpha = 0;

    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const p = pts[i];
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(steps, i + 1)];
      const tx = pNext[0] - pPrev[0];
      const ty = pNext[1] - pPrev[1];
      const tz = pNext[2] - pPrev[2];
      const vx = camPos.x - p[0];
      const vy = camPos.y - p[1];
      const vz = camPos.z - p[2];
      let sx = ty * vz - tz * vy;
      let sy = tz * vx - tx * vz;
      let sz = tx * vy - ty * vx;
      const slen = Math.hypot(sx, sy, sz) || 1;
      sx /= slen;
      sy /= slen;
      sz /= slen;

      const env = Math.sin(k * Math.PI);
      const w = width * (0.22 + 0.78 * env);
      const curL: [number, number, number] = [p[0] + sx * w, p[1] + sy * w, p[2] + sz * w];
      const curR: [number, number, number] = [p[0] - sx * w, p[1] - sy * w, p[2] - sz * w];
      const curAlpha = alpha * (0.14 + 0.86 * env);

      if (i > 0) {
        if (this.count + 12 > this.cap) return;
        this.v(prevL[0], prevL[1], prevL[2], cEdge[0], cEdge[1], cEdge[2], 0);
        this.v(prevC[0], prevC[1], prevC[2], cCore[0], cCore[1], cCore[2], prevAlpha);
        this.v(p[0], p[1], p[2], cCore[0], cCore[1], cCore[2], curAlpha);
        this.v(p[0], p[1], p[2], cCore[0], cCore[1], cCore[2], curAlpha);
        this.v(curL[0], curL[1], curL[2], cEdge[0], cEdge[1], cEdge[2], 0);
        this.v(prevL[0], prevL[1], prevL[2], cEdge[0], cEdge[1], cEdge[2], 0);

        this.v(prevC[0], prevC[1], prevC[2], cCore[0], cCore[1], cCore[2], prevAlpha);
        this.v(prevR[0], prevR[1], prevR[2], cEdge[0], cEdge[1], cEdge[2], 0);
        this.v(curR[0], curR[1], curR[2], cEdge[0], cEdge[1], cEdge[2], 0);
        this.v(curR[0], curR[1], curR[2], cEdge[0], cEdge[1], cEdge[2], 0);
        this.v(p[0], p[1], p[2], cCore[0], cCore[1], cCore[2], curAlpha);
        this.v(prevC[0], prevC[1], prevC[2], cCore[0], cCore[1], cCore[2], prevAlpha);
      }
      prevL = curL;
      prevC = p;
      prevR = curR;
      prevAlpha = curAlpha;
    }
  }

  public finish(): void {
    this.geo.setDrawRange(0, this.count);
    this.mesh.visible = this.count > 0;
    if (this.count > 0) {
      this.posAttr.clearUpdateRanges();
      this.posAttr.addUpdateRange(0, this.count * 3);
      this.posAttr.needsUpdate = true;

      this.shadeAttr.clearUpdateRanges();
      this.shadeAttr.addUpdateRange(0, this.count * 4);
      this.shadeAttr.needsUpdate = true;
    }
    this.count = 0;
  }

  public dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
