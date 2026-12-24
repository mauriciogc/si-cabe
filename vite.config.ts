import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import { resolve, join } from 'node:path';
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { levelHash, LEVEL_SOURCES } from './scripts/level-hash.ts';
import { gzipSync } from 'node:zlib';
import { execFile } from 'node:child_process';

const dir = import.meta.dirname;
const LEVEL = resolve(dir, 'src/sim/level.ts');
const BUMP_PLAN = resolve(dir, 'src/sim/bump-list.ts'); // (the jump bumps: dev tool B writes it)
const BUMP_HEAD = 'export const BUMP_LIST: BumpPlan[] = ';
const ZONE_EDITS = resolve(dir, 'src/sim/zone-edits.ts'); // (zones removed / added by hand: dev tool O writes it)
// (the level's hash covers every file in scripts/level-hash.ts LEVEL_SOURCES)

/** Physics in the browser: '@dimforge/rapier3d-compat' (inline base64 wasm, used by the node scripts) becomes the
 * plain package with its .wasm served as a separate file (src/web/rapier*.ts). */
function rapierWasmFile(): Plugin {
  return {
    name: 'rapier-wasm-file',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === '@dimforge/rapier3d-compat') return resolve(dir, 'src/web/rapier.ts');
      if (/(^|\/)rapier_wasm3d(\.js)?$/.test(source) && importer?.includes('@dimforge/rapier3d/')) return resolve(dir, 'src/web/rapier-glue.ts');
      return null;
    },
  };
}

/** The baked level (src/sim/bake.ts): writes level.ts's source hash into it, and makes the matching bake with
 * scripts/bake.ts in node — in dev at start and on every save of level.ts (served at /__bake/level.bin), in the
 * build as level-bake.bin. Each bake is cached by hash in node_modules/.jalon-bake. */
