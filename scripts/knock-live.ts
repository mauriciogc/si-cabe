// Dev check in the real game (dev server): drive the van into the knockable props on a pier and see they fly.
// `node scripts/knock-live.ts ["el Muelle Tres"]`
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
const pier = process.argv[2] ?? 'el Muelle Tres';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const port = 9450 + Math.floor(Math.random() * 100);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${resolve('/private/tmp/claude-501/s/654587824728/scratchpad', `chrome-kl-${port}`)}`, '--window-size=960,540',
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const closeChrome = () => { try { chrome.kill('SIGKILL'); } catch {} };
process.on('exit', closeChrome);
process.on('unhandledRejection', (e) => { console.error(e); closeChrome(); process.exit(1); });
let wsUrl = '';
for (let i = 0; i < 80 && !wsUrl; i++) { try { wsUrl = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as any[]).find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? ''; } catch {} if (!wsUrl) await sleep(200); }
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map<number, (v: any) => void>();
ws.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id && waiting.has(m.id)) waiting.get(m.id)!(m), waiting.delete(m.id); if (m.method === 'Runtime.exceptionThrown') console.log('page error:', m.params.exceptionDetails?.exception?.description?.slice(0, 200)); });
const send = (method: string, params: object = {}) => new Promise<any>((res) => { const i = ++id; waiting.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e: string) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result?.result?.value; };
await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:5173/dev.html?play' });
while (!(await ev('!!(window.game && window.game.props && window.game.props.length)').catch(() => false))) await sleep(500);
await sleep(3000);
const out = await ev(`(async () => {
  const L = await import('/src/sim/level.ts');
  const g = window.game, r = L.ROADS.find((q) => q.name === ${JSON.stringify(pier)});
  const onPier = g.props.filter((p) => ['cart','pot','bench','bin','table','crate'].includes(p.def.kind) && r.dense.some((d) => Math.hypot(d.x - p.def.x, d.z - p.def.z) < r.w / 2 + 1));
  const res = [];
  for (const p of onPier.slice(0, 8)) {
    // along the pier toward the prop, from 10 m before it, at its offset across
    let k = 0, bd = 1e9; r.dense.forEach((d, i) => { const dd = Math.hypot(d.x - p.def.x, d.z - p.def.z); if (dd < bd) (bd = dd), (k = i); });
    const a = r.dense[Math.max(0, k - 1)], b = r.dense[Math.min(r.dense.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
    // (the van's side kept 0.4 m off the rail: the props stand against it; MODE=angle comes in at 25° from the lane)
    const c = r.dense[k], nx = -tz, nz = tx, off = (p.def.x - c.x) * nx + (p.def.z - c.z) * nz, lim = r.w / 2 - 1.5, o2 = Math.max(-lim, Math.min(lim, off));
    const px = c.x + nx * o2 + (p.def.x - c.x - nx * off), pz = c.z + nz * o2 + (p.def.z - c.z - nz * off);
    const ang = '${process.env.MODE ?? ''}' === 'angle' ? -Math.sign(off) * 0.44 : 0, dx = tx * Math.cos(ang) - nx * Math.sin(ang), dz = tz * Math.cos(ang) - nz * Math.sin(ang);
    const sx = p.def.x - dx * 10 + (px - p.def.x) * (ang ? 0 : 1), sz = p.def.z - dz * 10 + (pz - p.def.z) * (ang ? 0 : 1), yaw = Math.atan2(dx, dz);
    const p0 = p.body.translation(), fixed0 = p.body.isFixed();
    g.placeCar({ x: sx, y: L.surfaceY(sx, sz) + 1.2, z: sz }, yaw);
    let vmin = 99;
    for (let f = 0; f < 90; f++) {
      if (f < 30) g.car.body.setLinvel({ x: dx * 12, y: g.car.body.linvel().y, z: dz * 12 }, true);
      await new Promise((ok) => requestAnimationFrame(ok));
      const v = g.car.body.linvel(); if (f > 5 && f < 40) vmin = Math.min(vmin, Math.hypot(v.x, v.z));
    }
    const p1 = p.body.translation();
    res.push(p.def.x.toFixed(1) + ',' + p.def.z.toFixed(1) + ' ' + p.def.kind + ' fixed0 ' + fixed0 + ' moved ' + Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) + ' m dy ' + (p1.y - p0.y).toFixed(1) + ' y0 ' + p0.y.toFixed(1) + ' surf ' + L.surfaceY(p.def.x, p.def.z).toFixed(1) + ' gr ' + L.groundY(p.def.x, p.def.z).toFixed(1) + ', van min ' + vmin.toFixed(1) + ' m/s, now fixed ' + p.body.isFixed());
  }
  return res.join('\\n');
})()`);
console.log(out);
ws.close(); closeChrome(); process.exit(0);
