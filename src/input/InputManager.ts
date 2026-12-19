import type { InputSnapshot, SkillId } from '../types';

const JOYSTICK_DEADZONE = 10;
const JOYSTICK_MAX_RADIUS = 52;

export class InputManager {
  private readonly keysDown = new Set<string>();
  private readonly stageEl: HTMLElement;
  private readonly joystickZone: HTMLElement;
  private readonly joystickBase: HTMLElement;
  private readonly joystickKnob: HTMLElement;
  private readonly joystickHint: HTMLElement;
  private enabled = false;

  // Dynamic virtual joystick state
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyX = 0;
  private joyY = 0;

  // Mouse left-button attack + cursor aim
  private mouseAttackHeld = false;
  private mouseClientX = 0;
  private mouseClientY = 0;
  private hasMouseMoved = false;

  // Touch action button state
  private touchAttackHeld = false;

  // Edge-triggered queues (consumed per game step)
  private attackQueued = false;
  private dodgeQueued = false;
  private skillQueued: SkillId | null = null;
  private potionQueued: 0 | 1 | 2 | null = null;
  private pageToggleQueued = false;

  private readonly onFirstInteract: () => void;
  private readonly onStageTap?: (clientX: number, clientY: number) => boolean;

  constructor(options: {
    stageEl: HTMLElement;
    joystickZone: HTMLElement;
    joystickBase: HTMLElement;
    joystickKnob: HTMLElement;
    joystickHint: HTMLElement;
    attackBtn: HTMLElement;
    dodgeBtn: HTMLElement;
    skillBtns: Array<{ id: SkillId; el: HTMLElement }>;
    onFirstInteract: () => void;
    onStageTap?: (clientX: number, clientY: number) => boolean;
  }) {
    this.stageEl = options.stageEl;
    this.joystickZone = options.joystickZone;
    this.joystickBase = options.joystickBase;
    this.joystickKnob = options.joystickKnob;
    this.joystickHint = options.joystickHint;
    this.onFirstInteract = options.onFirstInteract;
    this.onStageTap = options.onStageTap;

    this.bindKeyboard();
    this.bindStageMouse();
    this.bindVirtualJoystick();
    this.bindActionButtons(options.attackBtn, options.dodgeBtn, options.skillBtns);
  }

  public queuePotion(idx: 0 | 1 | 2): void {
    this.potionQueued = idx;
  }

