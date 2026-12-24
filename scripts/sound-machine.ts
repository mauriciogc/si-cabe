// Sends one of the game's recipes (src/game/sounds.ts) to a live Sound Machine session to hear and tune it there
// (https://neobenjax.github.io/sound-machine-generator/, its Remote AI Copilot: the session id it shows, sm-xxxxxxxx).
//   node scripts/sound-machine.ts <session> <name> [args as JSON, e.g. 0.8 or [6,1,true]] [--save]
//   node scripts/sound-machine.ts <session> --list
// Needs the Sound Machine repo next to this one (or SM_DIR) for its session client.
import * as S from '../src/game/sounds.ts';
import { ENV, LAYER, type Recipe } from '../src/game/sounds.ts';

const [session, name, ...rest] = process.argv.slice(2);
const save = rest.includes('--save');
const argText = rest.find((a) => a !== '--save');
const smDir = process.env.SM_DIR ?? new URL('../../sound-machine-generator/', import.meta.url).pathname;
const { sendSessionCommand, closeAllConnections } = await import(`${smDir}/mcp-server/session-client.mjs`);

const recipes = Object.entries(S).filter(([, v]) => typeof v === 'function' || (typeof v === 'object' && v && 'layers' in v));
if (!session || !name || name === '--list') {
  console.log('recipes:', recipes.map(([k]) => k).join(' '));
  process.exit(session ? 0 : 1);
}
const entry = (S as Record<string, unknown>)[name];
if (!entry) throw new Error(`no recipe ${name}`);
const args = argText ? [JSON.parse(argText)].flat() : [1];
const recipe: Recipe = typeof entry === 'function' ? entry(...args) : (entry as Recipe);

// The Sound Machine fills a missing filter with a lowpass 2400→800 Hz: send every field, an unfiltered layer wide open.
const layers = recipe.layers.map((l, i) => ({
  name: `${recipe.name ?? name} ${i + 1}`,
  ...LAYER,
  frequencyEnd: l.frequency ?? LAYER.frequency,
  ...l,
  envelope: { ...ENV, ...l.envelope },
  filter: l.filter ? { Q: 1, frequencyEnd: l.filter.frequency, ...l.filter } : { type: 'lowpass', frequency: 20000, frequencyEnd: 20000, Q: 0.7 },
}));
const call = (tool: string, a: object) => sendSessionCommand(session, 'call_tool', { name: tool, args: a });
try {
  const out = await call('compose_sound', {
    name: `¡Sí Cabe! · ${recipe.name ?? name}`,
    description: recipe.description ?? `src/game/sounds.ts ${name}${argText ? ' ' + argText : ''}`,
    masterVolumeDb: recipe.masterVolumeDb ?? -6,
    reverbMix: recipe.reverbMix ?? 0,
    reverbDecaySec: recipe.reverbDecaySec ?? 0.65,
    layers,
  });
  console.log(JSON.stringify(out).slice(0, 200));
  if (save) console.log(JSON.stringify(await call('save_current_sound', {})).slice(0, 200));
  await call('play_current_sound', {});
} finally {
  closeAllConnections();
}
