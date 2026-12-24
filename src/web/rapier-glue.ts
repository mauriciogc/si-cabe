// Browser-only stand-in for @dimforge/rapier3d's `rapier_wasm3d.js` (vite.config.ts swaps it in): the same bindings,
// but the .wasm is loaded as its own file (cacheable, streamed) instead of the compat package's inline base64.
import * as bg from '@dimforge/rapier3d/rapier_wasm3d_bg.js';
import initWasm from '@dimforge/rapier3d/rapier_wasm3d_bg.wasm?init';
export * from '@dimforge/rapier3d/rapier_wasm3d_bg.js';

let ready: Promise<void> | undefined;
export function loadRapierWasm(): Promise<void> {
  return (ready ??= initWasm({ './rapier_wasm3d_bg.js': bg as unknown as WebAssembly.ModuleImports }).then((inst) => {
    bg.__wbg_set_wasm(inst.exports);
  }));
}
