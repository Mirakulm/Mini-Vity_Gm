import { Application, BitmapText, Container, Graphics, Sprite, TilingSprite } from 'pixi.js';
import type { GameAssetBundle } from '../assets/AssetLoader';
import type { SoundManager } from '../audio/SoundManager';
import type { InputManager } from '../input/InputManager';
import {
  SKILL_METAS,
  type MirrorCloneSlash,
  type Skill4VortexState,
  type SpiralOrbProjectile,
} from '../combat/Skills';
import { ObjectPool } from '../core/ObjectPool';
import { QuestManager } from '../progression/Quests';
import { canUnlockNode, TECH_NODE_MAP } from '../progression/TechTree';
import type {
  ActiveBuffSnapshot,
  GameSettings,
  HeroStats,
  HudSnapshot,
  InputSnapshot,
  MinimapSnapshot,
  MonsterKind,
  SkillId,
  SkillState,
  TechNodeId,
  ZoneId,
} from '../types/game';
import { VfxSystem } from '../vfx/VfxSystem';
import { ZONES, type RectArea, type ZoneDef } from '../world/Zones';

interface MonsterEntity {
  id: number;
  kind: MonsterKind;
  name: string;
  isBoss: boolean;
  isDummy: boolean;
  isElite: boolean;
  phase2: boolean;
  spawnX: number;
  spawnY: number;
  respawnSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: number;
  naturalFacing: 1 | -1;
  hp: number;
  maxHp: number;
  radius: number;
  baseScale: number;
  alive: boolean;
  respawnTimer: number;
  hitFlash: number;
  wobble: number;
  aiTimer: number;
  walkPhase: number;
  tiltAngle: number;
  strafeSign: number;
  attackCooldown: number;
  chargeDirX: number;
  chargeDirY: number;
  chargeWindup: number;
  chargeDash: number;
  root: Container;
  shadow: Sprite;
  eliteAura: Sprite | null;
  body: Sprite;
  flash: Sprite;
  hpBarBg: Graphics;
  hpBarFill: Graphics;
}

interface ChestInstance {
  x: number;
  y: number;
  coins: number;
  gems: number;
  respawnSec: number;
  opened: boolean;
  respawnTimer: number;
  root: Container;
  sprite: Sprite;
  glow: Sprite;
}

interface ShrineInstance {
  x: number;
  y: number;
  kind: 'speed' | 'cdr';
  cooldown: number;
  root: Container;
  sprite: Sprite;
  aura: Sprite;
}

interface NpcInstance {
  kind: 'questBoard' | 'blessingStatue';
  x: number;
  y: number;
  cooldown: number;
  root: Container;
}

interface PropCollider {
  x: number;
  y: number;
  radius: number;
}

interface LootDrop {
  isGem: boolean;
  value: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  sprite: Sprite;
}

interface TelegraphZone {
  x: number;
  y: number;
  radius: number;
  elapsed: number;
  duration: number;
  damage: number;
}

interface PortalInstance {
  x: number;
  y: number;
  targetZone: ZoneId;
  spawnX: number;
  spawnY: number;
  glow: Sprite;
  arch: Sprite;
  label: BitmapText;
}

interface EnemyProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  damage: number;
  sprite: Sprite;
}

interface HeroProjectile {
  kind: 'wave' | 'tornado' | 'split_orb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  radius: number;
  damage: number;
  hitIds: Set<number>;
  sprite: Sprite;
}

interface DodgeBomb {
  x: number;
  y: number;
  timer: number;
  damage: number;
  sprite: Sprite;
}

interface BurningField {
  x: number;
  y: number;
  radius: number;
  remaining: number;
  tickAccum: number;
  damage: number;
}

export class Game {
  readonly app = new Application();
  readonly assets: GameAssetBundle;
  private readonly sound: SoundManager;
  private readonly input: InputManager;
  private readonly vfx: VfxSystem;
  private readonly quests = new QuestManager();
  private readonly onHudUpdate: (snap: HudSnapshot) => void;
  private readonly onToast: (msg: string) => void;

  private readonly cameraRoot = new Container();
  private readonly worldContainer = new Container();
  private readonly groundLayer = new Container();
  private readonly floorGraphics = new Graphics();
  private readonly cobbleLayer = new Container();
  private readonly waterLayer = new Container();
  private readonly autoRangeGraphics = new Graphics();
  private readonly telegraphGraphics = new Graphics();
  private readonly actorLayer = new Container();
  private grassTiling: TilingSprite | null = null;
  private waterTilings: TilingSprite[] = [];

  // Zone state
  private currentZone: ZoneDef = ZONES.haven;
  private readonly portals: PortalInstance[] = [];
  private readonly monsters: MonsterEntity[] = [];
  private readonly chests: ChestInstance[] = [];
  private readonly shrines: ShrineInstance[] = [];
  private readonly npcs: NpcInstance[] = [];
  private readonly propContainers: Container[] = [];
  private readonly propColliders: PropCollider[] = [];
  private readonly telegraphs: TelegraphZone[] = [];
  private readonly activeLoots: LootDrop[] = [];
  private readonly lootPool: ObjectPool<LootDrop>;
  private readonly spiralOrbs: Array<SpiralOrbProjectile & { sprite: Sprite }> = [];
  private readonly mirrorClones: Array<MirrorCloneSlash & { sprite: Sprite }> = [];
  private readonly enemyProjectiles: EnemyProjectile[] = [];
  private readonly heroProjectiles: HeroProjectile[] = [];
  private readonly dodgeBombs: DodgeBomb[] = [];
  private readonly burningFields: BurningField[] = [];
  private nextMonsterId = 1;
  private portalCooldown = 0;

  // Endless Tower state
  private towerWave = 1;
  private towerTimer = 35;

  // Hero state
  private heroX = 0;
  private heroY = 140;
  private heroZ = 0;
  private heroVx = 0;
  private heroVy = 0;
  private heroVz = 0;
  private heroFacing = 1;
  private heroWalkPhase = 0;
  private heroTilt = 0;
  private aimDirX = 1;
  private aimDirY = 0;

  private heroRoot = new Container();
  private heroShadow!: Sprite;
  private heroBody!: Sprite;
  private heroFlash!: Sprite;
  private heroBlade!: Sprite;
  private heroOverheadOrb!: Sprite;
  private heroAnimTime = 0;
  private heroHitFlash = 0;
  private heroHurtTimer = 0;
  private invulnTimer = 0;
  private reviveCooldown = 0;

  // Combat action state
  private actionState: 'idle' | 'attack' | 'dodge' | 'skill1' | 'skill2' | 'skill3' | 'skill4' =
    'idle';
  private actionTimer = 0;
  private actionDuration = 0;
  private comboStep = 0;
  private comboResetTimer = 0;
  private attackHitDone = false;
  private dashDirX = 1;
  private dashDirY = 0;
  private afterimageTimer = 0;
  private skill1HitIds = new Set<number>();
  private skill1Dashed = false;
  private skill2Thrown = false;
  private skill3DiveDone = false;
  private skill4State: Skill4VortexState = {
    active: false,
    x: 0,
    y: 0,
    elapsed: 0,
    pullEnd: 0.36,
    slowEnd: 0.58,
    detonated: false,
    slowMoApplied: false,
    tickAccum: 0,
    damageMultiplier: 1,
  };

  // Cooldowns & Dodge Charges
  private readonly skillCooldowns: Record<SkillId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  private dodgeCooldown = 0;
  private readonly dodgeMaxCooldown = 0.85;
  private dodgeCharges = 1;
  private dodgeRecharge = 0;

  // Progression, Tech Tree & Buffs
  readonly stats: HeroStats = {
    level: 1,
    exp: 0,
    expToNext: 55,
    hp: 260,
    maxHp: 260,
    str: 12,
    int: 12,
    agi: 10,
    statPoints: 0,
    techPoints: 1,
    weaponLevel: 0,
    amuletLevel: 0,
    coins: 0,
    gems: 0,
    autoAllocate: false,
  };
  readonly unlockedTechs = new Set<TechNodeId>();
  private buffSpeedTimer = 0;
  private buffCdrTimer = 0;
  private buffShieldTimer = 0;
  private chainLightningCd = 0;

  // Hitstop, Slow-Mo, Camera & Combo
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private timeScale = 1;
  private camX = 0;
  private camY = 0;
  private shakeX = 0;
  private shakeY = 0;
  private shakeMag = 0;
  private shakeDirX = 1;
  private shakeDirY = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private readonly comboMaxTime = 3.2;

  // AUTO mode
  private autoMode = false;
  private autoRange = 380;
  private autoAnchorX = 0;
  private autoAnchorY = 0;
  private rangePreviewTimer = 0;

  // Settings & Perf
  readonly settings: GameSettings = {
    screenShake: true,
    showPerf: false,
    muted: false,
    bgmVolume: 0.45,
    sfxVolume: 0.8,
  };
  private fpsAvg = 60;
  private ambientTimer = 0;
  private healTickTimer = 0;
  private lastHudPush = 0;
  private screenZoom = 1;

  constructor(options: {
    assets: GameAssetBundle;
    sound: SoundManager;
    input: InputManager;
    onHudUpdate: (snap: HudSnapshot) => void;
    onToast: (msg: string) => void;
  }) {
    this.assets = options.assets;
    this.sound = options.sound;
    this.input = options.input;
    this.onHudUpdate = options.onHudUpdate;
    this.onToast = options.onToast;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vfx = new VfxSystem(this.assets.vfx, dpr);

    this.lootPool = new ObjectPool<LootDrop>(
      () => {
        const sprite = new Sprite(this.assets.props.coin);
        sprite.anchor.set(0.5);
        sprite.visible = false;
        return {
          isGem: false,
          value: 1,
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          age: 0,
          sprite,
        };
      },
      (item) => {
        item.sprite.visible = false;
        item.sprite.removeFromParent();
      },
      128
    );
  }

  async init(stageEl: HTMLElement): Promise<void> {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    await this.app.init({
      resizeTo: stageEl,
      resolution: dpr,
      autoDensity: true,
      antialias: true,
      backgroundColor: 0xddf3cf,
      powerPreference: 'high-performance',
    });
    stageEl.appendChild(this.app.canvas);

    this.grassTiling = new TilingSprite({
      texture: this.assets.grassTiles.haven,
      width: 4400,
      height: 3200,
    });
    this.grassTiling.anchor.set(0.5);

    this.actorLayer.sortableChildren = true;
    this.groundLayer.addChild(
      this.grassTiling,
      this.waterLayer,
      this.cobbleLayer,
      this.floorGraphics,
      this.autoRangeGraphics,
      this.telegraphGraphics
    );
    this.worldContainer.addChild(
      this.groundLayer,
      this.vfx.groundVfxLayer,
      this.actorLayer,
      this.vfx.worldVfxLayer,
      this.vfx.textLayer
    );
    this.cameraRoot.addChild(this.worldContainer);
    this.app.stage.addChild(this.cameraRoot);

    this.buildHeroDisplay();
    this.loadZone('haven', undefined, undefined, false);

    this.app.ticker.add((ticker) => {
      const rawDt = Math.min(ticker.deltaMS / 1000, 0.05);
      this.tick(rawDt);
    });
  }

  private buildHeroDisplay(): void {
    const asset = this.assets.sprites.hero;
    this.heroShadow = new Sprite(this.assets.props.shadow);
    this.heroShadow.anchor.set(0.5);
    this.heroShadow.scale.set(0.68, 0.62);

    this.heroBody = new Sprite(asset.texture);
    this.heroBody.anchor.set(asset.anchorX, asset.anchorY);
    this.heroBody.scale.set(asset.naturalFacing * asset.scale, asset.scale);

    this.heroFlash = new Sprite(asset.flashTexture);
    this.heroFlash.anchor.set(asset.anchorX, asset.anchorY);
    this.heroFlash.scale.set(asset.naturalFacing * asset.scale, asset.scale);
    this.heroFlash.alpha = 0;

    this.heroBlade = new Sprite(this.assets.vfx.energyBlade);
    this.heroBlade.anchor.set(0.14, 0.5);
    this.heroBlade.blendMode = 'add';
    this.heroBlade.tint = 0x67e8f9;
    this.heroBlade.alpha = 0.28;
    this.heroBlade.scale.set(0.42);
    this.heroBlade.position.set(14, -34);

    this.heroOverheadOrb = new Sprite(this.assets.vfx.spiralArc);
    this.heroOverheadOrb.anchor.set(0.5);
    this.heroOverheadOrb.blendMode = 'add';
    this.heroOverheadOrb.tint = 0x38bdf8;
    this.heroOverheadOrb.visible = false;
    this.heroOverheadOrb.position.set(0, -112);

    this.heroRoot.addChild(
      this.heroShadow,
      this.heroBody,
      this.heroFlash,
      this.heroBlade,
      this.heroOverheadOrb
    );
  }

