// Browser-only stand-in for '@dimforge/rapier3d-compat' (vite.config.ts aliases it): same API, `init()` fetches the
// wasm file. Node scripts keep using the compat package.
import * as R from '@dimforge/rapier3d/exports.js';
import { loadRapierWasm } from './rapier-glue.ts';

// (fps-drops session 2026-12-22, scripts/spike-hunt.ts: Rapier 0.21 re-syncs its JS wrappers with what the engine
// made or removed on its own, i.e. pieces torn off soft bodies, by walking all ~4,900 colliders and ~3,000 bodies:
// after every step (~40 MB/s of garbage while driving, the GC pauses that dropped frames) and on every rigid-body
// removal (a traffic car leaving: up to 124 ms once). The game has no soft bodies, and removing a rigid body already
// unmaps its own colliders before that walk.)
R.World.prototype.mapNewSoftBodies = function () {};
R.ColliderSet.prototype.unmapRemovedColliders = function () {};

const RAPIER = { ...R, init: loadRapierWasm };
export default RAPIER;
