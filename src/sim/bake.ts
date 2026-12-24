// Baked level: the slow, deterministic parts of level.ts (land, heights, house masses) computed once in node and
// loaded by the browser as one binary file (vite.config.ts makes it: in dev on every change of level.ts, in the build
// as an asset). level.ts carries a hash of its own source (vite writes it in); a bake made from other source is
// ignored and everything is computed live, as in node (the lab and scripts never use it).

export interface BakeData {
  meta: Record<string, unknown> & { hash: string };
  bins: Record<string, Float32Array | Float64Array | Uint8Array>;
}

/** Set by scripts/bake.ts before importing level.ts: level.ts records into it. */
export const BAKE_RECORD: BakeData | undefined = (globalThis as { __LEVEL_BAKE_RECORD__?: BakeData }).__LEVEL_BAKE_RECORD__;

export async function loadBake(hash: string): Promise<BakeData | undefined> {
  const forced = (globalThis as { __LEVEL_BAKE__?: BakeData }).__LEVEL_BAKE__; // (scripts/bake-check.ts)
  if (forced) return forced;
  if (hash === 'unbaked' || typeof fetch === 'undefined') return undefined; // node, or not served by vite
  try {
    const url = import.meta.env.DEV ? `/__bake/level.bin?h=${hash}` : new URL(`level-bake.bin?h=${hash}`, document.baseURI).href;
    const res = await fetch(url);
    if (!res.ok) return undefined;
    // (the build ships it gzipped: many hosts don't compress a .bin, 7 MB → ~3 MB; a host that does send it with
    // Content-Encoding hands over plain bytes already, so look at the gzip magic number, not the name)
    // (read in chunks so the loading screen can follow the download: window.jalonLoader, src/loader.html)
    const loader = (globalThis as { jalonLoader?: { set(v: number): void } }).jalonLoader;
    let buf: ArrayBuffer;
    if (loader && res.body) {
      const total = Number(res.headers.get('content-length')) || 4e6, parts: Uint8Array[] = [], rd = res.body.getReader();
      let got = 0;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        loader.set(0.12 + 0.33 * Math.min(1, got / total));
      }
      const all = new Uint8Array(got);
      let o = 0;
      for (const q of parts) all.set(q, o), (o += q.length);
      buf = all.buffer;
    } else buf = await res.arrayBuffer();
    const b = new Uint8Array(buf, 0, 2);
    if (b[0] === 0x1f && b[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const d = decodeBake(buf);
    return d.meta.hash === hash ? d : undefined;
  } catch {
    return undefined;
  }
}

// layout: u32 header length · header JSON (meta + where each array sits) · padding to 8 · the arrays' bytes (each padded to 8)
export function encodeBake(d: BakeData): Uint8Array {
  const index: Record<string, { type: 'f32' | 'f64' | 'u8'; off: number; len: number }> = {};
  let off = 0;
  for (const [k, a] of Object.entries(d.bins)) {
    index[k] = { type: a instanceof Float64Array ? 'f64' : a instanceof Float32Array ? 'f32' : 'u8', off, len: a.length };
    off += Math.ceil(a.byteLength / 8) * 8;
  }
  const head = new TextEncoder().encode(JSON.stringify({ meta: d.meta, index }));
  const start = Math.ceil((4 + head.length) / 8) * 8;
  const out = new Uint8Array(start + off);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  for (const [k, a] of Object.entries(d.bins)) out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), start + index[k].off);
  return out;
}

export function decodeBake(buf: ArrayBuffer): BakeData {
  const n = new DataView(buf).getUint32(0, true);
  const { meta, index } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const start = Math.ceil((4 + n) / 8) * 8;
  const bins: BakeData['bins'] = {};
  for (const [k, e] of Object.entries(index as Record<string, { type: string; off: number; len: number }>))
    bins[k] = e.type === 'f64' ? new Float64Array(buf, start + e.off, e.len) : e.type === 'f32' ? new Float32Array(buf, start + e.off, e.len) : new Uint8Array(buf, start + e.off, e.len);
  return { meta, bins };
}