  // ==================== Zone Loading & Terrain ====================
  loadZone(zoneId: ZoneId, entryX?: number, entryY?: number, playSfx = true): void {
    const def = ZONES[zoneId];
    this.currentZone = def;
    this.app.renderer.background.color = def.bgColor;
    this.sound.setZoneTheme(zoneId);
    if (playSfx) {
      this.sound.playPortal();
    }

    this.vfx.clearAll();
    this.telegraphs.length = 0;
    this.telegraphGraphics.clear();

    for (const m of this.monsters) m.root.destroy({ children: true });
    this.monsters.length = 0;

    for (const p of this.portals) {
      p.glow.destroy();
      p.arch.destroy();
      p.label.destroy();
    }
    this.portals.length = 0;

    for (const ch of this.chests) ch.root.destroy({ children: true });
    this.chests.length = 0;

    for (const sh of this.shrines) sh.root.destroy({ children: true });
    this.shrines.length = 0;

    for (const np of this.npcs) np.root.destroy({ children: true });
    this.npcs.length = 0;

    for (const pr of this.propContainers) pr.destroy({ children: true });
    this.propContainers.length = 0;
    this.propColliders.length = 0;

    for (const orb of this.spiralOrbs) orb.sprite.destroy();
    this.spiralOrbs.length = 0;

    for (const cl of this.mirrorClones) cl.sprite.destroy();
    this.mirrorClones.length = 0;

    for (const ep of this.enemyProjectiles) ep.sprite.destroy();
    this.enemyProjectiles.length = 0;

    for (const hp of this.heroProjectiles) hp.sprite.destroy();
    this.heroProjectiles.length = 0;

    for (const db of this.dodgeBombs) db.sprite.destroy();
    this.dodgeBombs.length = 0;

    this.burningFields.length = 0;

    while (this.activeLoots.length > 0) {
      this.lootPool.release(this.activeLoots.pop()!);
    }

    this.actorLayer.removeChildren();
    this.heroRoot.addChild(
      this.heroShadow,
      this.heroBody,
      this.heroFlash,
      this.heroBlade,
      this.heroOverheadOrb
    );
    this.actorLayer.addChild(this.heroRoot);

    this.drawZoneFloor(def);

    // Portals
    const portalAsset = this.assets.propsMap.warp_portal;
    for (const pDef of def.portals) {
      const glow = new Sprite(this.assets.vfx.haloRing);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.position.set(pDef.x, pDef.y + 4);
      glow.tint = pDef.tint;
      glow.scale.set(1.15, 0.65);
      this.vfx.groundVfxLayer.addChild(glow);

      const arch = new Sprite(portalAsset.texture);
      arch.anchor.set(portalAsset.anchorX, portalAsset.anchorY);
      arch.position.set(pDef.x, pDef.y);
      arch.scale.set(portalAsset.scale);
      arch.zIndex = pDef.y;
      this.actorLayer.addChild(arch);

      const label = new BitmapText({
        text: pDef.label,
        style: { fontFamily: 'CombatDamageFont', fontSize: 18 },
      });
      label.anchor.set(0.5);
      label.position.set(pDef.x, pDef.y - 165);
      label.tint = 0xffffff;
      this.vfx.textLayer.addChild(label);

      this.portals.push({
        x: pDef.x,
        y: pDef.y,
        targetZone: pDef.targetZone,
        spawnX: pDef.spawnX,
        spawnY: pDef.spawnY,
        glow,
        arch,
        label,
      });
    }

    // Props + Colliders
    for (const pr of def.props) {
      const asset = this.assets.propsMap[pr.kind];
      const scaleMul = pr.scaleMul ?? 1;
      const container = new Container();
      container.position.set(pr.x, pr.y);
      container.zIndex = pr.y;

      const shadow = new Sprite(this.assets.props.shadow);
      shadow.anchor.set(0.5);
      shadow.scale.set(asset.shadowScale * scaleMul, asset.shadowScale * scaleMul * 0.72);
      shadow.alpha = 0.78;
      container.addChild(shadow);

      const sprite = new Sprite(asset.texture);
      sprite.anchor.set(asset.anchorX, asset.anchorY);
      sprite.scale.set(asset.scale * scaleMul * (pr.flipX ? -1 : 1), asset.scale * scaleMul);
      container.addChild(sprite);

      if (pr.kind === 'street_lamp') {
        const lampGlow = new Sprite(this.assets.vfx.glowOrb);
        lampGlow.anchor.set(0.5);
        lampGlow.blendMode = 'add';
        lampGlow.tint = 0xfef08a;
        lampGlow.alpha = 0.65;
        lampGlow.position.set(0, -118 * scaleMul);
        lampGlow.scale.set(0.95);
        container.addChild(lampGlow);
      }

      this.actorLayer.addChild(container);
      this.propContainers.push(container);

      if (asset.colliderRadius > 0) {
        this.propColliders.push({
          x: pr.x,
          y: pr.y,
          radius: asset.colliderRadius * scaleMul,
        });
      }
    }

    // Golden Chests
    for (const cDef of def.chests) {
      this.spawnChest(cDef.x, cDef.y, cDef.coins, cDef.gems, cDef.respawnSec ?? 0);
    }

    // Buff Shrines
    for (const sDef of def.shrines) {
      const root = new Container();
      root.position.set(sDef.x, sDef.y);
      root.zIndex = sDef.y;

      const shadow = new Sprite(this.assets.props.shadow);
      shadow.anchor.set(0.5);
      shadow.scale.set(0.9, 0.72);

      const aura = new Sprite(this.assets.vfx.haloRing);
      aura.anchor.set(0.5);
      aura.blendMode = 'add';
      aura.tint = sDef.kind === 'speed' ? 0x34d399 : 0xf472b6;
      aura.scale.set(0.9, 0.52);

      const sprite = new Sprite(
        sDef.kind === 'speed' ? this.assets.props.shrineSpeed : this.assets.props.shrineCdr
      );
      sprite.anchor.set(0.5, 0.88);
      sprite.scale.set(0.65);

      const lbl = new BitmapText({
        text: sDef.kind === 'speed' ? '疾風神殿' : '星湧神殿',
        style: { fontFamily: 'CombatDamageFont', fontSize: 16 },
      });
      lbl.anchor.set(0.5);
      lbl.position.set(0, -124);
      lbl.tint = sDef.kind === 'speed' ? 0x6ee7b7 : 0xf9a8d4;

      root.addChild(shadow, aura, sprite, lbl);
      this.actorLayer.addChild(root);
      this.shrines.push({ x: sDef.x, y: sDef.y, kind: sDef.kind, cooldown: 0, root, sprite, aura });
    }

    // Town NPCs (Quest Board & Blessing Statue)
    if (def.npcs) {
      for (const nDef of def.npcs) {
        const root = new Container();
        root.position.set(nDef.x, nDef.y);
        root.zIndex = nDef.y;

        const shadow = new Sprite(this.assets.props.shadow);
        shadow.anchor.set(0.5);
        shadow.scale.set(0.95, 0.74);

        const sprite = new Sprite(
          nDef.kind === 'questBoard'
            ? this.assets.props.questBoard
            : this.assets.props.blessingStatue
        );
        sprite.anchor.set(0.5, 0.9);
        sprite.scale.set(0.68);

        const lbl = new BitmapText({
          text: nDef.label,
          style: { fontFamily: 'CombatDamageFont', fontSize: 16 },
        });
        lbl.anchor.set(0.5);
        lbl.position.set(0, -135);
        lbl.tint = nDef.kind === 'questBoard' ? 0xfde047 : 0xa5f3fc;

        root.addChild(shadow, sprite, lbl);
        this.actorLayer.addChild(root);
        this.npcs.push({ kind: nDef.kind, x: nDef.x, y: nDef.y, cooldown: 0, root });
        this.propColliders.push({ x: nDef.x, y: nDef.y, radius: 34 });
      }
    }

    // Monsters or Endless Star Tower Wave 1
    if (def.isTower) {
      this.towerWave = 1;
      this.towerTimer = 35;
      this.spawnTowerWave(1);
    } else {
      for (const sp of def.spawns) {
        const makeElite = sp.eliteChance ? Math.random() < sp.eliteChance : false;
        this.monsters.push(this.createMonster(sp.kind, sp.x, sp.y, sp.respawnSec, makeElite));
      }
    }

    // Position Hero
    this.heroX = entryX ?? def.defaultEntry.x;
    this.heroY = entryY ?? def.defaultEntry.y;
    this.heroZ = 0;
    this.heroVx = 0;
    this.heroVy = 0;
    this.heroVz = 0;
    this.actionState = 'idle';
    this.heroBody.alpha = 1;
    this.heroOverheadOrb.visible = false;
    this.skill4State.active = false;
    this.slowMoTimer = 0;
    this.timeScale = 1;
    this.camX = this.heroX;
    this.camY = this.heroY;
    this.autoAnchorX = this.heroX;
    this.autoAnchorY = this.heroY;
    this.portalCooldown = 0.85;

    this.vfx.spawnGroundRing(this.heroX, this.heroY, 0x67e8f9, 0.3, 1.5, 0.45, 3);
    this.onToast(`${def.tag}｜${def.name}`);
    this.pushHudSnapshot(true);
  }

  private spawnChest(
    x: number,
    y: number,
    coins: number,
    gems: number,
    respawnSec: number
  ): void {
    const root = new Container();
    root.position.set(x, y);
    root.zIndex = y;

    const shadow = new Sprite(this.assets.props.shadow);
    shadow.anchor.set(0.5);
    shadow.scale.set(0.82, 0.65);

    const glow = new Sprite(this.assets.vfx.glowOrb);
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    glow.tint = 0xfde047;
    glow.position.set(0, -24);
    glow.scale.set(0.85);
    glow.alpha = 0.65;

    const sprite = new Sprite(this.assets.props.chestClosed);
    sprite.anchor.set(0.5, 0.86);
    sprite.scale.set(0.56);

    root.addChild(shadow, glow, sprite);
    this.actorLayer.addChild(root);
    this.chests.push({
      x,
      y,
      coins,
      gems,
      respawnSec,
      opened: false,
      respawnTimer: 0,
      root,
      sprite,
      glow,
    });
  }

