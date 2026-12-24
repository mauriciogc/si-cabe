// Spike hunt (2026-12-22, fps-drops session: "a veces bajan mucho los fps"): opens dev.html?play in headless Chrome
// without vsync, waits for the tiles near la Salida, then drives the van along the streets itself (it is placed on a
// route every physics step, ~SPEED m/s: the same run every time) through every town's ring, and records each frame:
// its interval, the CPU time of each system (physics+traffic step, town tick, walkers, traffic sync, job, render) and
// what happened in it (new shader programs, new geometries/textures = first GPU uploads, tiles built, JS heap drop =
// GC). Prints the slow frames with their likely cause and a summary per cause. Needs the dev server (npm run dev).
//   node scripts/spike-hunt.ts [secs] [speed m/s]      env MENU=1: start from the start screen like the real game
//   env JSFLAGS='--trace-deopt' passes V8 flags to Chrome, its output in the scratchpad's chrome-spike.log
//   env PROFILE=1: also a CPU profile over the run (self time per function)
//   env ALLOC=1: also a sampling heap profile over the run (who allocates the garbage the GC then collects)
//   env OFF=traffic,walkers,…: those systems off for the run (their update() skipped)
//   (ALLOC=old: only what lives through the minor GCs: what fills the old space and so brings the major GC pauses)
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { openSync } from 'node:fs';

const secs = +(process.argv[2] ?? 90), SPEED = +(process.argv[3] ?? 22);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9950 + Math.floor(Math.random() * 40);
const prof = resolve('/private/tmp/claude-501/s/645256757756/scratchpad', `chrome-spike-${port}`);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1280,720',
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--enable-precise-memory-info', '--no-first-run', '--mute-audio', ...(process.env.JSFLAGS ? [`--js-flags=${process.env.JSFLAGS}`] : []), 'about:blank'],
  { stdio: process.env.JSFLAGS ? ['ignore', openSync(resolve(prof, '..', 'chrome-spike.log'), 'w'), 'ignore'] : 'ignore' });
// (always close Chrome: a headless one left open keeps running the game and eats the real game's CPU/GPU)
const closeChrome = () => { try { chrome.kill('SIGKILL'); } catch {} };
process.on('exit', closeChrome);
process.on('uncaughtException', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('SIGINT', () => { closeChrome(); process.exit(130); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let wsUrl = '';
for (let i = 0; i < 80 && !wsUrl; i++) {
  try { wsUrl = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as any[]).find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? ''; } catch {}
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map<number, (v: any) => void>();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && waiting.has(m.id)) waiting.get(m.id)!(m), waiting.delete(m.id);
  if (m.method === 'Runtime.exceptionThrown') console.error('page error:', m.params.exceptionDetails?.exception?.description?.slice(0, 300));
});
const send = (method: string, params: object = {}) => new Promise<any>((res) => { const i = ++id; waiting.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr: string) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval failed');
  return r.result?.result?.value;
};
await send('Runtime.enable');
// (env SIZE=320x180: a tiny canvas, to tell GPU fill cost from CPU cost)
const [W, H] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
const t0 = Date.now();
await send('Page.navigate', { url: `http://localhost:5173/dev.html${process.env.MENU ? '' : '?play'}` });
while (!(await ev('!!window.review && !!window.game').catch(() => false))) { if (Date.now() - t0 > 180000) throw new Error('page never ready'); await sleep(400); }
console.log('page ready', ((Date.now() - t0) / 1000).toFixed(1), 's');
if (process.env.MENU) { await sleep(8000); console.log('menu time over, tiles pending', await ev('review.pending()')); }
else while ((await ev('review.pending()')) > 0 && Date.now() - t0 < 120000) await sleep(500);
console.log('tiles pending', await ev('review.pending()'), 'at', ((Date.now() - t0) / 1000).toFixed(1), 's');

