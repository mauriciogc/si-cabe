// La rocola (music.html, dev only): plays the radio's songs with the game's synth, mutes/solos tracks, forces the
// layers (speed, customer aboard), queues sections, and reloads a song in place when its file is saved.
import { Chip } from './game/music/chip.ts';
import { SONGS } from './game/music/songs/index.ts';
import type { Song } from './game/music/song.ts';
import shrikhand from './game/ui/fonts/shrikhand.woff2?url';
import barlow from './game/ui/fonts/barlow600.woff2?url';

const css = `
@font-face { font-family: 'Shrikhand'; src: url(${shrikhand}) format('woff2'); }
@font-face { font-family: 'Barlow Condensed'; font-weight: 600; src: url(${barlow}) format('woff2'); }
html, body { margin: 0; background: #14b1a8; color: #fff8e8; font: 600 17px 'Barlow Condensed', sans-serif; }
#rocola { max-width: 720px; margin: 32px auto; background: #0e4f56; padding: 24px 28px; box-shadow: 8px 8px 0 #f56b60; }
h1 { font: 34px 'Shrikhand', serif; margin: 0; color: #f9c23c; }
.sub { color: #a6dcd5; margin: 2px 0 18px; letter-spacing: .04em; text-transform: uppercase; }
.row { display: flex; gap: 14px; align-items: center; margin: 10px 0; flex-wrap: wrap; }
label { min-width: 120px; color: #a6dcd5; }
button { font: inherit; background: #fff8e8; color: #3a2f2a; border: 0; padding: 6px 14px; cursor: pointer; }
button.on { background: #f9c23c; }
button.big { font-size: 20px; padding: 8px 22px; background: #f56b60; color: #fff8e8; }
button.mute.on { background: #f56b60; color: #fff8e8; }
select { font: inherit; padding: 4px 8px; }
input[type=range] { width: 220px; accent-color: #f9c23c; }
.val { min-width: 52px; }
.secs button { min-width: 96px; }
.secs button.now { outline: 3px solid #f9c23c; }
.secs button.next { background: #a6dcd5; }
.bar { height: 10px; background: #2b6f73; flex: 1; }
.bar i { display: block; height: 100%; background: #f9c23c; width: 0; }
table { border-collapse: collapse; width: 100%; }
td { padding: 4px 8px 4px 0; border-top: 1px solid #2b6f73; }
td.layer { color: #a6dcd5; }
.err { background: #f56b60; color: #fff8e8; padding: 8px 12px; margin-top: 14px; white-space: pre-line; }
.keys { color: #a6dcd5; margin-top: 16px; font-size: 15px; }
`;
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

const LAYER: Record<string, string> = { base: 'siempre', drive: 'con velocidad', ride: 'con cliente' };
let songs = SONGS;
let song: Song = songs[0];
let chip: Chip | null = null;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.8;
const root = document.getElementById('rocola')!;

function ensure(): Chip {
  if (!chip) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -2;
    comp.ratio.value = 20;
    master.connect(comp).connect(ctx.destination);
    chip = new Chip(ctx, master);
    chip.load(song);
  }
  void ctx!.resume();
  return chip;
}

function toggle(): void {
  const c = ensure();
  if (c.playing) c.stop();
  else c.play();
  render();
}

function setIntensity(v: number): void {
  const c = ensure();
  c.intensity = v;
  c.mix();
  render();
}

function setRider(v: boolean): void {
  const c = ensure();
  c.rider = v;
  c.mix();
  render();
}