  private spawnTowerWave(wave: number): void {
    const pool: MonsterKind[] = [
      'strawberry_slime',
      'shell_chick',
      'polka_ladybug',
      'leaf_spirit',
      'lilac_bat',
      'aqua_slime',
      'bubble_shooter',
      'flame_charger',
    ];
    const count = Math.min(26, 8 + wave * 2);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 260 + Math.random() * 340;
      const mx = Math.max(-960, Math.min(960, Math.cos(ang) * dist));
      const my = Math.max(-560, Math.min(560, Math.sin(ang) * dist * 0.68));
      const kind = pool[(wave + i) % pool.length];
      const isElite = i === 0 || (wave >= 3 && i % 7 === 0);
      const m = this.createMonster(kind, mx, my, 999999, isElite);
      m.maxHp = Math.round(m.maxHp * (1 + (wave - 1) * 0.16));
      m.hp = m.maxHp;
      this.updateMonsterHpBar(m);
      this.monsters.push(m);
      this.vfx.spawnGroundRing(mx, my, 0xa5b4fc, 0.2, 0.9, 0.35, 5);
    }
    this.onToast(`★ 無盡星塔 第 ${wave} 波來襲！`);
  }

  private drawZoneFloor(def: ZoneDef): void {
    if (this.grassTiling) {
      this.grassTiling.texture = this.assets.grassTiles[def.id];
    }

    for (const old of this.cobbleLayer.removeChildren()) {
      if ('mask' in old) {
        (old as { mask: unknown }).mask = null;
      }
      old.destroy({ children: true });
    }
    for (const old of this.waterLayer.removeChildren()) {
      old.destroy({ children: true });
    }
    this.waterTilings.length = 0;

    const g = this.floorGraphics;
    g.clear();

    const w = def.halfW * 2;
    const h = def.halfH * 2;
    g.roundRect(-def.halfW, -def.halfH, w, h, 42).stroke({
      color: def.borderColor,
      width: 10,
      alpha: 0.78,
    });

    // Water & Wooden Bridges (Lake Zone)
    if (def.waterRects && def.waterRects.length > 0) {
      for (const wr of def.waterRects) {
        const shore = new Graphics();
        shore
          .roundRect(wr.x - 10, wr.y - 10, wr.w + 20, wr.h + 20, 32)
          .fill({ color: 0xf4e7cf, alpha: 0.92 })
          .stroke({ color: 0xbae6fd, width: 5, alpha: 0.8 });
        this.waterLayer.addChild(shore);

        const wt = new TilingSprite({
          texture: this.assets.props.waterTile,
          width: wr.w,
          height: wr.h,
        });
        wt.position.set(wr.x, wr.y);
        this.waterLayer.addChild(wt);
        this.waterTilings.push(wt);
      }

      if (def.bridgeRects) {
        for (const br of def.bridgeRects) {
          const bridge = new Sprite(this.assets.props.woodBridge);
          bridge.position.set(br.x, br.y);
          bridge.width = br.w;
          bridge.height = br.h;
          this.waterLayer.addChild(bridge);
        }
      }
    }

    // Cobblestone Plaza & Roads
    if (def.cobbleRects && def.cobbleRects.length > 0) {
      const maskG = new Graphics();
      const borderG = new Graphics();
      for (const cr of def.cobbleRects) {
        maskG.roundRect(cr.x, cr.y, cr.w, cr.h, cr.r).fill({ color: 0xffffff });
        borderG
          .roundRect(cr.x - 4, cr.y - 4, cr.w + 8, cr.h + 8, cr.r + 3)
          .stroke({ color: 0xcbb79e, width: 6, alpha: 0.85 });
      }
      const cobbleTiling = new TilingSprite({
        texture: this.assets.cobbleTile,
        width: def.halfW * 2,
        height: def.halfH * 2,
      });
      cobbleTiling.anchor.set(0.5);
      cobbleTiling.mask = maskG;
      this.cobbleLayer.addChild(borderG, cobbleTiling, maskG);
    }

    // Winding Field Dirt Paths
    if (def.dirtPaths) {
      for (const path of def.dirtPaths) {
        if (path.length < 2) continue;
        g.moveTo(path[0][0], path[0][1]);
        for (let i = 1; i < path.length; i++) g.lineTo(path[i][0], path[i][1]);
        g.stroke({ color: 0xf4e7cf, width: 72, cap: 'round', join: 'round', alpha: 0.72 });

        g.moveTo(path[0][0], path[0][1]);
        for (let i = 1; i < path.length; i++) g.lineTo(path[i][0], path[i][1]);
        g.stroke({ color: 0xfff6e5, width: 46, cap: 'round', join: 'round', alpha: 0.62 });
      }
    }

    if (def.healZone) {
      g.ellipse(
        def.healZone.x,
        def.healZone.y + 10,
        def.healZone.radius,
        def.healZone.radius * 0.58
      )
        .fill({ color: 0x6ee7b7, alpha: 0.16 })
        .stroke({ color: 0x34d399, width: 3, alpha: 0.52 });
    }

    if (def.id === 'altar' || def.id === 'tower') {
      const c1 = def.id === 'tower' ? 0xfacc15 : 0xa78bfa;
      const c2 = def.id === 'tower' ? 0x6366f1 : 0x38bdf8;
      g.ellipse(0, 0, 290, 175).stroke({ color: c1, width: 4, alpha: 0.48 });
      g.ellipse(0, 0, 195, 115).stroke({ color: c2, width: 2.5, alpha: 0.45 });
    }
  }

  private createMonster(
    kind: MonsterKind,
    x: number,
    y: number,
    respawnSec: number,
    isElite = false
  ): MonsterEntity {
    const asset = this.assets.sprites[kind];
    const root = new Container();

    const shadow = new Sprite(this.assets.props.shadow);
    shadow.anchor.set(0.5);

    let eliteAura: Sprite | null = null;
    if (isElite) {
      eliteAura = new Sprite(this.assets.vfx.haloRing);
      eliteAura.anchor.set(0.5);
      eliteAura.blendMode = 'add';
      eliteAura.tint = 0xfacc15;
      eliteAura.scale.set(0.95, 0.55);
    }

    const eliteScale = isElite ? 1.36 : 1;
    const body = new Sprite(asset.texture);
    body.anchor.set(asset.anchorX, asset.anchorY);
    body.scale.set(asset.naturalFacing * asset.scale * eliteScale, asset.scale * eliteScale);

    const flash = new Sprite(asset.flashTexture);
    flash.anchor.set(asset.anchorX, asset.anchorY);
    flash.scale.set(asset.naturalFacing * asset.scale * eliteScale, asset.scale * eliteScale);
    flash.alpha = 0;

    const hpBarBg = new Graphics();
    const hpBarFill = new Graphics();

    const names: Record<MonsterKind, string> = {
      dummy: '訓練木樁',
      strawberry_slime: '草莓史萊姆',
      shell_chick: '蛋殼波波雞',
      polka_ladybug: '圓點瓢蟲怪',
      leaf_spirit: '嫩葉森靈',
      lilac_bat: '紫翼小惡蝠',
      aqua_slime: '碧水史萊姆',
      bubble_shooter: '泡泡水精靈',
      flame_charger: '烈焰角蟲',
      thunder_sheep_king: '雷雲羊王 · 奧拉',
    };

    let maxHp = 110;
    let radius = 32;
    let shadowScale = 0.62;
    let isBoss = false;
    let isDummy = false;

    if (kind === 'dummy') {
      maxHp = 9999;
      radius = 34;
      shadowScale = 0.68;
      isDummy = true;
    } else if (kind === 'shell_chick') {
      maxHp = 125;
      shadowScale = 0.6;
    } else if (kind === 'polka_ladybug') {
      maxHp = 160;
      radius = 35;
      shadowScale = 0.68;
    } else if (kind === 'leaf_spirit') {
      maxHp = 215;
      radius = 34;
      shadowScale = 0.66;
    } else if (kind === 'lilac_bat') {
      maxHp = 190;
      shadowScale = 0.56;
    } else if (kind === 'aqua_slime') {
      maxHp = 240;
      shadowScale = 0.64;
    } else if (kind === 'bubble_shooter') {
      maxHp = 225;
      shadowScale = 0.62;
    } else if (kind === 'flame_charger') {
      maxHp = 310;
      radius = 38;
      shadowScale = 0.72;
    } else if (kind === 'thunder_sheep_king') {
      maxHp = 5200;
      radius = 60;
      shadowScale = 1.28;
      isBoss = true;
    }

    if (isElite && !isBoss && !isDummy) {
      maxHp = Math.round(maxHp * 3.6);
      radius = Math.round(radius * 1.28);
      shadowScale *= 1.32;
    }

    shadow.scale.set(shadowScale, shadowScale * 0.85);
    const barW = isBoss ? 88 : isElite ? 68 : 54;
    const barY = isBoss ? -145 : isElite ? -124 : -98;
    hpBarBg.roundRect(-barW / 2, barY, barW, 8, 4).fill({ color: 0x35273d, alpha: 0.72 });
    hpBarBg.visible = !isBoss;
    hpBarFill.visible = !isBoss;

    if (eliteAura) root.addChild(shadow, eliteAura, body, flash, hpBarBg, hpBarFill);
    else root.addChild(shadow, body, flash, hpBarBg, hpBarFill);

    if (isElite) {
      const badge = new BitmapText({
        text: '★ 菁英',
        style: { fontFamily: 'CombatDamageFont', fontSize: 15 },
      });
      badge.anchor.set(0.5);
      badge.position.set(0, barY - 12);
      badge.tint = 0xfde047;
      root.addChild(badge);
    }

    root.position.set(x, y);
    root.zIndex = y;
    this.actorLayer.addChild(root);

    const m: MonsterEntity = {
      id: this.nextMonsterId++,
      kind,
      name: (isElite ? '★ ' : '') + names[kind],
      isBoss,
      isDummy,
      isElite,
      phase2: false,
      spawnX: x,
      spawnY: y,
      respawnSec,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      naturalFacing: asset.naturalFacing,
      hp: maxHp,
      maxHp,
      radius,
      baseScale: asset.scale * eliteScale,
      alive: true,
      respawnTimer: 0,
      hitFlash: 0,
      wobble: 0,
      aiTimer: Math.random() * 4.2,
      walkPhase: Math.random() * Math.PI * 2,
      tiltAngle: 0,
      strafeSign: Math.random() > 0.5 ? 1 : -1,
      attackCooldown: 1.4 + Math.random() * 1.2,
      chargeDirX: 1,
      chargeDirY: 0,
      chargeWindup: 0,
      chargeDash: 0,
      root,
      shadow,
      eliteAura,
      body,
      flash,
      hpBarBg,
      hpBarFill,
    };
    this.updateMonsterHpBar(m);
    return m;
  }

  private updateMonsterHpBar(m: MonsterEntity): void {
    if (m.isBoss || !m.alive) {
      m.hpBarBg.visible = false;
      m.hpBarFill.visible = false;
      return;
    }
    const show = m.isDummy || m.isElite || m.hp < m.maxHp;
    m.hpBarBg.visible = show;
    m.hpBarFill.visible = show;
    if (!show) return;

    const ratio = Math.max(0, Math.min(1, m.hp / m.maxHp));
    const barW = m.isElite ? 68 : 54;
    const barY = m.isElite ? -124 : -98;
    m.hpBarFill.clear();
    if (ratio > 0) {
      m.hpBarFill
        .roundRect(-barW / 2 + 1.5, barY + 1.5, (barW - 3) * ratio, 5, 3)
        .fill({ color: m.isDummy ? 0xfacc15 : m.isElite ? 0xc084fc : 0xfb7185 });
    }
  }

  private insideRect(x: number, y: number, r: RectArea, margin = 0): boolean {
    return (
      x >= r.x + margin &&
      x <= r.x + r.w - margin &&
      y >= r.y + margin &&
      y <= r.y + r.h - margin
    );
  }

  private resolveCollisions(x: number, y: number, entityRadius: number): [number, number] {
    let rx = x;
    let ry = y;

    // 1. Solid Props
    for (const c of this.propColliders) {
      const dx = rx - c.x;
      const dy = (ry - c.y) * 1.38;
      const dist = Math.hypot(dx, dy);
      const minD = c.radius + entityRadius;
      if (dist < minD) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : 1;
        const push = minD - dist;
        rx += nx * push;
        ry += (ny * push) / 1.38;
      }
    }

    // 2. Water Rectangles (unless standing safely on a wooden bridge!)
    if (this.currentZone.waterRects) {
      const onBridge = this.currentZone.bridgeRects?.some((br) => this.insideRect(rx, ry, br, -8));
      if (!onBridge) {
        for (const wr of this.currentZone.waterRects) {
          if (
            rx > wr.x - entityRadius &&
            rx < wr.x + wr.w + entityRadius &&
            ry > wr.y - entityRadius &&
            ry < wr.y + wr.h + entityRadius
          ) {
            const dLeft = Math.abs(rx - (wr.x - entityRadius));
            const dRight = Math.abs(wr.x + wr.w + entityRadius - rx);
            const dTop = Math.abs(ry - (wr.y - entityRadius));
            const dBottom = Math.abs(wr.y + wr.h + entityRadius - ry);
            const m = Math.min(dLeft, dRight, dTop, dBottom);
            if (m === dLeft) rx = wr.x - entityRadius;
            else if (m === dRight) rx = wr.x + wr.w + entityRadius;
            else if (m === dTop) ry = wr.y - entityRadius;
            else ry = wr.y + wr.h + entityRadius;
          }
        }
      }
    }

    return [rx, ry];
  }

  // ==================== Public HUD / UI / Tech Tree / Quest Actions ====================
  toggleAutoMode(): boolean {
    this.autoMode = !this.autoMode;
    if (this.autoMode) {
      this.autoAnchorX = this.heroX;
      this.autoAnchorY = this.heroY;
      this.rangePreviewTimer = 1.6;
      this.onToast('自動戰鬥 AUTO 已開啟');
    } else {
      this.onToast('自動戰鬥已關閉');
    }
    this.pushHudSnapshot(true);
    return this.autoMode;
  }

  setAutoRange(range: number): void {
    this.autoRange = Math.max(180, Math.min(900, range));
    this.rangePreviewTimer = 1.4;
    this.pushHudSnapshot(true);
  }

  allocateStat(stat: 'str' | 'int' | 'agi'): boolean {
    if (this.stats.statPoints <= 0) return false;
    this.stats.statPoints--;
    this.stats[stat]++;
    if (stat === 'str') {
      this.stats.maxHp += 14;
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 14);
    }
    this.sound.playLoot(true);
    this.pushHudSnapshot(true);
    return true;
  }

  setAutoAllocate(val: boolean): void {
    this.stats.autoAllocate = val;
    if (val && this.stats.statPoints > 0) this.runAutoAllocate();
    this.pushHudSnapshot(true);
  }

  private runAutoAllocate(): void {
    const order: Array<'str' | 'int' | 'agi'> = ['str', 'int', 'agi'];
    let idx = 0;
    while (this.stats.statPoints > 0) {
      const k = order[idx % 3];
      this.stats[k]++;
      if (k === 'str') {
        this.stats.maxHp += 14;
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 14);
      }
      this.stats.statPoints--;
      idx++;
    }
  }

  enhanceWeapon(): boolean {
    const coinCost = 20 + this.stats.weaponLevel * 15;
    const gemCost = 1 + Math.floor(this.stats.weaponLevel / 2);
    if (this.stats.coins < coinCost || this.stats.gems < gemCost) return false;
    this.stats.coins -= coinCost;
    this.stats.gems -= gemCost;
    this.stats.weaponLevel++;
    this.sound.playLevelUp();
    this.vfx.spawnSparkBurst(this.heroX, this.heroY - 36, 26, 0x67e8f9, 220, 0.45);
    this.vfx.spawnDamageText(
      this.heroX,
      this.heroY - 64,
      `結晶刃 +${this.stats.weaponLevel}!`,
      0x67e8f9,
      1.2
    );
    this.pushHudSnapshot(true);
    return true;
  }

  enhanceAmulet(): boolean {
    const coinCost = 18 + this.stats.amuletLevel * 14;
    const gemCost = 1 + Math.floor(this.stats.amuletLevel / 2);
    if (this.stats.coins < coinCost || this.stats.gems < gemCost) return false;
    this.stats.coins -= coinCost;
    this.stats.gems -= gemCost;
    this.stats.amuletLevel++;
    this.stats.maxHp += 45;
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 45);
    this.sound.playLevelUp();
    this.vfx.spawnSparkBurst(this.heroX, this.heroY - 36, 24, 0x6ee7b7, 210, 0.42);
    this.vfx.spawnDamageText(
      this.heroX,
      this.heroY - 64,
      `守護符 +${this.stats.amuletLevel}!`,
      0x6ee7b7,
      1.15
    );
    this.pushHudSnapshot(true);
    return true;
  }

  unlockTechNode(nodeId: TechNodeId): boolean {
    if (!canUnlockNode(nodeId, this.unlockedTechs, this.stats.techPoints)) return false;
    const def = TECH_NODE_MAP.get(nodeId)!;
    this.stats.techPoints -= def.cost;
    this.unlockedTechs.add(nodeId);

    if (nodeId === 'surv_2') {
      this.dodgeCharges = 2;
    } else if (nodeId === 'surv_5') {
      const bonus = Math.round(this.stats.maxHp * 0.4);
      this.stats.maxHp += bonus;
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + bonus);
    }

    this.sound.playLevelUp();
    this.vfx.spawnLevelUpPillar(this.heroX, this.heroY);
    this.onToast(`✦ 習得科技樹節點：【${def.name}】`);
    this.pushHudSnapshot(true);
    return true;
  }

  resetTechTree(): void {
    let refund = 0;
    for (const id of this.unlockedTechs) {
      const def = TECH_NODE_MAP.get(id);
      if (def) refund += def.cost;
    }
    if (refund === 0) return;
    if (this.unlockedTechs.has('surv_5')) {
      this.stats.maxHp = Math.max(200, Math.round(this.stats.maxHp / 1.4));
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp);
    }
    this.unlockedTechs.clear();
    this.stats.techPoints += refund;
    this.dodgeCharges = 1;
    this.sound.playPortal();
    this.onToast(`已重置科技樹並返還 ${refund} 星核點數`);
    this.pushHudSnapshot(true);
  }

  claimQuestReward(): boolean {
    const reward = this.quests.claim();
    if (!reward) return false;
    this.stats.techPoints += reward.techPoints;
    this.stats.coins += reward.coins;
    this.stats.gems += reward.gems;
    this.grantExp(reward.exp);
    this.sound.playLevelUp();
    this.vfx.spawnSparkBurst(this.heroX, this.heroY - 40, 32, 0xfde047, 250, 0.5);
    this.vfx.spawnDamageText(
      this.heroX,
      this.heroY - 72,
      `+${reward.techPoints} 星核!`,
      0xfde047,
      1.3
    );
    this.onToast(`懸賞完成！獲得 ${reward.techPoints} 星核、${reward.coins} 金幣、${reward.gems} 星石`);
    this.pushHudSnapshot(true);
    return true;
  }

  private getMaxDodgeCharges(): number {
    return this.unlockedTechs.has('surv_2') ? 2 : 1;
  }

  // ==================== Main Ticker ====================
  private tick(rawDt: number): void {
    if (rawDt <= 0) return;
    const instFps = 1 / rawDt;
    this.fpsAvg = this.fpsAvg * 0.92 + instFps * 0.08;

    this.vfx.update(rawDt);
    this.updateCamera(rawDt);

    for (const wt of this.waterTilings) {
      wt.tilePosition.x += 12 * rawDt;
      wt.tilePosition.y += 7 * rawDt;
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= rawDt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.rangePreviewTimer > 0) this.rangePreviewTimer -= rawDt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.drawAutoRangeCircle();
      this.pushHudSnapshot(false);
      return;
    }

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      if (this.slowMoTimer <= 0) this.timeScale = 1;
    }
    const simDt = rawDt * this.timeScale;

    this.stepSimulation(simDt, rawDt);
    this.pushHudSnapshot(false);
  }

  private stepSimulation(dt: number, rawDt: number): void {
    // Active Buff Timers
    if (this.buffSpeedTimer > 0) this.buffSpeedTimer = Math.max(0, this.buffSpeedTimer - rawDt);
    if (this.buffCdrTimer > 0) this.buffCdrTimer = Math.max(0, this.buffCdrTimer - rawDt);
    if (this.buffShieldTimer > 0) this.buffShieldTimer = Math.max(0, this.buffShieldTimer - rawDt);
    if (this.chainLightningCd > 0) this.chainLightningCd = Math.max(0, this.chainLightningCd - dt);
    if (this.reviveCooldown > 0) this.reviveCooldown = Math.max(0, this.reviveCooldown - rawDt);

    const baseCdr = 1 + Math.min(0.38, (this.stats.agi - 10) * 0.015);
    const cdrScale = baseCdr * (this.buffCdrTimer > 0 ? 3.2 : 1);
    for (const id of [1, 2, 3, 4] as SkillId[]) {
      if (this.skillCooldowns[id] > 0) {
        this.skillCooldowns[id] = Math.max(0, this.skillCooldowns[id] - dt * cdrScale);
      }
    }

    const maxCharges = this.getMaxDodgeCharges();
    if (this.dodgeCharges < maxCharges) {
      this.dodgeRecharge += dt;
      if (this.dodgeRecharge >= this.dodgeMaxCooldown) {
        this.dodgeRecharge = 0;
        this.dodgeCharges++;
      }
      this.dodgeCooldown = this.dodgeCharges === 0 ? this.dodgeMaxCooldown - this.dodgeRecharge : 0;
    } else {
      this.dodgeCooldown = 0;
      this.dodgeRecharge = 0;
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    const heroScreen = this.worldToScreen(this.heroX, this.heroY);
    const input = this.input.consumeSnapshot(heroScreen.x, heroScreen.y);

    if (input.isManualMoving) {
      this.autoAnchorX = this.heroX;
      this.autoAnchorY = this.heroY;
    }

    this.updateHero(dt, rawDt, input);
    this.updateSpiralOrbs(dt);
    this.updateMirrorClones(dt);
    this.updateSkill4Vortex(dt);
    this.updateHeroProjectiles(dt);
    this.updateDodgeBombs(dt);
    this.updateBurningFields(dt);
    this.updateMonsters(dt);
    this.updateEnemyProjectiles(dt);
    this.updateTelegraphs(dt);
    this.updateLootDrops(dt);
    this.updateInteractables(dt);
    this.updateTowerMode(dt);
    this.updateAmbientPetals(rawDt);
    this.drawAutoRangeCircle();
  }

  // ==================== Hero Procedural Action Rig & Combat ====================
  private getBaseAttackDamage(): number {
    const weaponMul = 1 + this.stats.weaponLevel * 0.16;
    return Math.round((24 + this.stats.str * 3.5) * weaponMul);
  }

  private getSkillPower(): number {
    const weaponMul = 1 + this.stats.weaponLevel * 0.16;
    const starBoost = this.unlockedTechs.has('star_1') ? 1.3 : 1.0;
    return (26 + this.stats.int * 4.2 + this.stats.str * 1.2) * weaponMul * starBoost;
  }

  private getCritChance(): number {
    const starCrit = this.unlockedTechs.has('star_1') ? 0.12 : 0;
    return Math.min(0.68, 0.14 + (this.stats.agi - 10) * 0.015 + starCrit);
  }

  private updateHero(dt: number, rawDt: number, input: InputSnapshot): void {
    let autoMoveX = 0;
    let autoMoveY = 0;
    let autoAttack = false;
    let autoDodge = false;
    let autoSkill: SkillId | null = null;

    if (this.autoMode && !input.isManualMoving) {
      const ai = this.computeAutoDecision();
      autoMoveX = ai.mx;
      autoMoveY = ai.my;
      autoAttack = ai.attack;
      autoDodge = ai.dodge;
      autoSkill = ai.skill;
    }

    const wantMoveX = input.isManualMoving ? input.moveX : autoMoveX;
    const wantMoveY = input.isManualMoving ? input.moveY : autoMoveY;
    const wantDodge = input.dodgePressed || autoDodge;
    const wantSkill = input.skillPressed ?? autoSkill;
    const wantAttack = input.attackPressed || input.attackHeld || autoAttack;

    if (
      wantDodge &&
      this.dodgeCharges > 0 &&
      this.actionState !== 'dodge' &&
      this.actionState !== 'skill4'
    ) {
      this.startDodge(wantMoveX, wantMoveY);
    } else if (wantSkill && this.skillCooldowns[wantSkill] <= 0 && this.actionState !== 'skill4') {
      this.castSkill(wantSkill, input);
    } else if (wantAttack && this.actionState === 'idle') {
      this.startBasicAttack(input, wantMoveX, wantMoveY);
    }

    const speedBuff = this.buffSpeedTimer > 0 ? 1.35 : 1;
    const moveSpeed = (295 + Math.min(95, (this.stats.agi - 10) * 4)) * speedBuff;
    const heroAsset = this.assets.sprites.hero;
    const faceSign = this.heroFacing * heroAsset.naturalFacing;

    let bodyAlpha = 1;
    let bodyRotOverride: number | null = null;
    let scaleXOverride: number | null = null;
    let scaleYOverride: number | null = null;
    let bladeAngle = this.heroFacing > 0 ? -0.35 : Math.PI + 0.35;
    let bladeAlpha = 0.25 + Math.min(0.4, this.stats.weaponLevel * 0.04);
    let bladeScale = 0.44 + Math.min(0.24, this.stats.weaponLevel * 0.025);

    if (this.actionState === 'idle') {
      this.heroVx = wantMoveX * moveSpeed;
      this.heroVy = wantMoveY * moveSpeed * 0.84;
      if (Math.hypot(wantMoveX, wantMoveY) > 0.08) {
        if (Math.abs(wantMoveX) > 0.08) this.heroFacing = wantMoveX >= 0 ? 1 : -1;
        const len = Math.hypot(wantMoveX, wantMoveY);
        this.aimDirX = wantMoveX / len;
        this.aimDirY = wantMoveY / len;
      }
    } else if (this.actionState === 'dodge') {
      this.actionTimer += dt;
      const t = Math.min(1, this.actionTimer / this.actionDuration);
      bodyRotOverride = this.heroFacing * t * Math.PI * 2;
      scaleXOverride = faceSign * heroAsset.scale * 0.92;
      scaleYOverride = heroAsset.scale * 0.84;
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.036;
        this.vfx.spawnAfterimage(
          this.heroBody.texture,
          this.heroX,
          this.heroY - this.heroZ,
          scaleXOverride,
          scaleYOverride,
          this.heroBody.anchor.x,
          this.heroBody.anchor.y,
          0x6ee7b7,
          0.2,
          0.6,
          bodyRotOverride
        );
      }
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = 'idle';
      }
    } else if (this.actionState === 'attack') {
      const atkSpdMul =
        (1 + Math.min(0.45, (this.stats.agi - 10) * 0.02)) *
        (this.unlockedTechs.has('gale_1') ? 1.35 : 1) *
        (this.buffSpeedTimer > 0 ? 1.85 : 1);
      this.actionTimer += dt * atkSpdMul;
      const t = Math.min(1, this.actionTimer / this.actionDuration);
      this.heroVx *= Math.pow(0.84, dt * 60);
      this.heroVy *= Math.pow(0.84, dt * 60);

      const aimAngle = Math.atan2(this.aimDirY, this.aimDirX);
      bladeAlpha = 0.95;
      bladeScale = 0.68 + (this.unlockedTechs.has('gale_1') ? 0.16 : 0);

      if (this.comboStep === 1) {
        // Combo 1: Forward lean + high-to-low slash
        const swing = Math.sin(t * Math.PI);
        bodyRotOverride = this.heroFacing * 0.32 * swing;
        scaleXOverride = faceSign * heroAsset.scale * (1 + swing * 0.12);
        scaleYOverride = heroAsset.scale * (1 - swing * 0.08);
        bladeAngle = aimAngle + (-1.1 + t * 2.2) * this.heroFacing;
      } else if (this.comboStep === 2) {
        // Combo 2: Reverse backhand sweep
        const swing = Math.sin(t * Math.PI);
        bodyRotOverride = this.heroFacing * (-0.28 + t * 0.48);
        scaleXOverride = faceSign * heroAsset.scale * (1 + swing * 0.14);
        scaleYOverride = heroAsset.scale * (1 - swing * 0.07);
        bladeAngle = aimAngle + (1.2 - t * 2.4) * this.heroFacing;
      } else {
        // Combo 3: Hop + full 360-degree spin!
        this.heroZ = Math.sin(t * Math.PI) * 26;
        bodyRotOverride = this.heroFacing * t * Math.PI * 2;
        scaleXOverride = faceSign * heroAsset.scale * 1.12;
        scaleYOverride = heroAsset.scale * 0.92;
        bladeAngle = aimAngle + t * Math.PI * 2.6 * this.heroFacing;
        bladeScale *= 1.25;
      }

      if (!this.attackHitDone && t >= 0.22) {
        this.attackHitDone = true;
        this.executeBasicAttackHit();
      }
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = 'idle';
        this.heroZ = 0;
      }
    } else if (this.actionState === 'skill1') {
      // 蒼嵐閃影: Crouch squash windup -> hyper-stretch dash
      this.actionTimer += dt;
      if (this.actionTimer < 0.055) {
        this.heroVx = 0;
        this.heroVy = 0;
        scaleXOverride = faceSign * heroAsset.scale * 1.38;
        scaleYOverride = heroAsset.scale * 0.62;
        bodyRotOverride = this.heroFacing * 0.25;
      } else {
        if (!this.skill1Dashed) {
          this.skill1Dashed = true;
          this.heroVx = this.dashDirX * 1950;
          this.heroVy = this.dashDirY * 1580;
          this.sound.playSkill1Dash();
          this.vfx.spawnGroundRing(this.heroX, this.heroY, 0x67e8f9, 0.35, 1.5, 0.36, 6);
          const ropeCoords: Array<{ x: number; y: number }> = [];
          for (let i = 0; i <= 10; i++) {
            const d = (i / 10) * 300;
            const wiggle = Math.sin(i * 1.4) * 14;
            ropeCoords.push({
              x: this.heroX + this.dashDirX * d - this.dashDirY * wiggle,
              y: this.heroY - 26 + this.dashDirY * d * 0.82 + this.dashDirX * wiggle,
            });
          }
          this.vfx.spawnRopeTrail(ropeCoords, 0x38bdf8, 0.34);
        }
        scaleXOverride = faceSign * heroAsset.scale * 1.44;
        scaleYOverride = heroAsset.scale * 0.72;
        bodyRotOverride = this.heroFacing * 0.32;
        bladeAngle = Math.atan2(this.dashDirY, this.dashDirX);
        bladeAlpha = 1;
        bladeScale = 0.85;

        this.afterimageTimer -= dt;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 0.02;
          this.vfx.spawnAfterimage(
            this.heroBody.texture,
            this.heroX,
            this.heroY - this.heroZ,
            scaleXOverride,
            scaleYOverride,
            this.heroBody.anchor.x,
            this.heroBody.anchor.y,
            0x38bdf8,
            0.28,
            0.78,
            bodyRotOverride
          );
        }
        this.checkSkill1CorridorHits();
      }
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = 'idle';
        this.heroVx *= 0.22;
        this.heroVy *= 0.22;
      }
    } else if (this.actionState === 'skill2') {
      // 星花螺旋破: Hands-up charge shake -> forceful forward throw + recoil!
      this.actionTimer += dt;
      if (this.actionTimer < 0.11) {
        this.heroVx = 0;
        this.heroVy = 0;
        scaleXOverride = faceSign * heroAsset.scale * 0.86;
        scaleYOverride = heroAsset.scale * 1.18;
        bodyRotOverride = Math.sin(this.actionTimer * 95) * 0.08;
        this.heroOverheadOrb.visible = true;
        this.heroOverheadOrb.scale.set(0.3 + (this.actionTimer / 0.11) * 0.55);
        this.heroOverheadOrb.rotation += rawDt * 24;
      } else {
        this.heroOverheadOrb.visible = false;
        if (!this.skill2Thrown) {
          this.skill2Thrown = true;
          this.heroVx = -this.aimDirX * 260;
          this.heroVy = -this.aimDirY * 210;
          this.launchSkill2Orb();
        }
        this.heroVx *= 0.82;
        this.heroVy *= 0.82;
        bodyRotOverride = this.heroFacing * 0.26;
        scaleXOverride = faceSign * heroAsset.scale * 1.12;
        scaleYOverride = heroAsset.scale * 0.9;
      }
      if (this.actionTimer >= this.actionDuration) {
        this.heroOverheadOrb.visible = false;
        this.actionState = 'idle';
      }
    } else if (this.actionState === 'skill3') {
      // 鏡華分影: Stealth flicker while clones dash -> Hero appears high and dive-slashes down!
      this.actionTimer += dt;
      if (this.actionTimer < 0.44) {
        bodyAlpha = 0.16;
        this.heroVx = 0;
        this.heroVy = 0;
      } else {
        bodyAlpha = 1;
        const diveT = Math.min(1, (this.actionTimer - 0.44) / 0.22);
        this.heroZ = (1 - diveT * diveT) * 145;
        bodyRotOverride = this.heroFacing * (0.35 * (1 - diveT));
        bladeAngle = Math.atan2(this.aimDirY, this.aimDirX) + 0.4;
        bladeAlpha = 1;
        bladeScale = 0.92;
        if (diveT >= 0.72 && !this.skill3DiveDone) {
          this.skill3DiveDone = true;
          this.executeSkill3DiveSlam();
        }
      }
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = 'idle';
        this.heroZ = 0;
        this.heroBody.alpha = 1;
      }
    } else if (this.actionState === 'skill4') {
      // 星河螺旋崩: High Skyward Leap + Mid-Air Spin + Meteor Landing Squash!
      this.actionTimer += dt;
      const t = this.actionTimer;
      if (t < 0.36) {
        const up = Math.sin((t / 0.36) * (Math.PI * 0.5));
        this.heroZ = up * 185;
        bodyRotOverride = this.heroFacing * t * 14;
        scaleXOverride = faceSign * heroAsset.scale * 0.92;
        scaleYOverride = heroAsset.scale * 1.1;
      } else if (t < 0.58) {
        this.heroZ = 185;
        bodyRotOverride = this.heroFacing * t * 24;
        bladeAlpha = 1;
        bladeScale = 0.95;
      } else if (t < 0.7) {
        const down = (t - 0.58) / 0.12;
        this.heroZ = Math.max(0, 185 * (1 - down * down));
        bodyRotOverride = this.heroFacing * 0.25;
      } else {
        this.heroZ = 0;
        const rec = (t - 0.7) / 0.16;
        scaleXOverride = faceSign * heroAsset.scale * (1.36 - rec * 0.36);
        scaleYOverride = heroAsset.scale * (0.64 + rec * 0.36);
      }
      this.heroVx = 0;
      this.heroVy = 0;
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = 'idle';
        this.heroZ = 0;
      }
    }

    // Integrate Hero position + Z-leap gravity
    this.heroX += this.heroVx * dt;
    this.heroY += this.heroVy * dt;
    if (this.actionState !== 'skill3' && this.actionState !== 'skill4' && this.actionState !== 'attack') {
      if (this.heroZ > 0 || this.heroVz !== 0) {
        this.heroVz -= 1300 * dt;
        this.heroZ += this.heroVz * dt;
        if (this.heroZ <= 0) {
          this.heroZ = 0;
          this.heroVz = 0;
        }
      }
    }

    // Collisions + Zone Bounds
    [this.heroX, this.heroY] = this.resolveCollisions(this.heroX, this.heroY, 20);
    const padX = 48;
    const padY = 44;
    this.heroX = Math.max(
      -this.currentZone.halfW + padX,
      Math.min(this.currentZone.halfW - padX, this.heroX)
    );
    this.heroY = Math.max(
      -this.currentZone.halfH + padY,
      Math.min(this.currentZone.halfH - padY, this.heroY)
    );

    // Idle Breathing + Walk Bounce & Tilt + Hurt Recoil
    this.heroAnimTime += rawDt;
    const speed = Math.hypot(this.heroVx, this.heroVy);
    const moving = speed > 28;
    const sxBase = heroAsset.scale;

    let hop = 0;
    let scaleX = scaleXOverride ?? faceSign * sxBase;
    let scaleY = scaleYOverride ?? sxBase;
    let targetTilt = bodyRotOverride ?? 0;

    if (this.heroHurtTimer > 0) {
      this.heroHurtTimer = Math.max(0, this.heroHurtTimer - rawDt);
      if (bodyRotOverride === null) targetTilt = -this.heroFacing * 0.28;
    } else if (this.actionState === 'idle') {
      if (moving) {
        this.heroWalkPhase += rawDt * (this.buffSpeedTimer > 0 ? 19 : 15);
        const s = Math.sin(this.heroWalkPhase);
        hop = Math.abs(s) * 9.5;
        const bounceSquash = 1 - Math.abs(s) * 0.055;
        scaleX = faceSign * sxBase * (2 - bounceSquash);
        scaleY = sxBase * bounceSquash;
        targetTilt = Math.max(-0.12, Math.min(0.12, this.heroVx / 2600)) + s * 0.065;
      } else {
        const breath = Math.sin(this.heroAnimTime * 3.4);
        scaleY = sxBase * (1 + breath * 0.036);
        scaleX = faceSign * sxBase * (1 - breath * 0.022);
        targetTilt = Math.sin(this.heroAnimTime * 1.7) * 0.02;
      }
    }

    if (bodyRotOverride !== null) {
      this.heroTilt = bodyRotOverride;
    } else {
      this.heroTilt += (targetTilt - this.heroTilt) * Math.min(1, rawDt * 16);
    }

    this.heroRoot.position.set(this.heroX, this.heroY);
    this.heroRoot.zIndex = this.heroY;
    this.heroBody.alpha = bodyAlpha;
    this.heroBody.position.set(0, -this.heroZ - hop);
    this.heroBody.scale.set(scaleX, scaleY);
    this.heroBody.rotation = this.heroTilt;
    this.heroFlash.position.copyFrom(this.heroBody.position);
    this.heroFlash.scale.copyFrom(this.heroBody.scale);
    this.heroFlash.rotation = this.heroTilt;

    // Attached Glowing Light-Blade
    this.heroBlade.visible = bodyAlpha > 0.4;
    this.heroBlade.position.set(this.heroFacing * 10, -34 - this.heroZ - hop);
    this.heroBlade.rotation = bladeAngle;
    this.heroBlade.alpha = bladeAlpha;
    this.heroBlade.scale.set(bladeScale);
    this.heroBlade.tint = this.buffSpeedTimer > 0 ? 0xfde047 : 0x67e8f9;

    const shadowShrink = Math.max(0.32, 1 - (this.heroZ + hop * 0.4) / 245);
    this.heroShadow.scale.set(0.68 * shadowShrink, 0.62 * shadowShrink);

    if (this.heroHitFlash > 0) {
      this.heroHitFlash = Math.max(0, this.heroHitFlash - rawDt * 8);
      this.heroFlash.alpha = this.heroHitFlash;
    } else {
      this.heroFlash.alpha = 0;
    }
  }

  private resolveAimDirection(
    input: InputSnapshot,
    moveX: number,
    moveY: number
  ): [number, number] {
    if (input.hasAimOverride) return [input.aimDirX, input.aimDirY];
    if (Math.hypot(moveX, moveY) > 0.15) {
      const len = Math.hypot(moveX, moveY);
      return [moveX / len, moveY / len];
    }
    const nearest = this.findNearestMonster(this.heroX, this.heroY, 340);
    if (nearest) {
      const dx = nearest.x - this.heroX;
      const dy = nearest.y - this.heroY;
      const len = Math.hypot(dx, dy) || 1;
      return [dx / len, dy / len];
    }
    return [this.aimDirX, this.aimDirY];
  }

  private startDodge(moveX: number, moveY: number): void {
    this.dodgeCharges = Math.max(0, this.dodgeCharges - 1);
    this.invulnTimer = this.unlockedTechs.has('surv_2') ? 0.44 : 0.32;
    this.actionState = 'dodge';
    this.actionTimer = 0;
    this.actionDuration = 0.22;

    const len = Math.hypot(moveX, moveY);
    if (len > 0.1) {
      this.dashDirX = moveX / len;
      this.dashDirY = moveY / len;
    } else {
      this.dashDirX = this.heroFacing;
      this.dashDirY = 0;
    }
    if (Math.abs(this.dashDirX) > 0.05) {
      this.heroFacing = this.dashDirX >= 0 ? 1 : -1;
    }

    // Tech Tree: gale_2 leaves an explosive cyan afterimage decoy at dodge origin!
    if (this.unlockedTechs.has('gale_2')) {
      const heroAsset = this.assets.sprites.hero;
      const decoy = new Sprite(heroAsset.texture);
      decoy.anchor.set(heroAsset.anchorX, heroAsset.anchorY);
      decoy.scale.set(this.heroFacing * heroAsset.naturalFacing * heroAsset.scale, heroAsset.scale);
      decoy.tint = 0x38bdf8;
      decoy.alpha = 0.78;
      decoy.blendMode = 'add';
      decoy.position.set(this.heroX, this.heroY);
      decoy.zIndex = this.heroY;
      this.actorLayer.addChild(decoy);
      this.dodgeBombs.push({
        x: this.heroX,
        y: this.heroY,
        timer: 0.52,
        damage: this.getSkillPower() * 1.35,
        sprite: decoy,
      });
    }

    this.heroVx = this.dashDirX * 790;
    this.heroVy = this.dashDirY * 660;
    this.afterimageTimer = 0;
    this.sound.playDodge();
    this.vfx.spawnGroundRing(this.heroX, this.heroY, 0x6ee7b7, 0.25, 0.95, 0.25, 4);
    this.vfx.spawnSparkBurst(this.heroX, this.heroY - 22, 10, 0xa7f3d0, 180, 0.32);
  }

  private startBasicAttack(input: InputSnapshot, moveX: number, moveY: number): void {
    const [dx, dy] = this.resolveAimDirection(input, moveX, moveY);
    this.aimDirX = dx;
    this.aimDirY = dy;
    if (Math.abs(dx) > 0.05) this.heroFacing = dx >= 0 ? 1 : -1;

    this.comboStep = (this.comboStep % 3) + 1;
    this.comboResetTimer = 0.78;
    this.actionState = 'attack';
    this.actionTimer = 0;
    this.actionDuration = this.comboStep === 3 ? 0.25 : 0.17;
    this.attackHitDone = false;

    this.heroVx = dx * (this.comboStep === 3 ? 230 : 155);
    this.heroVy = dy * (this.comboStep === 3 ? 180 : 125);
    this.sound.playSlash(this.comboStep);
  }

  private executeBasicAttackHit(): void {
    const isFinisher = this.comboStep === 3;
    const rangeBoost = this.unlockedTechs.has('gale_1') ? 1.25 : 1.0;
    const reach = (isFinisher ? 136 : 114) * rangeBoost;
    const hitCx = this.heroX + this.aimDirX * (isFinisher ? 20 : 50);
    const hitCy = this.heroY + this.aimDirY * (isFinisher ? 14 : 38);
    const baseAngle = Math.atan2(this.aimDirY, this.aimDirX);

    // Sweeping Crescent Wave + MeshRope arc
    const waveScale = (isFinisher ? 0.85 : 0.56) * rangeBoost;
    this.vfx.spawnCrescentWave(
      this.heroX + this.aimDirX * 36,
      this.heroY - 28 + this.aimDirY * 24,
      baseAngle,
      this.comboStep === 2 ? 0xa5f3fc : 0x38bdf8,
      waveScale * 0.8,
      waveScale * 1.15,
      this.aimDirX * 95,
      this.aimDirY * 70,
      0.19,
      isFinisher ? 9 * this.heroFacing : 0
    );

    const arcPts: Array<{ x: number; y: number }> = [];
    const span = isFinisher ? Math.PI * 1.75 : Math.PI * 0.96;
    const dirSign = this.comboStep === 2 ? -1 : 1;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const a = baseAngle + dirSign * (-span * 0.5 + span * t);
      arcPts.push({
        x: this.heroX + Math.cos(a) * (reach * 0.78),
        y: this.heroY - 26 + Math.sin(a) * (reach * 0.54),
      });
    }
    this.vfx.spawnRopeTrail(arcPts, isFinisher ? 0x38bdf8 : 0x67e8f9, 0.18);
    if (isFinisher) {
      this.vfx.spawnSpiralVortex(
        this.heroX,
        this.heroY - 12,
        0x67e8f9,
        0.75 * rangeBoost,
        1.6 * rangeBoost,
        0.28,
        16,
        true
      );
      this.vfx.spawnGroundRing(this.heroX, this.heroY, 0x67e8f9, 0.35, 1.35 * rangeBoost, 0.28, 6);

      // Tech Tree: gale_5 fires flying piercing sword wave at >= 15 Combo!
      if (this.unlockedTechs.has('gale_5') && this.comboCount >= 15) {
        const sp = new Sprite(this.assets.vfx.crescentWave);
        sp.anchor.set(0.5);
        sp.blendMode = 'add';
        sp.tint = 0x67e8f9;
        sp.rotation = baseAngle;
        sp.scale.set(0.62);
        sp.position.set(this.heroX + this.aimDirX * 40, this.heroY - 26);
        sp.zIndex = this.heroY;
        this.actorLayer.addChild(sp);
        this.heroProjectiles.push({
          kind: 'wave',
          x: this.heroX + this.aimDirX * 40,
          y: this.heroY + this.aimDirY * 26,
          vx: this.aimDirX * 680,
          vy: this.aimDirY * 540,
          age: 0,
          maxAge: 0.72,
          radius: 75,
          damage: this.getBaseAttackDamage() * 1.45,
          hitIds: new Set<number>(),
          sprite: sp,
        });
      }
    }

    const baseDmg =
      this.getBaseAttackDamage() * (isFinisher ? 1.68 : this.comboStep === 2 ? 1.16 : 1.0);
    let anyHit = false;
    let anyCrit = false;

    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dist = Math.hypot(m.x - hitCx, (m.y - hitCy) * 1.25);
      if (dist <= reach + m.radius) {
        const crit = this.damageMonster(
          m,
          baseDmg,
          this.aimDirX * (isFinisher ? 230 : 120),
          this.aimDirY * (isFinisher ? 180 : 90),
          isFinisher ? 180 : 45
        );
        anyHit = true;
        if (crit) anyCrit = true;
        if (this.unlockedTechs.has('surv_1') && this.stats.hp < this.stats.maxHp) {
          this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 3);
        }
      }
    }

    // Opening Golden Chests with basic slashes feels super snappy!
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(ch.x - hitCx, ch.y - hitCy) <= reach + 36) {
        this.openChest(ch);
      }
    }

    if (anyHit) {
      this.triggerHitstop(isFinisher ? 0.08 : 0.044);
      this.addDirectionalShake(this.aimDirX, this.aimDirY, isFinisher ? 9.5 : 4.5);
      this.sound.playHit(isFinisher, anyCrit);
    }
  }

  private castSkill(id: SkillId, input: InputSnapshot): void {
    let cd = SKILL_METAS[id].cooldown;
    if (id === 3 && this.unlockedTechs.has('gale_4')) {
      cd = Math.max(3.5, cd - 1.5);
    }
    this.skillCooldowns[id] = cd;

    const [dx, dy] = this.resolveAimDirection(input, input.moveX, input.moveY);
    this.aimDirX = dx;
    this.aimDirY = dy;
    if (Math.abs(dx) > 0.05) this.heroFacing = dx >= 0 ? 1 : -1;

    const heroAsset = this.assets.sprites.hero;

    if (id === 1) {
      this.actionState = 'skill1';
      this.actionTimer = 0;
      this.actionDuration = 0.22;
      this.invulnTimer = 0.3;
      this.dashDirX = dx;
      this.dashDirY = dy;
      this.heroVx = 0;
      this.heroVy = 0;
      this.afterimageTimer = 0;
      this.skill1HitIds.clear();
      this.skill1Dashed = false;
      this.vfx.spawnGroundRing(this.heroX, this.heroY, 0x67e8f9, 0.85, 0.25, 0.14, -8);
    } else if (id === 2) {
      this.actionState = 'skill2';
      this.actionTimer = 0;
      this.actionDuration = 0.28;
      this.skill2Thrown = false;
      this.sound.playSkill2Charge();
    } else if (id === 3) {
      this.actionState = 'skill3';
      this.actionTimer = 0;
      this.actionDuration = 0.66;
      this.invulnTimer = 0.65;
      this.skill3DiveDone = false;
      this.sound.playSkill3Cast();

      const target = this.findNearestMonster(this.heroX, this.heroY, 380);
      const cx = target ? target.x : this.heroX + dx * 130;
      const cy = target ? target.y : this.heroY + dy * 95;

      const cloneCount = this.unlockedTechs.has('gale_4') ? 5 : 3;
      const cloneTints = [0x67e8f9, 0xfda4af, 0xa5f3fc, 0x38bdf8, 0xfbcfe8];
      for (let c = 0; c < cloneCount; c++) {
        const slashesPerClone = cloneCount === 5 ? 2 : 3;
        for (let slash = 0; slash < slashesPerClone; slash++) {
          const ang = (c * 2.1 + slash * 1.9) + Math.random() * 0.4;
          const dist = 104;
          const sx = cx + Math.cos(ang) * dist;
          const sy = cy + Math.sin(ang) * dist * 0.72;
          const ex = cx - Math.cos(ang) * dist;
          const ey = cy - Math.sin(ang) * dist * 0.72;

          const sp = new Sprite(heroAsset.texture);
          sp.anchor.set(heroAsset.anchorX, heroAsset.anchorY);
          const cloneDir = ex >= sx ? 1 : -1;
          sp.scale.set(cloneDir * heroAsset.naturalFacing * heroAsset.scale, heroAsset.scale);
          sp.tint = cloneTints[c % cloneTints.length];
          sp.alpha = 0.78;
          sp.blendMode = 'add';
          sp.position.set(sx, sy);
          sp.zIndex = sy;
          this.actorLayer.addChild(sp);

          this.mirrorClones.push({
            x: sx,
            y: sy,
            startX: sx,
            startY: sy,
            endX: ex,
            endY: ey,
            delay: c * 0.04 + slash * 0.085,
            elapsed: 0,
            duration: 0.11,
            hitDone: false,
            trailSent: false,
            tint: cloneTints[c % cloneTints.length],
            sprite: sp,
          });
        }
      }
      this.vfx.spawnGroundRing(cx, cy, 0xfda4af, 0.35, 1.55, 0.45, -5);
    } else if (id === 4) {
      this.actionState = 'skill4';
      this.actionTimer = 0;
      this.actionDuration = 0.86;
      this.invulnTimer = 1.05;
      this.sound.playSkill4Vortex();

      const target = this.findNearestMonster(this.heroX, this.heroY, 340);
      const vx = target ? (this.heroX + target.x) * 0.5 : this.heroX + dx * 95;
      const vy = target ? (this.heroY + target.y) * 0.5 : this.heroY + dy * 70;
      const vortexScale = this.unlockedTechs.has('star_4') ? 1.5 : 1.0;

      this.skill4State = {
        active: true,
        x: vx,
        y: vy,
        elapsed: 0,
        pullEnd: 0.36,
        slowEnd: 0.58,
        detonated: false,
        slowMoApplied: false,
        tickAccum: 0,
        damageMultiplier: 1,
      };

      this.vfx.spawnSpiralVortex(vx, vy, 0x38bdf8, 0.6, 2.35 * vortexScale, 0.62, 16, true);
      this.vfx.spawnGroundRing(vx, vy, 0x67e8f9, 2.2 * vortexScale, 0.45, 0.58, -8);

      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const r = (130 + Math.random() * 140) * vortexScale;
        this.vfx.spawnAdditiveParticle({
          texture: i % 3 === 0 ? this.assets.vfx.starSpark : this.assets.vfx.glowOrb,
          x: vx + Math.cos(a) * r,
          y: vy + Math.sin(a) * r * 0.65,
          startScale: 0.52,
          endScale: 0.08,
          tint: i % 2 === 0 ? 0x38bdf8 : 0xf472b6,
          alpha: 0.95,
          life: 0.56,
          vortexCx: vx,
          vortexCy: vy,
          vortexPull: 340 * vortexScale,
        });
      }

      // Tech Tree: star_5 refreshes 50% CD on Skills 1-3 & grants 3s Star Shield!
      if (this.unlockedTechs.has('star_5')) {
        for (const sid of [1, 2, 3] as SkillId[]) {
          this.skillCooldowns[sid] *= 0.5;
        }
        this.buffShieldTimer = 3.0;
        this.vfx.spawnDamageText(this.heroX, this.heroY - 68, '奧義星盾!', 0xa5f3fc, 1.15);
      }
    }
  }

  private launchSkill2Orb(): void {
    const orbSprite = new Sprite(this.assets.vfx.spiralArc);
    orbSprite.anchor.set(0.5);
    orbSprite.blendMode = 'add';
    orbSprite.tint = 0x38bdf8;
    orbSprite.position.set(this.heroX + this.aimDirX * 36, this.heroY - 28 + this.aimDirY * 24);
    orbSprite.scale.set(0.6);
    orbSprite.zIndex = this.heroY + 20;
    this.actorLayer.addChild(orbSprite);

    this.spiralOrbs.push({
      x: this.heroX + this.aimDirX * 36,
      y: this.heroY + this.aimDirY * 24,
      vx: this.aimDirX * 560,
      vy: this.aimDirY * 450,
      age: 0,
      duration: 0.36,
      radius: 185,
      spin: 22,
      damage: this.getSkillPower() * 2.6,
      pulledTick: 0,
      sprite: orbSprite,
    });
    this.vfx.spawnGroundRing(this.heroX, this.heroY, 0x67e8f9, 0.3, 1.2, 0.28, 8);
  }

  private checkSkill1CorridorHits(): void {
    const dmg = this.getSkillPower() * 2.15;
    let hitAny = false;
    for (const m of this.monsters) {
      if (!m.alive || this.skill1HitIds.has(m.id)) continue;
      const dist = Math.hypot(m.x - this.heroX, (m.y - this.heroY) * 1.25);
      if (dist <= 98 + m.radius) {
        this.skill1HitIds.add(m.id);
        hitAny = true;
        this.damageMonster(m, dmg, this.dashDirX * 290, this.dashDirY * 220, 290);
        this.vfx.spawnSparkBurst(m.x, m.y - 28, 16, 0x67e8f9, 260, 0.48);
        this.vfx.spawnAdditiveParticle({
          texture: this.assets.vfx.starSpark,
          x: m.x,
          y: m.y - 30,
          startScale: 1.0,
          endScale: 0.1,
          tint: 0xffffff,
          life: 0.22,
          spin: 6,
        });

        // Tech Tree: gale_3 spawns 2 seeking mini-tornadoes on hit!
        if (this.unlockedTechs.has('gale_3') && this.skill1HitIds.size <= 2) {
          for (const side of [-1, 1]) {
            const sp = new Sprite(this.assets.vfx.spiralArc);
            sp.anchor.set(0.5);
            sp.blendMode = 'add';
            sp.tint = 0x67e8f9;
            sp.scale.set(0.62);
            sp.position.set(m.x, m.y - 18);
            sp.zIndex = m.y;
            this.actorLayer.addChild(sp);
            this.heroProjectiles.push({
              kind: 'tornado',
              x: m.x,
              y: m.y,
              vx: (-this.dashDirY * side + this.dashDirX * 0.5) * 240,
              vy: (this.dashDirX * side + this.dashDirY * 0.5) * 190,
              age: 0,
              maxAge: 1.45,
              radius: 75,
              damage: this.getSkillPower() * 0.9,
              hitIds: new Set<number>(),
              sprite: sp,
            });
          }
        }
      }
    }
    if (hitAny) {
      this.sound.playSkill1Ding();
      this.sound.playHit(true, true);
      this.triggerHitstop(0.065);
      this.addDirectionalShake(this.dashDirX, this.dashDirY, 10);
    }
  }

  private updateSpiralOrbs(dt: number): void {
    for (let i = this.spiralOrbs.length - 1; i >= 0; i--) {
      const orb = this.spiralOrbs[i];
      orb.age += dt;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.vx *= Math.pow(0.92, dt * 60);
      orb.vy *= Math.pow(0.92, dt * 60);

      const t = Math.min(1, orb.age / orb.duration);
      const scale = 0.55 + t * 1.25;
      orb.sprite.position.set(orb.x, orb.y - 30 - Math.sin(t * Math.PI) * 26);
      orb.sprite.scale.set(scale);
      orb.sprite.rotation += orb.spin * dt;
      orb.sprite.zIndex = orb.y + 30;

      if (Math.random() < 0.75) {
        const a = Math.random() * Math.PI * 2;
        this.vfx.spawnAdditiveParticle({
          texture: this.assets.vfx.glowOrb,
          x: orb.sprite.x + Math.cos(a) * 32 * scale,
          y: orb.sprite.y + Math.sin(a) * 22 * scale,
          vx: -Math.cos(a) * 70,
          vy: -Math.sin(a) * 50,
          startScale: 0.35,
          endScale: 0.02,
          tint: Math.random() > 0.35 ? 0x67e8f9 : 0xfda4af,
          life: 0.24,
        });
      }

      for (const m of this.monsters) {
        if (!m.alive || m.isDummy) continue;
        const dx = orb.x - m.x;
        const dy = orb.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d > 14 && d < orb.radius) {
          m.x += (dx / d) * 145 * dt;
          m.y += (dy / d) * 115 * dt;
        }
      }

      if (orb.age >= orb.duration) {
        this.sound.playSkill2Detonate();
        this.vfx.spawnGroundRing(orb.x, orb.y, 0x38bdf8, 0.35, 2.35, 0.45, 7);
        this.vfx.spawnGroundRing(orb.x, orb.y, 0xfda4af, 0.25, 1.9, 0.52, -6);
        this.vfx.spawnSpiralVortex(orb.x, orb.y, 0x67e8f9, 0.5, 2.1, 0.48, 15, true);

        for (let k = 0; k < 68; k++) {
          const ang = Math.random() * Math.PI * 2;
          const r = Math.random() * 75;
          const tint = k % 3 === 0 ? 0xfda4af : k % 3 === 1 ? 0x67e8f9 : 0xffffff;
          this.vfx.spawnAdditiveParticle({
            texture: k % 4 === 0 ? this.assets.vfx.starSpark : this.assets.vfx.glowOrb,
            x: orb.x + Math.cos(ang) * r,
            y: orb.y - 16 + Math.sin(ang) * r * 0.55,
            vx: Math.cos(ang) * (120 + Math.random() * 210),
            vy: -140 - Math.random() * 280,
            ay: 260,
            drag: 0.94,
            spin: 6,
            startScale: 0.48 + Math.random() * 0.3,
            endScale: 0.03,
            tint,
            life: 0.42 + Math.random() * 0.28,
          });
        }

        let hitAny = false;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - orb.x;
          const dy = m.y - orb.y;
          const d = Math.hypot(dx, dy);
          if (d <= orb.radius + m.radius) {
            hitAny = true;
            const len = d || 1;
            this.damageMonster(m, orb.damage, (dx / len) * 260, (dy / len) * 200, 360);
          }
        }
        if (hitAny) {
          this.triggerHitstop(0.075);
          this.addDirectionalShake(this.aimDirX, this.aimDirY, 12);
          this.sound.playHit(true, true);
        }

        // Tech Tree: star_3 splits into 3 mini pastel orbs that detonate again!
        if (this.unlockedTechs.has('star_3')) {
          for (let s = 0; s < 3; s++) {
            const ang = (s / 3) * Math.PI * 2 + Math.random() * 0.4;
            const sp = new Sprite(this.assets.vfx.spiralArc);
            sp.anchor.set(0.5);
            sp.blendMode = 'add';
            sp.tint = s % 2 === 0 ? 0xfda4af : 0x67e8f9;
            sp.scale.set(0.42);
            sp.position.set(orb.x, orb.y - 24);
            sp.zIndex = orb.y;
            this.actorLayer.addChild(sp);
            this.heroProjectiles.push({
              kind: 'split_orb',
              x: orb.x,
              y: orb.y,
              vx: Math.cos(ang) * 260,
              vy: Math.sin(ang) * 195,
              age: 0,
              maxAge: 0.46,
              radius: 120,
              damage: this.getSkillPower() * 1.15,
              hitIds: new Set<number>(),
              sprite: sp,
            });
          }
        }

        orb.sprite.destroy();
        this.spiralOrbs.splice(i, 1);
      }
    }
  }

  private updateMirrorClones(dt: number): void {
    const slashDmg = this.getSkillPower() * 0.45;
    for (let i = this.mirrorClones.length - 1; i >= 0; i--) {
      const cl = this.mirrorClones[i];
      if (cl.delay > 0) {
        cl.delay -= dt;
        cl.sprite.visible = false;
        continue;
      }
      cl.sprite.visible = true;
      cl.elapsed += dt;
      const t = Math.min(1, cl.elapsed / cl.duration);
      cl.x = cl.startX + (cl.endX - cl.startX) * t;
      cl.y = cl.startY + (cl.endY - cl.startY) * t;
      cl.sprite.position.set(cl.x, cl.y);
      cl.sprite.zIndex = cl.y;
      cl.sprite.alpha = 0.78 * (1 - t * 0.35);

      if (!cl.trailSent) {
        cl.trailSent = true;
        const pts: Array<{ x: number; y: number }> = [];
        for (let k = 0; k <= 8; k++) {
          const p = k / 8;
          pts.push({
            x: cl.startX + (cl.endX - cl.startX) * p,
            y: cl.startY - 26 + (cl.endY - cl.startY) * p + Math.sin(p * Math.PI) * 16,
          });
        }
        this.vfx.spawnRopeTrail(pts, cl.tint, 0.24);
      }

      if (!cl.hitDone && t >= 0.45) {
        cl.hitDone = true;
        const mx = (cl.startX + cl.endX) * 0.5;
        const my = (cl.startY + cl.endY) * 0.5;
        let hitAny = false;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - mx, m.y - my) <= 145 + m.radius) {
            this.damageMonster(
              m,
              slashDmg,
              (Math.random() - 0.5) * 40,
              (Math.random() - 0.5) * 30,
              55
            );
            hitAny = true;
          }
        }
        if (hitAny) {
          this.sound.playHit(false, false);
          this.vfx.spawnSparkBurst(mx, my - 24, 6, cl.tint, 180, 0.32);
        }
      }

      if (cl.elapsed >= cl.duration) {
        cl.sprite.destroy();
        this.mirrorClones.splice(i, 1);
      }
    }
  }

  private executeSkill3DiveSlam(): void {
    const tx = this.heroX + this.aimDirX * 64;
    const ty = this.heroY + this.aimDirY * 46;
    this.vfx.spawnCrescentWave(
      tx,
      ty - 24,
      Math.atan2(this.aimDirY, this.aimDirX),
      0xfda4af,
      0.85,
      1.35,
      0,
      0,
      0.24,
      8
    );
    this.vfx.spawnGroundRing(tx, ty, 0x67e8f9, 0.3, 1.75, 0.36, 7);
    this.vfx.spawnSparkBurst(tx, ty - 26, 26, 0x67e8f9, 260, 0.48);

    const dmg = this.getSkillPower() * 0.92;
    let hitAny = false;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (Math.hypot(m.x - tx, m.y - ty) <= 165 + m.radius) {
        // 3 rapid cascading dive-slash numbers on impact!
        for (let h = 0; h < 3; h++) {
          this.damageMonster(
            m,
            dmg * (h === 2 ? 1.35 : 0.7),
            this.aimDirX * (h === 2 ? 240 : 40),
            this.aimDirY * (h === 2 ? 190 : 30),
            h === 2 ? 280 : 60
          );
        }
        hitAny = true;
      }
    }
    if (hitAny) {
      this.sound.playHit(true, true);
      this.triggerHitstop(0.085);
      this.addDirectionalShake(this.aimDirX, this.aimDirY, 12);
    }
  }

  private updateSkill4Vortex(dt: number): void {
    const s4 = this.skill4State;
    if (!s4.active) return;

    s4.elapsed += dt;
    const rangeMul = this.unlockedTechs.has('star_4') ? 1.5 : 1.0;

    if (s4.elapsed < s4.pullEnd) {
      for (const m of this.monsters) {
        if (!m.alive || m.isDummy) continue;
        const dx = s4.x - m.x;
        const dy = s4.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d > 14 && d < 330 * rangeMul) {
          m.x += (dx / d) * 340 * dt;
          m.y += (dy / d) * 280 * dt;
        }
      }
      s4.tickAccum += dt;
      if (s4.tickAccum >= 0.14) {
        s4.tickAccum = 0;
        const pullDmg = this.getSkillPower() * 0.48;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - s4.x, m.y - s4.y) <= 235 * rangeMul + m.radius) {
            this.damageMonster(m, pullDmg, 0, 0, 25);
          }
        }
      }
    }

    if (s4.elapsed >= s4.pullEnd && !s4.slowMoApplied) {
      s4.slowMoApplied = true;
      this.timeScale = 0.22;
      this.slowMoTimer = 0.22;
      this.vfx.spawnGroundRing(s4.x, s4.y, 0xffffff, 1.9 * rangeMul, 0.15, 0.2, 12);
    }

    if (s4.elapsed >= s4.slowEnd && !s4.detonated) {
      s4.detonated = true;
      this.timeScale = 1;
      this.slowMoTimer = 0;
      this.sound.playSkill4PillarBoom();

      this.vfx.spawnSkyPillar(s4.x, s4.y, 0x38bdf8, 2.2 * rangeMul, 2.6, 0.85);
      this.vfx.spawnSkyPillar(s4.x, s4.y, 0xffffff, 0.95 * rangeMul, 2.8, 0.62);
      this.vfx.spawnGroundRing(s4.x, s4.y, 0x67e8f9, 0.35, 3.1 * rangeMul, 0.6, 8);
      this.vfx.spawnGroundRing(s4.x, s4.y, 0xfda4af, 0.35, 2.5 * rangeMul, 0.68, -7);
      this.vfx.spawnSpiralVortex(s4.x, s4.y, 0x38bdf8, 0.5, 2.7 * rangeMul, 0.65, 20, true);
      this.vfx.spawnSparkBurst(s4.x, s4.y - 40, 72, 0x67e8f9, 380, 0.6);

      const finalDmg = this.getSkillPower() * 4.5;
      let hitAny = false;
      for (const m of this.monsters) {
        if (!m.alive) continue;
        const dx = m.x - s4.x;
        const dy = m.y - s4.y;
        const d = Math.hypot(dx, dy);
        if (d <= 285 * rangeMul + m.radius) {
          hitAny = true;
          const len = d || 1;
          this.damageMonster(m, finalDmg, (dx / len) * 340, (dy / len) * 260, 440);
        }
      }
      if (hitAny) {
        this.triggerHitstop(0.095);
        this.addDirectionalShake(0, 1, 16);
      }

      // Tech Tree: star_4 leaves a 4s burning starry field!
      if (this.unlockedTechs.has('star_4')) {
        this.burningFields.push({
          x: s4.x,
          y: s4.y,
          radius: 260,
          remaining: 4.0,
          tickAccum: 0,
          damage: this.getSkillPower() * 0.65,
        });
      }

      s4.active = false;
    }
  }

  private updateHeroProjectiles(dt: number): void {
    for (let i = this.heroProjectiles.length - 1; i >= 0; i--) {
      const p = this.heroProjectiles[i];
      p.age += dt;
      if (p.kind === 'tornado') {
        const nearest = this.findNearestMonster(p.x, p.y, 320);
        if (nearest) {
          const dx = nearest.x - p.x;
          const dy = nearest.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          p.vx += (dx / d) * 650 * dt;
          p.vy += (dy / d) * 520 * dt;
        }
        p.sprite.rotation += 16 * dt;
      } else if (p.kind === 'split_orb') {
        p.sprite.rotation += 18 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.sprite.position.set(p.x, p.y - 24);
      p.sprite.zIndex = p.y;

      if (p.kind !== 'split_orb') {
        for (const m of this.monsters) {
          if (!m.alive || p.hitIds.has(m.id)) continue;
          if (Math.hypot(m.x - p.x, m.y - p.y) <= p.radius + m.radius) {
            p.hitIds.add(m.id);
            this.damageMonster(m, p.damage, p.vx * 0.25, p.vy * 0.25, 110);
            this.sound.playHit(false, false);
          }
        }
      }

      if (p.age >= p.maxAge) {
        if (p.kind === 'split_orb') {
          this.sound.playSkill2Detonate();
          this.vfx.spawnGroundRing(p.x, p.y, 0xfda4af, 0.2, 1.35, 0.35, 6);
          this.vfx.spawnSparkBurst(p.x, p.y - 18, 18, 0xfda4af, 220, 0.38);
          for (const m of this.monsters) {
            if (!m.alive) continue;
            if (Math.hypot(m.x - p.x, m.y - p.y) <= p.radius + m.radius) {
              this.damageMonster(m, p.damage, 0, 0, 210);
            }
          }
        }
        p.sprite.destroy();
        this.heroProjectiles.splice(i, 1);
      }
    }
  }

  private updateDodgeBombs(dt: number): void {
    for (let i = this.dodgeBombs.length - 1; i >= 0; i--) {
      const b = this.dodgeBombs[i];
      b.timer -= dt;
      b.sprite.alpha = 0.4 + Math.abs(Math.sin(b.timer * 24)) * 0.45;
      if (b.timer <= 0) {
        this.sound.playSkill2Detonate();
        this.vfx.spawnGroundRing(b.x, b.y, 0x38bdf8, 0.25, 1.45, 0.34, 6);
        this.vfx.spawnSparkBurst(b.x, b.y - 20, 22, 0x67e8f9, 240, 0.42);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - b.x, m.y - b.y);
          if (d <= 145 + m.radius) {
            this.damageMonster(m, b.damage, ((m.x - b.x) / (d || 1)) * 220, ((m.y - b.y) / (d || 1)) * 180, 240);
          }
        }
        b.sprite.destroy();
        this.dodgeBombs.splice(i, 1);
      }
    }
  }

  private updateBurningFields(dt: number): void {
    for (let i = this.burningFields.length - 1; i >= 0; i--) {
      const bf = this.burningFields[i];
      bf.remaining -= dt;
      bf.tickAccum += dt;
      if (Math.random() < 0.45) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * bf.radius;
        this.vfx.spawnAdditiveParticle({
          texture: this.assets.vfx.glowOrb,
          x: bf.x + Math.cos(a) * r,
          y: bf.y + Math.sin(a) * r * 0.58,
          vy: -65 - Math.random() * 55,
          startScale: 0.38,
          endScale: 0.04,
          tint: Math.random() > 0.4 ? 0xfb923c : 0x38bdf8,
          life: 0.42,
        });
      }
      if (bf.tickAccum >= 0.45) {
        bf.tickAccum = 0;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - bf.x, (m.y - bf.y) * 1.4) <= bf.radius + m.radius) {
            this.damageMonster(m, bf.damage, 0, 0, 20);
          }
        }
      }
      if (bf.remaining <= 0) {
        this.burningFields.splice(i, 1);
      }
    }
  }

  // ==================== Monsters, Elites, Chargers, Bubble Shooters & Boss Phase 2 ====================
  private updateMonsters(dt: number): void {
    const gTele = this.telegraphGraphics;
    gTele.clear();

    for (const m of this.monsters) {
      if (!m.alive) {
        if (this.currentZone.isTower) continue;
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0) {
          m.alive = true;
          m.phase2 = false;
          m.hp = m.maxHp;
          m.x = m.spawnX;
          m.y = m.spawnY;
          m.z = 0;
          m.vx = 0;
          m.vy = 0;
          m.vz = 0;
          m.root.visible = true;
          this.updateMonsterHpBar(m);
          this.vfx.spawnGroundRing(m.x, m.y, 0x67e8f9, 0.25, 1.0, 0.35, 4);
          if (m.isBoss) this.onToast('雷雲羊王 · 奧拉 再度降臨祭壇！');
        }
        continue;
      }

      if (m.hitFlash > 0) {
        m.hitFlash = Math.max(0, m.hitFlash - dt * 11);
        m.flash.alpha = m.hitFlash;
      } else {
        m.flash.alpha = 0;
      }
      if (m.wobble > 0) m.wobble = Math.max(0, m.wobble - dt * 5);

      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.vx *= Math.pow(0.84, dt * 60);
      m.vy *= Math.pow(0.84, dt * 60);
      if (m.z > 0 || m.vz !== 0) {
        m.vz -= 1350 * dt;
        m.z += m.vz * dt;
        if (m.z <= 0) {
          m.z = 0;
          m.vz = 0;
        }
      }

      let moveStepX = 0;
      let moveStepY = 0;
      m.aiTimer += dt;

      if (!m.isDummy) {
        const dx = this.heroX - m.x;
        const dy = this.heroY - m.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (m.attackCooldown > 0) m.attackCooldown -= dt;

        if (m.kind === 'flame_charger') {
          if (m.chargeWindup > 0) {
            m.chargeWindup -= dt;
            // Draw crimson-orange charger dash lane telegraph!
            gTele
              .moveTo(m.x, m.y)
              .lineTo(m.x + m.chargeDirX * 260, m.y + m.chargeDirY * 220)
              .stroke({ color: 0xf97316, width: 28, alpha: 0.35, cap: 'round' });
            if (m.chargeWindup <= 0) {
              m.chargeDash = 0.28;
            }
          } else if (m.chargeDash > 0) {
            m.chargeDash -= dt;
            moveStepX = m.chargeDirX * 560;
            moveStepY = m.chargeDirY * 450;
            if (dist <= m.radius + 26) {
              this.damageHero(22, m.chargeDirX, m.chargeDirY);
              m.chargeDash = 0;
            }
          } else {
            if (dist < 480 && dist > 60) {
              moveStepX = (dx / dist) * 125;
              moveStepY = (dy / dist) * 105;
              m.facing = dx >= 0 ? 1 : -1;
            }
            if (dist < 280 && m.attackCooldown <= 0) {
              m.attackCooldown = 2.6;
              m.chargeDirX = dx / dist;
              m.chargeDirY = dy / dist;
              m.chargeWindup = 0.65;
            }
          }
        } else if (m.kind === 'bubble_shooter') {
          if (dist < 520) {
            const ideal = 240;
            const dir = dist > ideal + 40 ? 1 : dist < ideal - 40 ? -0.6 : 0;
            moveStepX = (dx / dist) * 95 * dir;
            moveStepY = (dy / dist) * 80 * dir;
            m.facing = dx >= 0 ? 1 : -1;
            if (dist < 420 && m.attackCooldown <= 0) {
              m.attackCooldown = 2.1;
              const sp = new Sprite(this.assets.props.bubbleProj);
              sp.anchor.set(0.5);
              sp.scale.set(0.45);
              sp.position.set(m.x, m.y - 24);
              sp.zIndex = m.y;
              this.actorLayer.addChild(sp);
              this.enemyProjectiles.push({
                x: m.x,
                y: m.y,
                vx: (dx / dist) * 290,
                vy: (dy / dist) * 235,
                age: 0,
                maxAge: 2.0,
                damage: 15,
                sprite: sp,
              });
            }
          }
        } else if (
          m.kind === 'strawberry_slime' ||
          m.kind === 'shell_chick' ||
          m.kind === 'aqua_slime'
        ) {
          if (dist < 480 && dist > 36) {
            const spd = m.kind === 'shell_chick' ? 110 : 95;
            moveStepX = (dx / dist) * spd;
            moveStepY = (dy / dist) * spd * 0.85;
            m.facing = dx >= 0 ? 1 : -1;
          }
          if (dist <= m.radius + 26 && m.attackCooldown <= 0) {
            m.attackCooldown = 1.35;
            this.damageHero(m.isElite ? 18 : 11, dx / dist, dy / dist);
          }
        } else if (m.kind === 'polka_ladybug') {
          if (dist < 480 && dist > 38) {
            moveStepX = (dx / dist) * 118;
            moveStepY = (dy / dist) * 100;
            m.facing = dx >= 0 ? 1 : -1;
          }
          if (dist <= m.radius + 28 && m.attackCooldown <= 0) {
            m.attackCooldown = 1.25;
            m.vx = (dx / dist) * 185;
            m.vy = (dy / dist) * 150;
            this.damageHero(m.isElite ? 22 : 14, dx / dist, dy / dist);
          }
        } else if (m.kind === 'leaf_spirit' || m.kind === 'lilac_bat') {
          if (dist < 540) {
            const nx = dx / dist;
            const ny = dy / dist;
            const tx = -ny * m.strafeSign;
            const ty = nx * m.strafeSign;
            const spd = m.kind === 'lilac_bat' ? 188 : 165;
            const approach = dist > 115 ? 0.85 : dist < 56 ? -0.35 : 0.35;
            moveStepX = (nx * approach + tx * 0.72) * spd;
            moveStepY = (ny * approach + ty * 0.72) * spd * 0.85;
            m.facing = dx >= 0 ? 1 : -1;
          }
          if (dist <= m.radius + 32 && m.attackCooldown <= 0) {
            m.attackCooldown = 1.05;
            m.vx = (dx / dist) * 260;
            m.vy = (dy / dist) * 210;
            this.damageHero(m.isElite ? 26 : 18, dx / dist, dy / dist);
          }
        } else if (m.kind === 'thunder_sheep_king') {
          // Boss Phase 2 Berserk at <= 50% HP!
          if (!m.phase2 && m.hp <= m.maxHp * 0.5) {
            m.phase2 = true;
            m.body.tint = 0xfecdd3;
            this.sound.playBossWarn();
            this.vfx.spawnGroundRing(m.x, m.y, 0xf43f5e, 0.4, 2.5, 0.5, 8);
            this.onToast('★ 雷雲羊王進入【半血狂暴】二階段！');
          }
          const bSpd = m.phase2 ? 156 : 118;
          if (dist > 70) {
            moveStepX = (dx / dist) * bSpd;
            moveStepY = (dy / dist) * bSpd * 0.85;
            m.facing = dx >= 0 ? 1 : -1;
          }
          if (m.attackCooldown <= 0) {
            m.attackCooldown = m.phase2 ? 2.15 : 3.0;
            const strikes = m.phase2 ? 6 : 4;
            if (dist < 160 && Math.random() < 0.42) {
              this.telegraphs.push({
                x: m.x,
                y: m.y,
                radius: m.phase2 ? 210 : 168,
                elapsed: 0,
                duration: 1.0,
                damage: m.phase2 ? 48 : 38,
              });
            }
            this.telegraphs.push({
              x: this.heroX,
              y: this.heroY,
              radius: 90,
              elapsed: 0,
              duration: m.phase2 ? 0.95 : 1.15,
              damage: m.phase2 ? 42 : 34,
            });
            for (let k = 0; k < strikes - 1; k++) {
              const a = (k / (strikes - 1)) * Math.PI * 2 + Math.random() * 0.7;
              const r = 115 + Math.random() * 140;
              this.telegraphs.push({
                x: this.heroX + Math.cos(a) * r,
                y: this.heroY + Math.sin(a) * r * 0.72,
                radius: 85,
                elapsed: 0,
                duration: m.phase2 ? 0.95 : 1.15,
                damage: m.phase2 ? 38 : 32,
              });
            }
            this.sound.playBossWarn();
          }
          if (dist <= m.radius + 32 && m.aiTimer % 1.4 < dt) {
            this.damageHero(m.phase2 ? 28 : 22, dx / dist, dy / dist);
          }
        }
      }

      m.x += moveStepX * dt;
      m.y += moveStepY * dt;

      if (!m.isDummy) {
        [m.x, m.y] = this.resolveCollisions(m.x, m.y, m.radius * 0.55);
      }
      m.x = Math.max(-this.currentZone.halfW + 50, Math.min(this.currentZone.halfW - 50, m.x));
      m.y = Math.max(-this.currentZone.halfH + 46, Math.min(this.currentZone.halfH - 46, m.y));

      if (m.eliteAura) {
        m.eliteAura.rotation += 2.2 * dt;
      }

      const isMoving = Math.hypot(moveStepX, moveStepY) > 15;
      const sxBase = m.baseScale;
      const sign = m.facing * m.naturalFacing;

      let hop = 0;
      let scaleX = sign * sxBase;
      let scaleY = sxBase;
      let targetTilt = 0;

      if (m.isDummy) {
        const w = Math.sin(m.wobble * 22) * m.wobble;
        targetTilt = w * 0.28;
        scaleX = sign * sxBase * (1 + Math.abs(w) * 0.12);
        scaleY = sxBase * (1 - Math.abs(w) * 0.08);
      } else if (m.kind === 'lilac_bat') {
        m.walkPhase += dt * (isMoving ? 14 : 7);
        hop = 16 + Math.sin(m.walkPhase) * 8;
        scaleX = sign * sxBase * (1 + Math.sin(m.walkPhase * 2) * 0.04);
        scaleY = sxBase * (1 - Math.sin(m.walkPhase * 2) * 0.04);
        targetTilt =
          Math.max(-0.18, Math.min(0.18, moveStepX / 1100)) + Math.sin(m.walkPhase) * 0.06;
      } else if (isMoving) {
        m.walkPhase += dt * (m.kind === 'leaf_spirit' ? 12 : 9.5);
        const s = Math.sin(m.walkPhase);
        hop = Math.abs(s) * (m.isBoss ? 11 : 8.5);
        const squash = 1 - Math.abs(s) * 0.06;
        scaleX = sign * sxBase * (2 - squash);
        scaleY = sxBase * squash;
        targetTilt = Math.max(-0.11, Math.min(0.11, moveStepX / 1500)) + s * 0.065;
      } else {
        const breath = Math.sin(m.aiTimer * 3.1);
        scaleY = sxBase * (1 + breath * 0.04);
        scaleX = sign * sxBase * (1 - breath * 0.025);
        targetTilt = Math.sin(m.aiTimer * 1.6) * 0.025;
      }

      if (m.wobble > 0 && !m.isDummy) {
        const hitSquash = 1 + Math.sin(m.wobble * 24) * m.wobble * 0.15;
        scaleX *= hitSquash;
        scaleY /= Math.sqrt(hitSquash);
      }

      m.tiltAngle += (targetTilt - m.tiltAngle) * Math.min(1, dt * 14);
      m.root.position.set(m.x, m.y);
      m.root.zIndex = m.y;
      m.body.position.set(0, -m.z - hop);
      m.body.scale.set(scaleX, scaleY);
      m.body.rotation = m.tiltAngle;
      m.flash.position.copyFrom(m.body.position);
      m.flash.scale.copyFrom(m.body.scale);
      m.flash.rotation = m.tiltAngle;
    }
  }

  private updateEnemyProjectiles(dt: number): void {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.age += dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      ep.sprite.position.set(ep.x, ep.y - 24);
      ep.sprite.zIndex = ep.y;

      const d = Math.hypot(this.heroX - ep.x, (this.heroY - ep.y) * 1.3);
      if (d <= 28) {
        this.damageHero(ep.damage, ep.vx / 300, ep.vy / 300);
        this.vfx.spawnSparkBurst(ep.x, ep.y - 20, 8, 0x67e8f9, 150, 0.3);
        ep.sprite.destroy();
        this.enemyProjectiles.splice(i, 1);
        continue;
      }
      if (ep.age >= ep.maxAge) {
        ep.sprite.destroy();
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  private updateTelegraphs(dt: number): void {
    const g = this.telegraphGraphics;
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.elapsed += dt;
      const progress = Math.min(1, t.elapsed / t.duration);

      const ry = t.radius * 0.56;
      g.ellipse(t.x, t.y, t.radius, ry)
        .fill({ color: 0xf43f5e, alpha: 0.14 })
        .stroke({ color: 0xe11d48, width: 3.5, alpha: 0.88 });
      g.ellipse(t.x, t.y, t.radius * progress, ry * progress).fill({
        color: 0xfb7185,
        alpha: 0.36,
      });

      if (t.elapsed >= t.duration) {
        this.sound.playLightningStrike();
        this.vfx.spawnSkyPillar(t.x, t.y, 0xfde047, 0.85, 1.9, 0.42);
        this.vfx.spawnGroundRing(t.x, t.y, 0xf43f5e, 0.3, 1.35, 0.35, 6);
        for (let k = 0; k < 12; k++) {
          this.vfx.spawnAdditiveParticle({
            texture: this.assets.vfx.lightningSpark,
            x: t.x + (Math.random() - 0.5) * 44,
            y: t.y - 24 - Math.random() * 80,
            vx: (Math.random() - 0.5) * 180,
            vy: (Math.random() - 0.5) * 140,
            startScale: 0.46,
            endScale: 0.05,
            tint: k % 2 === 0 ? 0xfde047 : 0x67e8f9,
            life: 0.25,
          });
        }
        this.addDirectionalShake(0, 1, 8);

        const d = Math.hypot(this.heroX - t.x, (this.heroY - t.y) * 1.4);
        if (d <= t.radius) {
          this.damageHero(t.damage, (this.heroX - t.x) / (d || 1), (this.heroY - t.y) / (d || 1));
        }
        this.telegraphs.splice(i, 1);
      }
    }
  }

  private damageMonster(
    m: MonsterEntity,
    rawDmg: number,
    kbVx: number,
    kbVy: number,
    kbVz: number
  ): boolean {
    const isCrit = Math.random() < this.getCritChance();
    const variance = 0.92 + Math.random() * 0.16;
    const dmg = Math.max(1, Math.round(rawDmg * variance * (isCrit ? 1.65 : 1)));

    m.flash.tint = 0xffffff;
    m.hitFlash = 0.94;
    m.wobble = 1;
    if (!m.isDummy) {
      const kbRes = m.isBoss ? 0.22 : m.isElite ? 0.5 : 1;
      m.vx += kbVx * kbRes;
      m.vy += kbVy * kbRes;
      m.vz = Math.max(m.vz, kbVz * kbRes);
    }

    m.hp -= dmg;
    if (m.isDummy && m.hp < 100) m.hp = m.maxHp;

    this.comboCount++;
    this.comboTimer = this.comboMaxTime;
    const text = isCrit ? `${dmg}!` : `${dmg}`;
    const tint = isCrit ? 0xfde047 : 0xffffff;
    this.vfx.spawnDamageText(m.x, m.y - m.z - 42, text, tint, isCrit ? 1.28 : 1.0);
    this.vfx.spawnSparkBurst(
      m.x,
      m.y - m.z - 26,
      isCrit ? 12 : 6,
      isCrit ? 0xfde047 : 0x67e8f9,
      210,
      0.34
    );

    // Tech Tree: star_2 Chain Lightning on Crit!
    if (isCrit && this.unlockedTechs.has('star_2') && this.chainLightningCd <= 0) {
      this.chainLightningCd = 0.35;
      let arcs = 0;
      for (const other of this.monsters) {
        if (!other.alive || other.id === m.id) continue;
        if (Math.hypot(other.x - m.x, other.y - m.y) <= 230) {
          arcs++;
          this.vfx.spawnRopeTrail(
            [
              { x: m.x, y: m.y - 26 },
              { x: (m.x + other.x) * 0.5, y: (m.y + other.y) * 0.5 - 48 },
              { x: other.x, y: other.y - 26 },
            ],
            0xfde047,
            0.22
          );
          this.vfx.spawnSkyPillar(other.x, other.y, 0xfde047, 0.5, 1.35, 0.3);
          other.hp -= Math.round(rawDmg * 0.65);
          other.hitFlash = 0.85;
          this.vfx.spawnDamageText(
            other.x,
            other.y - 42,
            `${Math.round(rawDmg * 0.65)}!`,
            0xfde047,
            1.1
          );
          if (other.hp <= 0 && !other.isDummy) {
            this.handleMonsterKill(other);
          } else {
            this.updateMonsterHpBar(other);
          }
          if (arcs >= 3) break;
        }
      }
    }

    if (m.hp <= 0 && !m.isDummy && m.alive) {
      this.handleMonsterKill(m);
    }

    this.updateMonsterHpBar(m);
    return isCrit;
  }

  private handleMonsterKill(m: MonsterEntity): void {
    m.alive = false;
    m.respawnTimer = m.respawnSec;
    m.root.visible = false;
    this.vfx.spawnGroundRing(m.x, m.y, 0xfda4af, 0.25, 1.2, 0.34, 4);
    this.vfx.spawnSparkBurst(
      m.x,
      m.y - 24,
      m.isBoss ? 48 : 18,
      m.isBoss ? 0xfde047 : 0xfda4af,
      260,
      0.48
    );

    if (this.unlockedTechs.has('surv_1')) {
      const heal = Math.round(this.stats.maxHp * 0.04);
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + heal);
    }

    const expGain = m.isBoss ? 190 : m.isElite ? 65 : 22;
    this.grantExp(expGain);

    const lootMul = this.unlockedTechs.has('surv_3') ? 2 : 1;
    const coinDrops = (m.isBoss ? 12 : m.isElite ? 6 : 2) * lootMul;
    for (let i = 0; i < coinDrops; i++) {
      this.spawnLoot(m.x, m.y, false, m.isBoss ? 12 : m.isElite ? 8 : 5);
    }
    if (m.isBoss || m.isElite || Math.random() < 0.38) {
      const gems = (m.isBoss ? 5 : m.isElite ? 2 : 1) * lootMul;
      for (let i = 0; i < gems; i++) {
        this.spawnLoot(m.x, m.y, true, 1);
      }
    }

    if (this.quests.onMonsterKill(this.currentZone.id, m.isElite, m.isBoss)) {
      this.onToast('★ 懸賞目標達成！請點擊左側領取獎勵');
    }
  }

  private damageHero(dmg: number, dirX: number, dirY: number): void {
    if (this.invulnTimer > 0) {
      this.vfx.spawnDamageText(this.heroX, this.heroY - 56, '閃避!', 0x6ee7b7, 1.0);
      return;
    }
    this.invulnTimer = 0.45;
    this.heroHurtTimer = 0.18;
    this.heroFlash.tint = 0xff4d6d;
    this.heroHitFlash = 0.92;

    const amuletMitigation = Math.max(0.45, 1 - this.stats.amuletLevel * 0.05);
    const shieldMitigation = this.buffShieldTimer > 0 ? 0.5 : 1.0;
    const finalDmg = Math.max(1, Math.round(dmg * amuletMitigation * shieldMitigation));

    this.stats.hp = Math.max(0, this.stats.hp - finalDmg);
    this.vfx.spawnDamageText(this.heroX, this.heroY - 56, `-${finalDmg}`, 0xfb7185, 1.05);
    this.addDirectionalShake(dirX, dirY, 7);
    this.sound.playHit(false, false);

    if (this.stats.hp <= 0) {
      if (this.unlockedTechs.has('surv_5') && this.reviveCooldown <= 0) {
        this.reviveCooldown = 30;
        this.invulnTimer = 2.0;
        this.stats.hp = Math.round(this.stats.maxHp * 0.6);
        this.sound.playLevelUp();
        this.vfx.spawnGroundRing(this.heroX, this.heroY, 0xfde047, 0.3, 2.4, 0.55, 8);
        this.onToast('✦ 不滅星護發動！免死回血並震退敵人');
        for (const m of this.monsters) {
          if (!m.alive || m.isDummy) continue;
          const dx = m.x - this.heroX;
          const dy = m.y - this.heroY;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 240) {
            m.vx += (dx / d) * 420;
            m.vy += (dy / d) * 340;
          }
        }
        return;
      }

      this.stats.hp = this.stats.maxHp;
      this.onToast('生命歸零，已安全傳送回 暖陽城 恢復！');
      this.loadZone('haven');
    }
  }

  private grantExp(amount: number): void {
    this.stats.exp += amount;
    while (this.stats.exp >= this.stats.expToNext) {
      this.stats.exp -= this.stats.expToNext;
      this.stats.level++;
      this.stats.expToNext = Math.round(this.stats.expToNext * 1.36 + 22);
      this.stats.maxHp += 34;
      this.stats.hp = this.stats.maxHp;
      this.stats.statPoints += 3;
      this.stats.techPoints += 1;
      if (this.stats.autoAllocate) this.runAutoAllocate();
      this.sound.playLevelUp();
      this.vfx.spawnLevelUpPillar(this.heroX, this.heroY);
      this.onToast(`★ 升級 Lv.${this.stats.level}！獲得 3 能力點 + 1 星核點數`);
    }
  }

  // ==================== Loot, Chests, Shrines, Tower & Portals ====================
  private spawnLoot(x: number, y: number, isGem: boolean, value: number): void {
    const drop = this.lootPool.acquire();
    drop.isGem = isGem;
    drop.value = value;
    drop.x = x;
    drop.y = y;
    drop.z = 16;
    const ang = Math.random() * Math.PI * 2;
    const spd = 75 + Math.random() * 110;
    drop.vx = Math.cos(ang) * spd;
    drop.vy = Math.sin(ang) * spd * 0.72;
    drop.vz = 260 + Math.random() * 120;
    drop.age = 0;

    drop.sprite.texture = isGem ? this.assets.props.gem : this.assets.props.coin;
    drop.sprite.scale.set(isGem ? 0.44 : 0.4);
    drop.sprite.position.set(x, y - drop.z);
    drop.sprite.zIndex = y;
    drop.sprite.visible = true;
    this.actorLayer.addChild(drop.sprite);
    this.activeLoots.push(drop);
  }

  private updateLootDrops(dt: number): void {
    const magnetRange = this.unlockedTechs.has('surv_3') ? 390 : 215;
    for (let i = this.activeLoots.length - 1; i >= 0; i--) {
      const d = this.activeLoots[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= Math.pow(0.9, dt * 60);
      d.vy *= Math.pow(0.9, dt * 60);

      if (d.z > 0 || d.vz !== 0) {
        d.vz -= 980 * dt;
        d.z += d.vz * dt;
        if (d.z <= 0) {
          d.z = 0;
          d.vz = d.age < 0.35 ? Math.abs(d.vz) * 0.35 : 0;
        }
      }

      const dx = this.heroX - d.x;
      const dy = this.heroY - d.y;
      const dist = Math.hypot(dx, dy);
      if (d.age > 0.25 && dist < magnetRange) {
        const pull = 620;
        d.x += (dx / (dist || 1)) * pull * dt;
        d.y += (dy / (dist || 1)) * pull * dt;
      }

      d.sprite.position.set(d.x, d.y - d.z - Math.sin(d.age * 6) * 3);
      d.sprite.zIndex = d.y;

      if (dist < 34 && d.age > 0.2) {
        if (d.isGem) {
          this.stats.gems += d.value;
          this.vfx.spawnDamageText(this.heroX, this.heroY - 48, `+${d.value} 星石`, 0x67e8f9, 0.85);
        } else {
          this.stats.coins += d.value;
        }
        this.sound.playLoot(d.isGem);
        this.vfx.spawnSparkBurst(d.x, d.y - 12, 5, d.isGem ? 0x67e8f9 : 0xfde047, 130, 0.26);

        this.lootPool.release(d);
        this.activeLoots[i] = this.activeLoots[this.activeLoots.length - 1];
        this.activeLoots.pop();
      }
    }
  }

  private openChest(ch: ChestInstance): void {
    if (ch.opened) return;
    ch.opened = true;
    ch.respawnTimer = ch.respawnSec;
    ch.sprite.texture = this.assets.props.chestOpen;
    ch.glow.visible = false;

    this.sound.playLevelUp();
    this.vfx.spawnGroundRing(ch.x, ch.y, 0xfde047, 0.25, 1.5, 0.45, 6);
    this.vfx.spawnSparkBurst(ch.x, ch.y - 24, 30, 0xfde047, 250, 0.45);
    this.vfx.spawnDamageText(ch.x, ch.y - 54, '開啟寶箱!', 0xfde047, 1.2);

    const mul = this.unlockedTechs.has('surv_3') ? 2 : 1;
    const coinCount = Math.max(4, Math.round(ch.coins / 10)) * mul;
    for (let i = 0; i < coinCount; i++) {
      this.spawnLoot(ch.x, ch.y, false, 10);
    }
    for (let i = 0; i < ch.gems * mul; i++) {
      this.spawnLoot(ch.x, ch.y, true, 1);
    }

    if (this.quests.onChestOpen()) {
      this.onToast('★ 懸賞目標達成！請點擊左側領取獎勵');
    }
  }

  private updateInteractables(dt: number): void {
    const t = performance.now() / 1000;
    for (const p of this.portals) {
      p.glow.scale.set(1.12 + Math.sin(t * 4) * 0.08, 0.62 + Math.sin(t * 4) * 0.05);
      p.glow.rotation = t * 1.4;
      if (this.portalCooldown <= 0) {
        const d = Math.hypot(this.heroX - p.x, (this.heroY - p.y) * 1.45);
        if (d < 66) {
          this.loadZone(p.targetZone, p.spawnX, p.spawnY, true);
          return;
        }
      }
    }

    // Golden Chests
    for (const ch of this.chests) {
      if (ch.opened) {
        if (ch.respawnSec > 0) {
          ch.respawnTimer -= dt;
          if (ch.respawnTimer <= 0) {
            ch.opened = false;
            ch.sprite.texture = this.assets.props.chestClosed;
            ch.glow.visible = true;
          }
        }
        continue;
      }
      ch.glow.alpha = 0.45 + Math.sin(t * 5) * 0.25;
      if (Math.hypot(this.heroX - ch.x, (this.heroY - ch.y) * 1.35) < 62) {
        this.openChest(ch);
      }
    }

    // Buff Shrines
    for (const sh of this.shrines) {
      sh.aura.rotation = t * 1.6;
      if (sh.cooldown > 0) {
        sh.cooldown -= dt;
        sh.sprite.alpha = 0.45;
        continue;
      }
      sh.sprite.alpha = 1;
      if (Math.hypot(this.heroX - sh.x, (this.heroY - sh.y) * 1.35) < 62) {
        sh.cooldown = 35;
        this.sound.playLevelUp();
        this.vfx.spawnGroundRing(sh.x, sh.y, sh.kind === 'speed' ? 0x34d399 : 0xf472b6, 0.3, 1.6, 0.45, 7);
        if (sh.kind === 'speed') {
          this.buffSpeedTimer = 30;
          this.vfx.spawnDamageText(this.heroX, this.heroY - 62, '疾風祝福 30s!', 0x6ee7b7, 1.2);
          this.onToast('✦ 獲得【疾風神殿】祝福：30秒攻速與跑速暴增！');
        } else {
          this.buffCdrTimer = 30;
          this.vfx.spawnDamageText(this.heroX, this.heroY - 62, '星湧祝福 30s!', 0xf9a8d4, 1.2);
          this.onToast('✦ 獲得【星湧神殿】祝福：30秒技能超高速冷卻！');
        }
        this.quests.onShrineUse();
      }
    }

    // Town NPCs
    for (const npc of this.npcs) {
      if (npc.cooldown > 0) npc.cooldown -= dt;
      const d = Math.hypot(this.heroX - npc.x, (this.heroY - npc.y) * 1.35);
      if (d < 78 && npc.cooldown <= 0) {
        npc.cooldown = 4.0;
        if (npc.kind === 'questBoard') {
          if (this.quests.getSnapshot().completed) {
            this.claimQuestReward();
          } else {
            const q = this.quests.getSnapshot();
            this.onToast(`懸賞任務：${q.title}（${q.progress}/${q.target}）`);
          }
        } else {
          this.buffSpeedTimer = Math.max(this.buffSpeedTimer, 30);
          this.stats.hp = this.stats.maxHp;
          this.sound.playLevelUp();
          this.vfx.spawnGroundRing(npc.x, npc.y, 0xa5f3fc, 0.3, 1.7, 0.5, 6);
          this.vfx.spawnDamageText(this.heroX, this.heroY - 62, '神殿祝福!', 0xa5f3fc, 1.2);
          this.onToast('✦ 神殿祈福雕像：已回復全生命並獲得 30 秒疾風加護！');
          this.quests.onShrineUse();
        }
      }
    }

    // Healing Fountain
    const hz = this.currentZone.healZone;
    if (hz) {
      this.healTickTimer += dt;
      const d = Math.hypot(this.heroX - hz.x, (this.heroY - hz.y) * 1.35);
      if (d <= hz.radius && this.healTickTimer >= 0.45) {
        this.healTickTimer = 0;
        if (this.stats.hp < this.stats.maxHp) {
          const heal = Math.min(
            this.stats.maxHp - this.stats.hp,
            Math.round(this.stats.maxHp * 0.25)
          );
          this.stats.hp += heal;
          this.vfx.spawnDamageText(this.heroX, this.heroY - 54, `+${heal} 治療`, 0x34d399, 0.95);
          this.vfx.spawnSparkBurst(this.heroX, this.heroY - 22, 10, 0x6ee7b7, 160, 0.32);
        }
      }
    }
  }

  private updateTowerMode(dt: number): void {
    if (!this.currentZone.isTower) return;
    this.towerTimer -= dt;
    const alive = this.monsters.filter((m) => m.alive).length;
    if (alive === 0 || this.towerTimer <= 0) {
      for (const m of this.monsters) {
        if (!m.alive) m.root.destroy({ children: true });
      }
      // Keep only living stragglers if timer expired
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        if (!this.monsters[i].alive) this.monsters.splice(i, 1);
      }

      this.quests.onTowerWaveClear();
      this.grantExp(40 + this.towerWave * 15);
      if (this.towerWave % 5 === 0) {
        this.stats.techPoints += 2;
        this.spawnChest(0, -140, 200, 12, 0);
        this.onToast(`★ 突破星塔第 ${this.towerWave} 波！額外獲得 +2 星核點數與稀有寶箱！`);
      }

      this.towerWave++;
      this.towerTimer = 35;
      this.spawnTowerWave(this.towerWave);
    }
  }

  // ==================== AUTO Combat Decision ====================
  private computeAutoDecision(): {
    mx: number;
    my: number;
    attack: boolean;
    dodge: boolean;
    skill: SkillId | null;
  } {
    const smart = this.unlockedTechs.has('surv_4');

    // 1. Dodge out of Boss red circles
    for (const tg of this.telegraphs) {
      const d = Math.hypot(this.heroX - tg.x, (this.heroY - tg.y) * 1.4);
      if (d < tg.radius + 16) {
        const nx = (this.heroX - tg.x) / (d || 1);
        const ny = (this.heroY - tg.y) / (d || 1);
        return { mx: nx, my: ny, attack: false, dodge: this.dodgeCharges > 0, skill: null };
      }
    }

    // 2. Smart AI prioritizes nearby Buff Shrines & Golden Chests!
    if (smart) {
      for (const ch of this.chests) {
        if (!ch.opened && Math.hypot(ch.x - this.heroX, ch.y - this.heroY) < 420) {
          const dx = ch.x - this.heroX;
          const dy = ch.y - this.heroY;
          const len = Math.hypot(dx, dy) || 1;
          return { mx: dx / len, my: dy / len, attack: false, dodge: false, skill: null };
        }
      }
      for (const sh of this.shrines) {
        if (sh.cooldown <= 0 && Math.hypot(sh.x - this.heroX, sh.y - this.heroY) < 420) {
          const dx = sh.x - this.heroX;
          const dy = sh.y - this.heroY;
          const len = Math.hypot(dx, dy) || 1;
          return { mx: dx / len, my: dy / len, attack: false, dodge: false, skill: null };
        }
      }
    }

    // 3. Collect nearby drops
    for (const loot of this.activeLoots) {
      if (Math.hypot(loot.x - this.heroX, loot.y - this.heroY) < Math.min(300, this.autoRange)) {
        const dx = loot.x - this.heroX;
        const dy = loot.y - this.heroY;
        const len = Math.hypot(dx, dy) || 1;
        return { mx: dx / len, my: dy / len, attack: false, dodge: false, skill: null };
      }
    }

    // 4. Target nearest (or Elite/Boss priority with smart AI)
    const cx = this.autoRange >= 850 ? this.heroX : this.autoAnchorX;
    const cy = this.autoRange >= 850 ? this.heroY : this.autoAnchorY;
    const maxR = this.autoRange >= 850 ? 2800 : this.autoRange;
    let target: MonsterEntity | null = null;
    let bestScore = Infinity;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - cx, m.y - cy);
      if (d > maxR) continue;
      const distHero = Math.hypot(m.x - this.heroX, m.y - this.heroY);
      const score = smart && (m.isElite || m.isBoss) ? distHero * 0.65 : distHero;
      if (score < bestScore) {
        bestScore = score;
        target = m;
      }
    }

    if (!target) {
      const dx = this.autoAnchorX - this.heroX;
      const dy = this.autoAnchorY - this.heroY;
      const dist = Math.hypot(dx, dy);
      if (dist > 45) return { mx: dx / dist, my: dy / dist, attack: false, dodge: false, skill: null };
      return { mx: 0, my: 0, attack: false, dodge: false, skill: null };
    }

    const dx = target.x - this.heroX;
    const dy = target.y - this.heroY;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    if (dist < 250) {
      for (const id of [4, 3, 2, 1] as SkillId[]) {
        if (this.skillCooldowns[id] <= 0) {
          return { mx: nx, my: ny, attack: false, dodge: false, skill: id };
        }
      }
    }

    if (dist <= 98 + target.radius) {
      return { mx: 0, my: 0, attack: true, dodge: false, skill: null };
    }
    return { mx: nx, my: ny, attack: false, dodge: false, skill: null };
  }

  private findNearestMonster(cx: number, cy: number, maxRange: number): MonsterEntity | null {
    let best: MonsterEntity | null = null;
    let bestD = maxRange;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - cx, m.y - cy);
      if (d <= bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  // ==================== Ambient, Range Ring, Hitstop & Camera ====================
  private updateAmbientPetals(rawDt: number): void {
    const tint = this.currentZone.ambientPetalTint;
    if (tint === null) return;
    this.ambientTimer += rawDt;
    if (this.ambientTimer >= 0.22) {
      this.ambientTimer = 0;
      this.vfx.spawnNormalParticle({
        texture: this.assets.vfx.petal,
        x: this.camX + (Math.random() - 0.5) * 1100,
        y: this.camY - 360,
        vx: -35 + Math.random() * 25,
        vy: 48 + Math.random() * 35,
        spin: (Math.random() - 0.5) * 3,
        startScale: 0.24,
        endScale: 0.16,
        tint,
        alpha: 0.72,
        life: 3.4,
      });
    }
  }

  private drawAutoRangeCircle(): void {
    const g = this.autoRangeGraphics;
    g.clear();
    if (!this.autoMode && this.rangePreviewTimer <= 0) return;

    const cx = this.autoRange >= 850 ? this.heroX : this.autoAnchorX;
    const cy = this.autoRange >= 850 ? this.heroY : this.autoAnchorY;
    const rx = this.autoRange;
    const ry = this.autoRange * 0.56;
    const segments = 48;
    const alpha = this.autoMode ? 0.52 : Math.min(0.65, this.rangePreviewTimer * 0.5);

    g.ellipse(cx, cy, rx, ry).fill({ color: 0x38bdf8, alpha: alpha * 0.08 });
    for (let i = 0; i < segments; i += 2) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      g.moveTo(cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry);
      g.lineTo(cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry);
    }
    g.stroke({ color: 0x0ea5e9, width: 2.5, alpha });
  }

  private triggerHitstop(sec: number): void {
    if (sec > this.hitstopTimer) this.hitstopTimer = sec;
  }

  private addDirectionalShake(dx: number, dy: number, magnitude: number): void {
    if (!this.settings.screenShake) return;
    const len = Math.hypot(dx, dy) || 1;
    this.shakeDirX = dx / len;
    this.shakeDirY = dy / len;
    this.shakeMag = Math.min(18, Math.max(this.shakeMag, magnitude));
  }

  private updateCamera(rawDt: number): void {
    const vw = this.app.screen.width || window.innerWidth;
    const vh = this.app.screen.height || window.innerHeight;
    const landscape = vw >= vh;
    const targetW = landscape ? 1280 : 720;
    const targetH = landscape ? 720 : 1280;
    this.screenZoom = Math.max(
      0.55,
      Math.min(vw / targetW, vh / targetH) * (landscape ? 1.08 : 1.02)
    );

    const follow = 1 - Math.exp(-10 * rawDt);
    this.camX += (this.heroX - this.camX) * follow;
    this.camY += (this.heroY - this.camY) * follow;

    if (this.shakeMag > 0.15) {
      const jitter = (Math.random() - 0.5) * 0.5;
      const sign = Math.random() > 0.5 ? 1 : -1;
      this.shakeX = (this.shakeDirX * sign + jitter) * this.shakeMag;
      this.shakeY = (this.shakeDirY * sign + jitter) * this.shakeMag;
      this.shakeMag *= Math.exp(-18 * rawDt);
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    this.cameraRoot.position.set(vw * 0.5 + this.shakeX, vh * 0.5 + this.shakeY);
    this.cameraRoot.scale.set(this.screenZoom);
    this.worldContainer.position.set(-this.camX, -this.camY);
  }

  private worldToScreen(wx: number, wy: number): { x: number; y: number } {
    const vw = this.app.screen.width || window.innerWidth;
    const vh = this.app.screen.height || window.innerHeight;
    return {
      x: vw * 0.5 + (wx - this.camX) * this.screenZoom,
      y: vh * 0.5 + (wy - this.camY) * this.screenZoom,
    };
  }

  private pushHudSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 50) return;
    this.lastHudPush = now;

    const skills: SkillState[] = ([1, 2, 3, 4] as SkillId[]).map((id) => ({
      id,
      name: SKILL_METAS[id].name,
      cooldown: this.skillCooldowns[id],
      maxCooldown: SKILL_METAS[id].cooldown,
    }));

    const bossEntity = this.monsters.find((m) => m.isBoss && m.alive);
    const buffs: ActiveBuffSnapshot[] = [];
    if (this.buffSpeedTimer > 0) {
      buffs.push({ id: 'speed', label: '疾風祝福', remaining: this.buffSpeedTimer, duration: 30 });
    }
    if (this.buffCdrTimer > 0) {
      buffs.push({ id: 'cdr', label: '星湧極速', remaining: this.buffCdrTimer, duration: 30 });
    }
    if (this.buffShieldTimer > 0) {
      buffs.push({ id: 'shield', label: '奧義星盾', remaining: this.buffShieldTimer, duration: 3 });
    }

    const minimap: MinimapSnapshot = {
      halfW: this.currentZone.halfW,
      halfH: this.currentZone.halfH,
      heroX: this.heroX,
      heroY: this.heroY,
      portals: this.portals.map((p) => ({ x: p.x, y: p.y, tint: p.arch.tint })),
      chests: this.chests.map((c) => ({ x: c.x, y: c.y, opened: c.opened })),
      shrines: this.shrines.map((s) => ({
        x: s.x,
        y: s.y,
        active: s.cooldown <= 0,
        kind: s.kind,
      })),
      elites: this.monsters
        .filter((m) => m.alive && (m.isElite || m.isBoss))
        .map((m) => ({ x: m.x, y: m.y, isBoss: m.isBoss })),
      npcs: this.npcs.map((n) => ({ x: n.x, y: n.y })),
      waters: this.currentZone.waterRects ?? [],
      bridges: this.currentZone.bridgeRects ?? [],
    };

    this.onHudUpdate({
      stats: { ...this.stats },
      zoneId: this.currentZone.id,
      zoneName: this.currentZone.name,
      zoneTag: this.currentZone.tag,
      zoneTagKind: this.currentZone.tagKind,
      autoMode: this.autoMode,
      autoRange: this.autoRange,
      skills,
      dodgeCooldown: this.dodgeCooldown,
      dodgeMaxCooldown: this.dodgeMaxCooldown,
      dodgeCharges: this.dodgeCharges,
      maxDodgeCharges: this.getMaxDodgeCharges(),
      comboCount: this.comboCount,
      comboRatio: this.comboCount > 0 ? Math.max(0, this.comboTimer / this.comboMaxTime) : 0,
      unlockedTechs: Array.from(this.unlockedTechs),
      quest: this.quests.getSnapshot(),
      buffs,
      minimap,
      tower: {
        active: Boolean(this.currentZone.isTower),
        wave: this.towerWave,
        aliveCount: this.monsters.filter((m) => m.alive).length,
        timer: Math.max(0, this.towerTimer),
      },
      boss: bossEntity
        ? {
            active: true,
            name: bossEntity.name,
            hp: bossEntity.hp,
            maxHp: bossEntity.maxHp,
            phase2: bossEntity.phase2,
          }
        : { active: false, name: '', hp: 0, maxHp: 1, phase2: false },
      perf: {
        fps: Math.round(this.fpsAvg),
        activeVfx: this.vfx.activeCount,
        totalPool: this.vfx.totalPoolCount,
      },
    });
  }
}