// the in-page recorder + driver
const setup = `(async () => {
  const L = await import('/src/sim/level.ts');
  const g = window.game, info = g.renderer.info;
  const rings = L.ROADS.filter((r) => r.closed && /^la vuelta de/.test(r.name));
  const pts = [g.car.position()];
  for (const r of rings) pts.push(r.dense[0], r.dense[Math.floor(r.dense.length / 2)]);
  pts.push(L.SPAWN.pos);
  const path = [];
  for (let i = 1; i < pts.length; i++) path.push(...L.route({ x: pts[i - 1].x, z: pts[i - 1].z }, { x: pts[i].x, z: pts[i].z }, false).points);
  // resample by arc length
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  const at = (s) => { s = s % cum[cum.length - 1]; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const a = path[lo], b = path[hi], t = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; };
  const R = window.__spike = { frames: [], cur: null, s: 0, len: cum[cum.length - 1], route: rings.map((r) => r.name) };
  const time = (obj, key, slot) => { const f = obj[key]; obj[key] = function (...a) { const t = performance.now(); const v = f.apply(this, a); if (R.cur) R.cur[slot] += performance.now() - t; return v; }; };
  // place the van on the route every physics step (yaw from the tangent), then let the step run as usual
  // (env OFF=traffic,walkers: those systems off for the run, to tell what fills the old space)
  for (const k of '${process.env.OFF ?? ''}'.split(',').filter(Boolean)) {
    if (k === 'traffic') g.traffic.enabled = false;
    else if (k === 'walkers') g.walkers.update = () => {};
    else if (k === 'render') g.looks.render = () => {};
    else g[k].update = () => {};
  }
  const fs = g.fixedStep;
  g.fixedStep = function () {
    R.s += ${SPEED} / 60;
    const p = at(R.s), q = at(R.s + 4), yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const b = this.car.body;
    b.setTranslation({ x: p.x, y: L.surfaceY(p.x, p.z) + 0.7, z: p.z }, true);
    b.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    b.setLinvel({ x: Math.sin(yaw) * ${SPEED}, y: 0, z: Math.cos(yaw) * ${SPEED} }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const t = performance.now(); fs.call(this); if (R.cur) R.cur.phys += performance.now() - t;
  };
  time(g, 'syncProps', 'town');
  time(g.traffic, 'step', 'tstep');
  time(g.traffic, 'remove', 'trem');
  time(g.traffic, 'spawn', 'tspawn');
  time(g.traffic, 'touching', 'ttouch');
  time(g.traffic, 'junctionFree', 'tjunc');
  time(g.job, 'nextOffer', 'offer');
  time(g.job, 'renderCards', 'cards');
  time(g.world, 'step', 'wstep');
  time(g.car, 'update', 'car');
  time(g.job, 'onCrash', 'crash');
  time(g.abilities, 'step', 'abil');
  time(g.walkers, 'update', 'walk');
  time(g.traffic, 'sync', 'tsync');
  time(g.job, 'update', 'job');
  time(g.looks, 'render', 'render');
  time(g.comic, 'update', 'comic');
  time(g.minimap, 'update', 'map');
  // WebGL uploads per frame: buffer/texture bytes and the time spent in shader compile/link (and its blocking query)
  const gl = g.renderer.getContext();
  const glw = (name, slot, bytes) => { const f = gl[name].bind(gl); gl[name] = (...a) => { const t = performance.now(); const v = f(...a); if (R.cur) { R.cur[slot + 'Ms'] += performance.now() - t; R.cur[slot + 'B'] += bytes ? bytes(a) : 1; } return v; }; };
  const size = (x) => (x && x.byteLength) || 0;
  R.bufSizes = {};
  R.bufNew = {};
  { const f = gl.bufferData.bind(gl); gl.bufferData = (...a) => { const b = typeof a[1] === 'number' ? a[1] : a[1].byteLength; const k = b + (a[2] === gl.STATIC_DRAW ? 's' : 'd') + (a[0] === gl.ELEMENT_ARRAY_BUFFER ? 'i' : ''); R.bufNew[k] = (R.bufNew[k] ?? 0) + 1; return f(...a); }; }
  { const f = gl.bufferSubData.bind(gl); gl.bufferSubData = (...a) => { const b = a[4] !== undefined ? a[4] * a[2].BYTES_PER_ELEMENT : a[2].byteLength; R.bufSizes[b] = (R.bufSizes[b] ?? 0) + 1; return f(...a); }; }
  glw('bufferData', 'buf', (a) => (typeof a[1] === 'number' ? a[1] : size(a[1])));
  glw('bufferSubData', 'buf', (a) => (a[4] !== undefined ? a[4] * a[2].BYTES_PER_ELEMENT : size(a[2])));
  glw('texImage2D', 'tex', (a) => (a.length >= 9 ? size(a[8]) : (a[5]?.width ?? 0) * (a[5]?.height ?? 0) * 4));
  glw('texSubImage2D', 'tex', (a) => (a.length >= 9 ? size(a[8]) : (a[6]?.width ?? 0) * (a[6]?.height ?? 0) * 4));
  glw('compileShader', 'sh');
  glw('linkProgram', 'sh');
  glw('getProgramParameter', 'shq');
  // first draws: which objects' draws upload buffers (bytes sent by bufferData inside their draw call)
  R.firstGeo = {};
  { const rbd = g.renderer.renderBufferDirect;
    g.renderer.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) {
      const b0 = R.cur ? R.cur.bufB : 0, v = rbd.call(this, cam, sc, geo, mat, obj, grp);
      if (R.cur && R.cur.bufB - b0 > 4096) {
        let q = obj, path = [];
        while (q && path.length < 3) { const u = q.userData; path.push((q.name || q.type) + (u.near ? ':near' : u.mid ? ':mid' : u.far ? ':far' : u.detail ? ':detail' : u.isHull ? ':hull' : u.sealed ? ':tile' : '')); q = q.parent; }
        const k = path.join('<') + ' ' + mat.type, e = (R.firstGeo[k] ??= [0, 0]);
        e[0]++, (e[1] += R.cur.bufB - b0);
      }
      return v;
    }; }
  const fr = g.frame;
  let last = performance.now(), prog = info.programs.length, geo = info.memory.geometries, tex = info.memory.textures, heap = performance.memory.usedJSHeapSize, pend = review.pending();
  g.frame = function () {
    const now = performance.now();
    R.cur = { t: now, dt: now - last, phys: 0, town: 0, walk: 0, tsync: 0, job: 0, render: 0, comic: 0, map: 0, tstep: 0, wstep: 0, car: 0, crash: 0, abil: 0, ttouch: 0, tjunc: 0, trem: 0, tspawn: 0, offer: 0, cards: 0, bufMs: 0, bufB: 0, texMs: 0, texB: 0, shMs: 0, shB: 0, shqMs: 0, shqB: 0, cpu: 0 };
    last = now;
    fr.call(this);
    const c = R.cur;
    c.cpu = performance.now() - now;
    const p = info.programs.length, gg = info.memory.geometries, tt = info.memory.textures, h = performance.memory.usedJSHeapSize, pe = review.pending();
    c.prog = p - prog; if (c.prog > 0) { const np = new Set(info.programs.slice(-c.prog)); const users = []; this.scene.traverse((o) => { if (!o.material) return; for (const m of [o.material].flat()) { const pr = this.renderer.properties.get(m).currentProgram; if (pr && np.has(pr) && users.length < 4) { let q = o, path = []; while (q && path.length < 4) { path.push((q.name || q.type) + (q.userData?.near ? ':near' : q.userData?.mid ? ':mid' : q.userData?.far ? ':far' : q.userData?.detail ? ':detail' : q.userData?.isHull ? ':hull' : '')); q = q.parent; } users.push(m.type + (m.name ? '(' + m.name + ')' : '') + ' on ' + path.join('<') + ' {' + Object.keys(o.userData).join(',') + '} ' + o.geometry?.type + ' attrs=' + Object.keys(o.geometry?.attributes ?? {}).join('/') + (m.uniforms ? ' u=' + Object.keys(m.uniforms).slice(0, 8).join('/') : '') + ' @' + Math.round(o.matrixWorld.elements[12]) + ',' + Math.round(o.matrixWorld.elements[14]) + (o.isInstancedMesh ? ' inst' : '') + ' vis=' + o.visible); } } }); c.progNames = [...np].map((q) => q.name + ' ' + q.cacheKey.split(',').slice(0, 3).join('/')).concat(users); } c.geo = gg - geo; c.tex = tt - tex; c.heap = (h - heap) / 1048576; c.tiles = pend - pe;
    c.calls = info.render.calls; c.tris = info.render.triangles; c.cars = this.traffic.cars?.length ?? 0;
    const cp = this.car.position(); c.x = Math.round(cp.x); c.z = Math.round(cp.z);
    prog = p; geo = gg; tex = tt; heap = h; pend = pe;
    R.frames.push(c);
    R.cur = null;
  };
  return { len: Math.round(R.len), route: R.route };
})()`;
console.log('route', JSON.stringify(await ev(setup)));
if (process.env.PROFILE) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 200 }); await send('Profiler.start'); }
if (process.env.ALLOC) { await send('HeapProfiler.enable'); await send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: process.env.ALLOC !== 'old' }); }
await sleep(secs * 1000);
if (process.env.PROFILE) {
  const { result } = await send('Profiler.stop');
  const nodes = result.profile.nodes as any[], dt = result.profile.timeDeltas as number[], smp = result.profile.samples as number[];
  const self = new Map<number, number>();
  smp.forEach((x, i) => self.set(x, (self.get(x) ?? 0) + (dt[i] ?? 0)));
  const byFn = new Map<string, number>();
  for (const n of nodes) { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()?.split('?')[0]}:${n.callFrame.lineNumber + 1}`; byFn.set(k, (byFn.get(k) ?? 0) + (self.get(n.id) ?? 0)); }
  const tot = [...byFn.values()].reduce((a, b) => a + b, 0);
  console.log('CPU self time, top functions (% of all samples, idle included):');
  for (const [k, v] of [...byFn].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`  ${((100 * v) / tot).toFixed(1).padStart(5)}%  ${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`);
  // env CALLERS=fnName: where that function's time comes from (its first caller outside its own recursion, 3 up)
  if (process.env.CALLERS) {
    const byId = new Map(nodes.map((n) => [n.id, n])), parent = new Map<number, any>();
    for (const n of nodes) for (const ch of n.children ?? []) parent.set(ch, n);
    const total = (n: any): number => (self.get(n.id) ?? 0) + (n.children ?? []).reduce((a: number, ch: number) => a + total(byId.get(ch)), 0);
    const from = new Map<string, number>();
    for (const n of nodes) {
      if (n.callFrame.functionName !== process.env.CALLERS) continue;
      const p0 = parent.get(n.id);
      if (p0?.callFrame.functionName === process.env.CALLERS) continue;
      const chain: string[] = [];
      for (let q = p0; q && chain.length < 3; q = parent.get(q.id)) chain.push(`${q.callFrame.functionName || '(anon)'}:${q.callFrame.lineNumber + 1}`);
      const k = chain.join(' < ');
      from.set(k, (from.get(k) ?? 0) + total(n));
    }
    console.log(`${process.env.CALLERS} called from (total time):`);
    for (const [k, v] of [...from].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`  ${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`);
  }
}
if (process.env.ALLOC) {
  const { result } = await send('HeapProfiler.stopSampling');
  const by = new Map<string, number>();
  const walk = (n: any) => { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()?.split('?')[0]}:${n.callFrame.lineNumber + 1}`; by.set(k, (by.get(k) ?? 0) + n.selfSize); n.children.forEach(walk); };
  walk(result.profile.head);
  const tot = [...by.values()].reduce((a, b) => a + b, 0);
  console.log(`allocated ~${(tot / 1048576).toFixed(0)} MB over ${secs} s (${(tot / 1048576 / secs).toFixed(1)} MB/s); top allocators:`);
  for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${(v / 1048576).toFixed(1).padStart(7)} MB  ${k}`);
  // the top 8: their callers, 4 frames up
  const top = new Set([...by].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k));
  const chains = new Map<string, number>();
  const up = (n: any, stack: string[]) => {
    const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()?.split('?')[0]}:${n.callFrame.lineNumber + 1}`;
    if (top.has(k) && n.selfSize) { const c = [k, ...stack.slice(-4).reverse()].join(' < '); chains.set(c, (chains.get(c) ?? 0) + n.selfSize); }
    n.children.forEach((ch: any) => up(ch, [...stack, k]));
  };
  up(result.profile.head, []);
  console.log('callers of the top allocators:');
  for (const [k, v] of [...chains].sort((a, b) => b[1] - a[1]).slice(0, 16)) console.log(`  ${(v / 1048576).toFixed(1).padStart(7)} MB  ${k}`);
}
const firstGeo: Record<string, number> = await ev('window.__spike.firstGeo');
console.log('draws that uploaded buffers while driving, by owner: ' + Object.entries(firstGeo as unknown as Record<string, [number, number]>).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14).map(([k, [n, by]]) => `${n}× ${(by / 1048576).toFixed(1)}MB ${k}`).join(' · '));
const bufSizes: Record<string, number> = await ev('window.__spike.bufSizes');
const bufNew: Record<string, number> = await ev('window.__spike.bufNew');
const frames: any[] = await ev('(() => { const f = window.__spike.frames; window.__spike.frames = []; return f; })()');
ws.close(); closeChrome();

