import './styles/astra.css';
import { AstraEngine } from './engine/AstraEngine.js';
import { BlackHoleScene } from './scenes/BlackHoleScene.js';
import { AstraHUD } from './ui/AstraHUD.js';

async function bootstrap() {
  const root = document.getElementById('astra-root');
  const viewport = document.createElement('div');
  viewport.className = 'astra-viewport';
  root.appendChild(viewport);

  const engine = new AstraEngine(viewport, { quality: 'auto' });
  await engine.init();

  const blackHole = new BlackHoleScene();
  await engine.setScene(blackHole);

  const hud = new AstraHUD(viewport, engine);
  hud.mount(blackHole);

  engine.start();

  // Expose for debugging / modular extensions
  window.ASTRA = { engine, scene: blackHole, hud };
}

bootstrap().catch((err) => {
  console.error('ASTRA Engine failed to initialize:', err);
  const root = document.getElementById('astra-root');
  if (root) {
    root.innerHTML = `<div style="padding:24px;color:#fca5a5;font-family:monospace;">ASTRA Init Error: ${err?.message || err}</div>`;
  }
});