  public queuePageToggle(): void {
    this.pageToggleQueued = true;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keysDown.clear();
      this.mouseAttackHeld = false;
      this.touchAttackHeld = false;
      this.attackQueued = false;
      this.dodgeQueued = false;
      this.skillQueued = null;
      this.potionQueued = null;
      this.pageToggleQueued = false;
      this.releaseJoystick();
    }
  }

  private isModalOpen(): boolean {
    return Boolean(document.querySelector('dialog[open], .modal-overlay:not(.is-hidden)'));
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      this.onFirstInteract();
      if (!this.enabled || this.isModalOpen()) return;
      if (
        e.code === 'Space' ||
        e.code === 'Tab' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      this.keysDown.add(e.code);

      if (!e.repeat) {
        if (e.code === 'KeyJ') {
          this.attackQueued = true;
        } else if (e.code === 'Space') {
          this.dodgeQueued = true;
        } else if (e.code === 'Digit1') {
          this.skillQueued = 1;
        } else if (e.code === 'Digit2') {
          this.skillQueued = 2;
        } else if (e.code === 'Digit3') {
          this.skillQueued = 3;
        } else if (e.code === 'Digit4') {
          this.skillQueued = 4;
        } else if (e.code === 'Digit5') {
          this.skillQueued = 5;
        } else if (e.code === 'KeyZ') {
          this.potionQueued = 0;
        } else if (e.code === 'KeyX') {
          this.potionQueued = 1;
        } else if (e.code === 'KeyC') {
          this.potionQueued = 2;
        } else if (e.code === 'Tab') {
          this.pageToggleQueued = true;
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.mouseAttackHeld = false;
      this.touchAttackHeld = false;
      this.releaseJoystick();
    });
  }

  private bindStageMouse(): void {
    this.stageEl.addEventListener('pointerdown', (e) => {
      this.onFirstInteract();
      if (!this.enabled || this.isModalOpen()) return;
      if (this.onStageTap && this.onStageTap(e.clientX, e.clientY)) {
        return;
      }
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.mouseClientX = e.clientX;
        this.mouseClientY = e.clientY;
        this.hasMouseMoved = true;
        this.mouseAttackHeld = true;
        this.attackQueued = true;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        this.mouseClientX = e.clientX;
        this.mouseClientY = e.clientY;
        this.hasMouseMoved = true;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.mouseAttackHeld = false;
      }
    });

    this.stageEl.addEventListener('contextmenu', (e) => e.preventDefault());
    this.stageEl.addEventListener('dblclick', (e) => e.preventDefault());
    this.stageEl.addEventListener(
      'touchstart',
      (e) => {
        if (this.enabled && !this.isModalOpen() && e.touches.length > 1) {
          e.preventDefault();
        }
      },
      { passive: false },
    );
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false } as AddEventListenerOptions);
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false } as AddEventListenerOptions);
  }

  private pendingMouseJoyId: number | null = null;
  private pendingMouseX = 0;
  private pendingMouseY = 0;

  private activateJoystick(pointerId: number, originX: number, originY: number): void {
    this.joystickZone.setPointerCapture(pointerId);
    this.joyPointerId = pointerId;
    this.joyOriginX = originX;
    this.joyOriginY = originY;
    this.joyX = 0;
    this.joyY = 0;

    this.joystickHint.classList.add('faded');
    this.joystickBase.classList.remove('hidden');
    this.joystickBase.style.left = `${this.joyOriginX}px`;
    this.joystickBase.style.top = `${this.joyOriginY}px`;
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
  }

  private bindVirtualJoystick(): void {
    this.joystickZone.addEventListener('pointerdown', (e) => {
      this.onFirstInteract();
      if (!this.enabled || this.isModalOpen()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.joyPointerId !== null) return;

      e.preventDefault();
      if (e.pointerType === 'mouse') {
        // Mouse click attacks immediately unless dragged > 8px into virtual joystick mode
        this.pendingMouseJoyId = e.pointerId;
        this.pendingMouseX = e.clientX;
        this.pendingMouseY = e.clientY;
        this.mouseClientX = e.clientX;
        this.mouseClientY = e.clientY;
        this.hasMouseMoved = true;
        return;
      }

      this.activateJoystick(e.pointerId, e.clientX, e.clientY);
    });

    this.joystickZone.addEventListener('pointermove', (e) => {
      if (this.pendingMouseJoyId === e.pointerId && this.joyPointerId === null) {
        const dist = Math.hypot(e.clientX - this.pendingMouseX, e.clientY - this.pendingMouseY);
        if (dist > 8) {
          this.pendingMouseJoyId = null;
          this.activateJoystick(e.pointerId, this.pendingMouseX, this.pendingMouseY);
        }
      }

      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.joyOriginX;
      const dy = e.clientY - this.joyOriginY;
      const dist = Math.hypot(dx, dy);

      if (dist <= JOYSTICK_DEADZONE) {
        this.joyX = 0;
        this.joyY = 0;
        this.joystickKnob.style.transform = `translate3d(${dx * 0.4}px, ${dy * 0.4}px, 0)`;
        return;
      }

      const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
      const nx = dx / dist;
      const ny = dy / dist;
      const mag = (clamped - JOYSTICK_DEADZONE) / (JOYSTICK_MAX_RADIUS - JOYSTICK_DEADZONE);

      this.joyX = nx * mag;
      this.joyY = ny * mag;
      this.joystickKnob.style.transform = `translate3d(${nx * clamped}px, ${ny * clamped}px, 0)`;
    });

    const endTouch = (e: PointerEvent): void => {
      if (this.pendingMouseJoyId === e.pointerId) {
        this.pendingMouseJoyId = null;
        if (this.joyPointerId === null) {
          // Stationary click on left half triggers basic attack on desktop mouse
          this.attackQueued = true;
        }
      }
      if (e.pointerId === this.joyPointerId) {
        this.releaseJoystick();
      }
    };

    this.joystickZone.addEventListener('pointerup', endTouch);
    this.joystickZone.addEventListener('pointercancel', endTouch);
  }

  private releaseJoystick(): void {
    this.joyPointerId = null;
    this.joyX = 0;
    this.joyY = 0;
    this.joystickBase.classList.add('hidden');
    this.joystickHint.classList.remove('faded');
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
  }

  private bindActionButtons(
    attackBtn: HTMLElement,
    dodgeBtn: HTMLElement,
    skillBtns: Array<{ id: SkillId; el: HTMLElement }>
  ): void {
    const preventZoom = (el: HTMLElement): void => {
      el.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      el.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
        },
        { passive: false },
      );
      el.addEventListener(
        'touchend',
        (e) => {
          e.preventDefault();
        },
        { passive: false },
      );
    };

    preventZoom(attackBtn);
    attackBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onFirstInteract();
      this.touchAttackHeld = true;
      this.attackQueued = true;
      attackBtn.classList.add('pressed');
    });
    const releaseAttack = (): void => {
      this.touchAttackHeld = false;
      attackBtn.classList.remove('pressed');
      if (document.activeElement === attackBtn) {
        (attackBtn as HTMLButtonElement).blur?.();
      }
    };
    attackBtn.addEventListener('pointerup', releaseAttack);
    attackBtn.addEventListener('pointercancel', releaseAttack);
    attackBtn.addEventListener('pointerleave', releaseAttack);

    preventZoom(dodgeBtn);
    dodgeBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onFirstInteract();
      this.dodgeQueued = true;
      dodgeBtn.classList.add('pressed');
    });
    const releaseDodge = (): void => dodgeBtn.classList.remove('pressed');
    dodgeBtn.addEventListener('pointerup', releaseDodge);
    dodgeBtn.addEventListener('pointercancel', releaseDodge);

    for (const { id, el } of skillBtns) {
      preventZoom(el);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onFirstInteract();
        this.skillQueued = id;
        el.classList.add('pressed');
      });
      const rel = (): void => el.classList.remove('pressed');
      el.addEventListener('pointerup', rel);
      el.addEventListener('pointercancel', rel);
    }
  }

  consumeSnapshot(heroScreenX: number, heroScreenY: number): InputSnapshot {
    let kx = 0;
    let ky = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) ky -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) ky += 1;

    let moveX = this.joyX;
    let moveY = this.joyY;
    if (kx !== 0 || ky !== 0) {
      const kLen = Math.hypot(kx, ky);
      moveX = kx / kLen;
      moveY = ky / kLen;
    }

    let aimDirX = 1;
    let aimDirY = 0;
    let hasAimOverride = false;
    if (this.hasMouseMoved && (this.mouseAttackHeld || this.attackQueued)) {
      const dx = this.mouseClientX - heroScreenX;
      const dy = this.mouseClientY - heroScreenY;
      const len = Math.hypot(dx, dy);
      if (len > 16) {
        aimDirX = dx / len;
        aimDirY = dy / len;
        hasAimOverride = true;
      }
    }

    const snap: InputSnapshot = {
      moveX,
      moveY,
      attackPressed: this.attackQueued,
      attackHeld: this.attackQueued || this.touchAttackHeld || this.mouseAttackHeld || this.keysDown.has('KeyJ'),
      dodgePressed: this.dodgeQueued,
      skillPressed: this.skillQueued,
      potionPressed: this.potionQueued,
      pageTogglePressed: this.pageToggleQueued,
      aimDirX,
      aimDirY,
      hasAimOverride,
      isManualMoving: Math.hypot(moveX, moveY) > 0.08,
    };

    this.attackQueued = false;
    this.dodgeQueued = false;
    this.skillQueued = null;
    this.potionQueued = null;
    this.pageToggleQueued = false;
    return snap;
  }
}