// the frame AFTER a long one carries its GPU cost (the GPU work queued by a frame shows up as the next rAF's wait)
frames.shift();
const dts = frames.map((f) => f.dt).sort((a, b) => a - b);
const q = (p: number) => dts[Math.floor(dts.length * p)];
console.log(`\n${frames.length} frames over ${secs} s · interval ms median ${q(0.5).toFixed(1)} p95 ${q(0.95).toFixed(1)} p99 ${q(0.99).toFixed(1)} max ${dts[dts.length - 1].toFixed(1)}`);
const med = q(0.5), SLOW = Math.max(25, med * 2.5);
const cause = (f: any, prev: any) => {
  const c: string[] = [];
  if (f.prog > 0) c.push(`shader×${f.prog}`);
  if (f.geo > 0) c.push(`geo+${f.geo}`);
  if (f.tex > 0) c.push(`tex+${f.tex}`);
  if (f.tiles > 0) c.push(`tiles${f.tiles}`);
  if (f.heap < -4) c.push(`GC${f.heap.toFixed(0)}MB`);
  const sys = ['phys', 'town', 'walk', 'tsync', 'job', 'render', 'comic', 'map'].map((k) => [k, f[k]] as [string, number]).sort((a, b) => b[1] - a[1])[0];
  if (sys[1] > 6) c.push(`${sys[0]} ${sys[1].toFixed(0)}ms`);
  if (f.dt - f.cpu > 12 && f.cpu < f.dt * 0.5) c.push(`wait ${(f.dt - f.cpu).toFixed(0)}ms (GPU/GC/browser)`);
  if (f.bufB > 2e5 || f.bufMs > 2) c.push(`buf ${(f.bufB / 1048576).toFixed(1)}MB ${f.bufMs.toFixed(0)}ms`);
  if (f.texB > 2e5 || f.texMs > 2) c.push(`texup ${(f.texB / 1048576).toFixed(1)}MB ${f.texMs.toFixed(0)}ms`);
  if (f.shMs + f.shqMs > 1) c.push(`compile ${(f.shMs + f.shqMs).toFixed(0)}ms`);
  if (prev && (prev.bufB > 2e5 || prev.texB > 2e5)) c.push(`prev:up ${((prev.bufB + prev.texB) / 1048576).toFixed(1)}MB`);
  if (prev && (prev.prog > 0 || prev.geo > 0 || prev.tex > 0)) c.push(`prev:${prev.prog ? 'shader ' : ''}${prev.geo ? 'geo ' : ''}${prev.tex ? 'tex' : ''}`.trim());
  return c.length ? c.join(' · ') : '?';
};
const slow = frames.map((f, i) => ({ f, i })).filter(({ f }) => f.dt > SLOW);
console.log(`slow frames (> ${SLOW.toFixed(0)} ms): ${slow.length}`);
console.log('   t(s)     dt    cpu  phys  town  walk tsync  rend   calls  ktris cars   x,z   cause');
const tStart = frames[0]?.t ?? 0;
for (const { f, i } of slow.slice(0, 60))
  console.log(`${((f.t - tStart) / 1000).toFixed(1).padStart(7)} ${f.dt.toFixed(0).padStart(6)} ${f.cpu.toFixed(0).padStart(6)} ${f.phys.toFixed(0).padStart(5)} ${f.town.toFixed(0).padStart(5)} ${f.walk.toFixed(0).padStart(5)} ${f.tsync.toFixed(0).padStart(5)} ${f.render.toFixed(0).padStart(5)} ${String(f.calls).padStart(7)} ${(f.tris / 1000).toFixed(0).padStart(6)} ${String(f.cars).padStart(4)} ${f.x},${f.z}  ${cause(f, frames[i - 1])}`);
