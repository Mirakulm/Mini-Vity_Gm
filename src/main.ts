import './styles/index.css';
import { loadGameAssets } from './assets/AssetLoader';
import { SoundManager } from './audio/SoundManager';
import { Game } from './game/Game';
import { InputManager } from './input/InputManager';
import { HudController } from './ui/HudController';

async function bootstrap(): Promise<void> {
  const stageEl = document.getElementById('game-stage')!;
  const sound = new SoundManager();
  const hud = new HudController(sound);

  const input = new InputManager({
    stageEl,
    joystickZone: document.getElementById('joystick-zone')!,
    joystickBase: document.getElementById('joystick-base')!,
    joystickKnob: document.getElementById('joystick-knob')!,
    joystickHint: document.getElementById('joystick-hint')!,
    attackBtn: document.getElementById('btn-attack')!,
    dodgeBtn: document.getElementById('btn-dodge')!,
    skillBtns: [
      { id: 1, el: document.getElementById('btn-skill-1')! },
      { id: 2, el: document.getElementById('btn-skill-2')! },
      { id: 3, el: document.getElementById('btn-skill-3')! },
      { id: 4, el: document.getElementById('btn-skill-4')! },
    ],
    onFirstInteract: () => sound.unlock(),
  });

  const assets = await loadGameAssets();

  const game = new Game({
    assets,
    sound,
    input,
    onHudUpdate: (snap) => hud.render(snap),
    onToast: (msg) => hud.showToast(msg),
  });

  hud.bind(game);
  await game.init(stageEl);

  // Expose debug handle for quick automated checks if needed
  (window as unknown as { __ARPG_GAME__?: Game }).__ARPG_GAME__ = game;
}

void bootstrap();