function levelBake(): Plugin {
  const cache = join(dir, 'node_modules/.jalon-bake');
  const running = new Map<string, Promise<string>>();
  const bake = (): Promise<string> => {
    const hash = levelHash();
    const file = join(cache, `${hash}.bin`);
    if (existsSync(file)) return Promise.resolve(file);
    let p = running.get(hash);
    if (!p) {
      mkdirSync(cache, { recursive: true });
      p = new Promise<string>((ok, fail) =>
        execFile('node', [join(dir, 'scripts/bake.ts'), file, hash], { cwd: dir }, (err, out, errOut) => {
          running.delete(hash);
          if (err) fail(new Error(errOut || err.message));
          else (console.log('[level bake]', out.trim()), ok(file));
        }),
      );
      running.set(hash, p);
    }
    return p;
  };
  return {
    name: 'level-bake',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('?')[0] !== LEVEL) return null;
      const out = code.replace("const LEVEL_HASH: string = 'unbaked';", `const LEVEL_HASH: string = '${levelHash()}';`);
      return { code: out, map: null };
    },
    configureServer(server: ViteDevServer) {
      bake().catch((e) => console.warn('[level bake] failed, the game computes the level live:', e.message));
      server.watcher.on('change', (f) => {
        if (!LEVEL_SOURCES.includes(resolve(f))) return;
        if (resolve(f) !== LEVEL) {
          // level.ts carries the hash: transform it again
          const m = server.moduleGraph.getModuleById(LEVEL);
          if (m) server.moduleGraph.invalidateModule(m);
        }
        bake().catch((e) => console.warn('[level bake] failed:', e.message));
      });
      // not baked yet (level.ts was just saved): 404 at once, the page computes the level live (as fast as before)
      // and the bake finishes in the background for the next load
      // the dev pen's sketches (src/dev-pen.ts): strokes + a picture of the view, kept in .sketch/ for Claude to read
      // the dev page's World Review (src/dev-review.ts): captures into .review/<set>/<name>.png
      server.middlewares.use('/__review', (req, res) => {
        if (req.method !== 'POST') return void ((res.statusCode = 405), res.end());
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          try {
            const b = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const safe = (s: string) => String(s).replace(/[\/\\:*?"<>|]/g, '_').slice(0, 120);
            const dir = resolve('.review', safe(b.set || 'manual'));
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(dir, `${safe(b.name)}.png`), Buffer.from(String(b.png ?? '').split(',')[1] ?? '', 'base64'));
            if (b.stats) writeFileSync(join(dir, `${safe(b.name)}.txt`), String(b.stats));
            res.end('ok');
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
      server.middlewares.use('/__sketch', (req, res) => {
        if (req.method !== 'POST') return void ((res.statusCode = 405), res.end());
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const dir = resolve('.sketch'), stamp = new Date().toISOString().replace(/[:.]/g, '-');
            mkdirSync(dir, { recursive: true });
            const png = Buffer.from(String(body.png ?? '').split(',')[1] ?? '', 'base64');
            delete body.png;
            // (autosaves also keep a rolling copy, the last 30: one stray key cleared a whole sketch once)
            if (body.auto) {
              const keep = readdirSync(dir).filter((f) => f.startsWith('auto-')).sort();
              for (const f of keep.slice(0, Math.max(0, keep.length - 29))) unlinkSync(join(dir, f));
            }
            for (const name of body.auto ? ['latest', `auto-${stamp}`] : ['latest', stamp]) {
              writeFileSync(join(dir, `${name}.json`), JSON.stringify(body, null, 1));
              if (png.length) writeFileSync(join(dir, `${name}.png`), png);
            }
            res.end('ok');
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
      // the dev page's zone tool (src/dev-zones.ts): rewrites src/sim/zone-edits.ts with the zones removed / added
      server.middlewares.use('/__zones', (req, res) => {
        if (req.method !== 'POST') return void ((res.statusCode = 405), res.end());
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          try {
            const b = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const num = (v: unknown) => Math.round(Number(v) * 10) / 10;
            const remove = (b.remove ?? []).map((e: { name: string; x: number; z: number }) => ({ name: String(e.name), x: num(e.x), z: num(e.z) }));
            const add = (b.add ?? []).map((e: { x: number; z: number; name?: string; here?: boolean }) => ({ x: num(e.x), z: num(e.z), ...(e.name ? { name: String(e.name) } : {}), ...(e.here ? { here: true } : {}) }));
            if ([...remove, ...add].some((e) => !Number.isFinite(e.x) || !Number.isFinite(e.z))) throw new Error('bad point');
            const src = readFileSync(ZONE_EDITS, 'utf8');
            const head = src.slice(0, src.indexOf('export const ZONE_EDITS'));
            const list = (a: unknown[]) => (a.length ? '[\n' + a.map((e) => '    ' + JSON.stringify(e) + ',\n').join('') + '  ]' : '[]');
            writeFileSync(ZONE_EDITS, `${head}export const ZONE_EDITS: ZoneEdits = {\n  remove: ${list(remove)},\n  add: ${list(add)},\n};\n`);
            res.end('ok');
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
      // dev bump tool (src/dev-bumps.ts): the jump bumps placed by the user, src/sim/bump-list.ts (level.ts builds
      // them: saving reloads the page and rebakes)
      server.middlewares.use('/__bumps', (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        // (the file's array is plain JSON after BUMP_HEAD)
        const src = readFileSync(BUMP_PLAN, 'utf8'), at = src.indexOf(BUMP_HEAD);
        if (req.method === 'GET') return void res.end(src.slice(at + BUMP_HEAD.length).trim().replace(/;$/, ''));
        if (req.method !== 'POST') return void ((res.statusCode = 405), res.end());
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          try {
            const num = (v: unknown, k = 10) => {
              const n = Math.round(Number(v) * k) / k;
              if (!Number.isFinite(n)) throw new Error('bad number');
              return n;
            };
            const list = (JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>[]).map((b) => ({
              id: String(b.id).slice(0, 40),
              name: String(b.name ?? '').slice(0, 80),
              size: b.size === 'mediana' ? 'mediana' : 'chica',
              x: num(b.x), z: num(b.z), yaw: num(b.yaw, 1000), w: num(b.w), h: num(b.h, 100), angle: num(b.angle),
              status: b.status === 'aprobada' ? 'aprobada' : 'propuesta',
              note: String(b.note ?? '').slice(0, 300),
            }));
            writeFileSync(BUMP_PLAN, src.slice(0, at) + BUMP_HEAD + '[\n' + list.map((b) => '  ' + JSON.stringify(b)).join(',\n') + '\n];\n');
            res.end('ok');
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
      server.middlewares.use('/__bake/level.bin', (req, res) => {
        const want = new URL(req.url ?? '', 'http://x').searchParams.get('h') ?? '';
        const file = join(cache, `${want}.bin`);
        if (/^[0-9a-f]{16}$/.test(want) && existsSync(file)) {
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-store');
          res.end(readFileSync(file));
          return;
        }
        bake().catch(() => {});
        res.statusCode = 404;
        res.end('not baked yet');
      });
    },
    async generateBundle() {
      // gzipped (bake.ts loadBake unpacks it by its magic number)
      this.emitFile({ type: 'asset', fileName: 'level-bake.bin', source: gzipSync(readFileSync(await bake()), { level: 9 }) });
    },
  };
}

/** Offline + cache (user 2026-12-20: it goes online soon and must load locally/offline, cached as much as possible):
 * the build gets a service worker (sw.js) that precaches every file of the build (JS, the Rapier .wasm, the baked
 * level, the pages) under a cache named after the build, answers from that cache first (the level's `?h=` query
 * ignored) and drops older builds' caches when a new one takes over. main.ts registers it in production only. */
function offlineCache(): Plugin {
  return {
    name: 'offline-cache',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      // (+ public/: the icons and the manifest, so the installed app (PWA) opens offline with its icon; og.png is
      // only for link previews)
      const pub = existsSync(join(dir, 'public')) ? readdirSync(join(dir, 'public')).filter((f) => !f.startsWith('.') && f !== 'og.png') : [];
      const files = [...new Set([...Object.keys(bundle), ...pub])].filter((f) => f !== 'sw.js' && !f.endsWith('.map')).sort();
      const version = createHash('sha1').update(files.join('|')).digest('hex').slice(0, 12);
      const sw = `// generated by vite.config.ts offlineCache()
const CACHE = 'jalon-${version}';
const FILES = ${JSON.stringify(['./', ...files.map((f) => './' + f)])};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('jalon-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // the page itself: the network first (a new deploy shows on the first load), the saved copy when offline;
  // everything else has its hash in the name: the saved copy first
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.open(CACHE).then((c) =>
        fetch(req)
          .then((res) => {
            if (res.ok) c.put(req, res.clone());
            return res;
          })
          .catch(() => c.match(req, { ignoreSearch: true }).then((hit) => hit || c.match('./'))),
      ),
    );
    return;
  }
  e.respondWith(
    caches.open(CACHE).then((c) =>
      c.match(req, { ignoreSearch: true }).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) c.put(req, res.clone());
          return res;
        }),
      ),
    ),
  );
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
  };
}

/** The loading screen (src/loader.html: HTML + CSS + SVG, no script but its own few lines) inlined at the top of
 *  index.html and dev.html, so it paints before any module or the 3D engine loads (user 2026-12-20). */
function loaderScreen(): Plugin {
  const file = resolve(dir, 'src/loader.html');
  return {
    name: 'loader-screen',
    transformIndexHtml: { order: 'pre', handler: (html, ctx) => (/(index|dev)\.html$/.test(ctx.filename) ? html.replace('<body>', '<body>\n' + readFileSync(file, 'utf8')) : html) },
  };
}

export default defineConfig({
  base: './',
  plugins: [loaderScreen(), rapierWasmFile(), levelBake(), offlineCache()],
  optimizeDeps: { exclude: ['@dimforge/rapier3d', '@dimforge/rapier3d-compat'] },
  build: {
    target: 'es2022',
    rollupOptions: {
      // PAGES=1 (npm run build:pages, the GitHub Pages workflow): the game only, no dev/lab/looks/models pages
      input: process.env.PAGES
        ? { main: resolve(dir, 'index.html') }
        : {
            main: resolve(dir, 'index.html'),
            dev: resolve(dir, 'dev.html'),
            lab: resolve(dir, 'lab.html'),
            looks: resolve(dir, 'looks.html'),
            models: resolve(dir, 'models.html'),
            music: resolve(dir, 'music.html'),
          },
    },
  },
});