// totals: what the run did, and mean CPU per system
const sum = (k: string) => frames.reduce((a, f) => a + f[k], 0);
console.log(`\nuploads: buffers ${(sum('bufB') / 1048576).toFixed(0)} MB in ${sum('bufMs').toFixed(0)} ms · textures ${(sum('texB') / 1048576).toFixed(0)} MB in ${sum('texMs').toFixed(0)} ms · compile/link ${sum('shMs').toFixed(0)} ms + status ${sum('shqMs').toFixed(0)} ms; biggest buffer frames: ` + [...frames].sort((a, b) => b.bufB - a.bufB).slice(0, 6).map((f) => `${((f.t - tStart) / 1000).toFixed(1)}s ${(f.bufB / 1048576).toFixed(1)}MB @${f.x},${f.z}`).join(' | '));
console.log('bufferSubData by size (bytes ×calls per frame = KB/frame): ' + Object.entries(bufSizes).map(([b, n]) => [+b, n]).sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, 12).map(([b, n]) => `${b}×${(n / frames.length).toFixed(1)}=${((b * n) / frames.length / 1024).toFixed(0)}`).join(' · '));
console.log('bufferData by size (s static / d dynamic, i index; count over the run, MB): ' + Object.entries(bufNew).map(([k, n]) => [k, n, parseInt(k) * n]).sort((a: any, b: any) => b[2] - a[2]).slice(0, 14).map(([k, n, t]: any) => `${k}×${n}=${(t / 1048576).toFixed(0)}`).join(' · '));
console.log(`whole run: shaders compiled ${sum('prog')} · geometries +${sum('geo')} · textures +${sum('tex')} · tiles built ${sum('tiles')}`);
console.log('mean CPU ms/frame: ' + ['cpu', 'phys', 'town', 'walk', 'tsync', 'job', 'render', 'comic', 'map'].map((k) => `${k} ${(sum(k) / frames.length).toFixed(2)}`).join(' · '));
console.log('max  CPU ms/frame: ' + ['cpu', 'phys', 'town', 'walk', 'tsync', 'job', 'render'].map((k) => `${k} ${Math.max(...frames.map((f) => f[k])).toFixed(1)}`).join(' · '));
const HK = ['phys', 'tstep', 'trem', 'tspawn', 'ttouch', 'tjunc', 'offer', 'cards', 'wstep', 'car', 'crash', 'abil', 'town', 'walk', 'tsync', 'job', 'comic', 'map'];
const heavy = frames.filter((f) => HK.some((k) => f[k] > 5));
if (heavy.length) console.log(`frames with one system > 5 ms: ${heavy.length}: ` + heavy.slice(0, 30).map((f) => `${((f.t - tStart) / 1000).toFixed(1)}s ` + HK.filter((k) => f[k] > 5).map((k) => `${k} ${f[k].toFixed(0)}`).join(' ')).join(' | '));
const withProg = frames.filter((f) => f.prog > 0);
if (withProg.length) console.log('frames compiling shaders:\n' + withProg.map((f) => `  ${((f.t - tStart) / 1000).toFixed(1)}s ×${f.prog} render ${f.render.toFixed(0)}ms @${f.x},${f.z}: ${(f.progNames ?? []).join(' | ')}`).join('\n'));
process.exit(0);
