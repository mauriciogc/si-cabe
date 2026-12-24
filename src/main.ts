import './style.css';
import { loadStep, loadDone } from './load-screen.ts';

// (the game is imported here, not at the top: the loading screen can show the level's download and build)
await loadStep(0.12);
const [{ Game }, { townLoader }] = await Promise.all([import('./game/game.ts'), import('./game/town.ts')]);
await loadStep(0.6);
const game = new Game(document.getElementById('game') as HTMLCanvasElement, document.getElementById('hud')!);
await game.init(loadStep);
game.start();
loadDone(() => game.ui.readyUp());
// offline + cache: the build's service worker (vite.config.ts offlineCache), registered once the game runs so its
// precaching doesn't compete with the first load; never in dev (it would serve stale code)
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
// (load timing for scripts/load-time.ts: first frame, then every town tile built)
performance.mark('jalon-start');
const jl: { start: number; tiles?: number } = { start: performance.now() };
(window as unknown as { jalonLoad: object }).jalonLoad = jl;
const watchTiles = () => (townLoader.pending() ? requestAnimationFrame(watchTiles) : (jl.tiles = performance.now()));
requestAnimationFrame(watchTiles);