function render(): void {
  const c = chip;
  const playing = c?.playing ?? false;
  const intensity = c?.intensity ?? 1;
  const rider = c?.rider ?? false;
  const tempo = c?.tempo ?? 1;
  const errors = c ? c.errors : [];
  root.innerHTML = `
    <h1>Rocola</h1>
    <div class="sub">${song.title} · estación ${song.station} · ${song.bpm} bpm</div>
    <div class="row">
      <button class="big" data-act="play">${playing ? 'Parar' : 'Tocar'}</button>
      <select data-act="song">${songs.map((s, i) => `<option value="${i}" ${s === song ? 'selected' : ''}>${s.title}</option>`).join('')}</select>
      <div class="bar"><i id="prog"></i></div><span id="pos" class="val"></span>
    </div>
    <div class="row"><label>Velocidad</label>
      <input type="range" min="0" max="1" step="0.05" value="${intensity}" data-act="int">
      <span class="val">${Math.round(intensity * 100)} %</span>
      <button data-act="i0" class="${intensity === 0 ? 'on' : ''}">Parado</button>
      <button data-act="i5" class="${intensity === 0.5 ? 'on' : ''}">Media</button>
      <button data-act="i1" class="${intensity === 1 ? 'on' : ''}">A toda</button>
    </div>
    <div class="row"><label>Cliente a bordo</label>
      <button data-act="rider" class="${rider ? 'on' : ''}">${rider ? 'Sí' : 'No'}</button>
    </div>
    <div class="row"><label>Tempo</label>
      <input type="range" min="0.8" max="1.2" step="0.01" value="${tempo}" data-act="tempo">
      <span class="val">× ${tempo.toFixed(2)}</span>
    </div>
    <div class="row"><label>Volumen</label>
      <input type="range" min="0" max="1" step="0.05" value="${volume}" data-act="vol">
    </div>
    <div class="row secs"><label>Siguiente sección</label>
      ${Object.keys(song.sections).map((n) => `<button data-sec="${n}">${n}</button>`).join('')}
    </div>
    <table>${Object.entries(song.tracks)
      .map(([n, t]) => `<tr><td>${n}</td><td class="layer">${t.inst.wave} · ${LAYER[t.layer]}</td>
        <td><button class="mute ${c?.muted.has(n) ? 'on' : ''}" data-mute="${n}">Silenciar</button>
        <button class="${c?.solo.has(n) ? 'on' : ''}" data-solo="${n}">Sola</button></td></tr>`)
      .join('')}</table>
    ${errors.length ? `<div class="err">${errors.join('\n')}</div>` : ''}
    <div class="keys">Espacio tocar / parar · 1 parado · 2 media · 3 a toda · C cliente · al guardar la canción se recarga sin perder el lugar</div>`;
}

root.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'play') return toggle();
  if (act === 'i0') return setIntensity(0);
  if (act === 'i5') return setIntensity(0.5);
  if (act === 'i1') return setIntensity(1);
  if (act === 'rider') return setRider(!(chip?.rider ?? false));
  const c = ensure();
  if (b.dataset.sec) {
    c.queued = b.dataset.sec;
    if (!c.playing) c.play();
  } else if (b.dataset.mute) {
    const n = b.dataset.mute;
    if (c.muted.has(n)) c.muted.delete(n);
    else c.muted.add(n);
    c.mix();
  } else if (b.dataset.solo) {
    const n = b.dataset.solo;
    if (c.solo.has(n)) c.solo.delete(n);
    else c.solo.add(n);
    c.mix();
  }
  render();
});

root.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  const v = Number(el.value);
  if (el.dataset.act === 'int') {
    const c = ensure();
    c.intensity = v;
    c.mix();
    el.nextElementSibling!.textContent = `${Math.round(v * 100)} %`;
  } else if (el.dataset.act === 'tempo') {
    ensure().tempo = v;
    el.nextElementSibling!.textContent = `× ${v.toFixed(2)}`;
  } else if (el.dataset.act === 'vol') {
    volume = v;
    if (master) master.gain.value = v;
  }
});

root.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  if (el.dataset.act !== 'song') return;
  song = songs[Number(el.value)];
  const c = ensure();
  const was = c.playing;
  c.load(song);
  if (was) c.play();
  render();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    toggle();
  } else if (e.key === '1') setIntensity(0);
  else if (e.key === '2') setIntensity(0.5);
  else if (e.key === '3') setIntensity(1);
  else if (e.key.toLowerCase() === 'c') setRider(!(chip?.rider ?? false));
});

// the section now playing / queued, and where in it
function frame(): void {
  const p = chip?.playing ? chip.position() : null;
  const prog = document.getElementById('prog');
  const pos = document.getElementById('pos');
  if (prog && pos) {
    prog.style.width = p ? `${(100 * p.step) / (p.bars * 16)}%` : '0';
    pos.textContent = p ? `${p.part} ${Math.floor(p.step / 16) + 1}/${p.bars}` : '';
  }
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-sec]')) {
    b.classList.toggle('now', b.dataset.sec === p?.part);
    b.classList.toggle('next', b.dataset.sec === chip?.queued);
  }
  requestAnimationFrame(frame);
}

render();
frame();

if (import.meta.hot) {
  import.meta.hot.accept('./game/music/songs/index.ts', (m) => {
    if (!m) return;
    songs = m.SONGS as Song[];
    song = songs.find((s) => s.id === song.id) ?? songs[0];
    chip?.load(song);
    render();
  });
}
