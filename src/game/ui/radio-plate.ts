// The radio plate (user's mockup 2026-12-24), top right where the pause button was: a drawn yellow radio, the song in
// cream, '98.5 FM · AUTOMÁTICA' under it, a yellow EQ moving with the notes that sound, the dial's key. Always shown;
// it bounces when the song or the mode changes; off = only the radio, grey. A click turns the dial.
import type { Radio } from '../radio.ts';
import { PAD } from './icons.ts';

const RADIO_ICON = `<svg class="rad" viewBox="0 0 48 48" aria-hidden="true">
  <path d="M14 13 33 5" stroke="#3a2f2a" stroke-width="2.6" stroke-linecap="round"/><circle cx="33.5" cy="5" r="2.6" fill="#3a2f2a"/>
  <rect x="4" y="13" width="40" height="28" rx="6" fill="#f9c23c" stroke="#3a2f2a" stroke-width="2.6"/>
  <rect x="9" y="18.5" width="17" height="17" rx="3" fill="#d99a1e"/>
  <path d="M11.5 22.5h12M11.5 27h12M11.5 31.5h12" stroke="#3a2f2a" stroke-width="2" stroke-linecap="round"/>
  <circle cx="35.5" cy="27" r="5.5" fill="#fff8e8" stroke="#3a2f2a" stroke-width="2.4"/><circle cx="35.5" cy="27" r="1.8" fill="#3a2f2a"/>
</svg>`;

/** The EQ bars' heights in 20 steps, made once (no strings built per frame). */
const STEPS = 20;
const SCALE = Array.from({ length: STEPS + 1 }, (_, k) => `scaleY(${(0.15 + (0.85 * k) / STEPS).toFixed(3)})`);

/** How often the plate checks it clears the destination plate (s), and the gap it keeps (rem). */
const FIT_EVERY = 0.25;
const FIT_GAP = 1.2;
/** the destination plate's own cap (ui.css #hud .task max-width) */
const TASK_MAX = 70;

export class RadioPlate {
  private el: HTMLButtonElement;
  private title: HTMLElement;
  private sub: HTMLElement;
  private bars: HTMLElement[];
  private eq = new Float32Array(4);
  private shown = new Int8Array(4).fill(-1);
  private seen = -1;
  private radio: Radio;
  private fitT = 0;
  /** the plate's width with its text (measured while shown in full) */
  private fullW = 0;
  private taskMax = -1;

  constructor(hud: HTMLElement, radio: Radio) {
    this.radio = radio;
    const el = document.createElement('button');
    el.className = 'plate radio';
    el.title = 'Radio (N)';
    el.setAttribute('aria-label', 'Radio: cambiar estación');
    el.innerHTML = `${RADIO_ICON}<span class="txt"><b></b><small></small></span><span class="eq"><i></i><i></i><i></i><i></i></span>
      <span class="keys"><kbd>N</kbd>${PAD.DLR}</span>`;
    el.addEventListener('click', () => radio.step(1));
    hud.appendChild(el);
    this.el = el;
    this.title = el.querySelector('b')!;
    this.sub = el.querySelector('small')!;
    this.bars = [...el.querySelectorAll<HTMLElement>('.eq i')];
  }

  update(dt: number): void {
    const r = this.radio;
    this.fitT -= dt;
    if (this.fitT <= 0) (this.fitT = FIT_EVERY), this.fit();
    if (r.version !== this.seen) {
      const first = this.seen < 0;
      this.seen = r.version;
      const s = r.playing;
      this.el.classList.toggle('off', r.silent);
      this.title.textContent = s ? s.title : 'Radio';
      this.sub.textContent = s ? r.dialLine : r.muted ? 'Silenciada' : r.mode === 'off' ? 'Apagada' : 'Automática';
      if (!first) {
        this.el.classList.remove('bump');
        void this.el.offsetWidth; // (restarts the animation)
        this.el.classList.add('bump');
      }
    }
    if (r.silent) return;
    r.eq(this.eq);
    // drums, bass, chords, melody, each bar never quite flat
    for (let i = 0; i < 4; i++) {
      const k = Math.round(this.eq[i] * STEPS);
      if (k !== this.shown[i]) (this.shown[i] = k), (this.bars[i].style.transform = SCALE[k]);
    }
  }

  /** The destination plate is centred and grows with the place's name (user 2026-12-24: "cuidar que nunca choque"):
   *  when the full radio would touch it, only the radio, the EQ and the key stay; and the destination never grows past
   *  the money plate on the left or the radio on the right (its place name ends in '…'). */
  private fit(): void {
    const el = this.el;
    const task = document.querySelector<HTMLElement>('#hud .task');
    if (!task || !task.offsetWidth) return;
    const tight = el.classList.contains('tight');
    if (!tight && !el.classList.contains('off')) this.fullW = el.offsetWidth;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gap = FIT_GAP * rem;
    const need = !!this.fullW && task.getBoundingClientRect().right + gap > el.getBoundingClientRect().right - this.fullW;
    if (need !== tight) el.classList.toggle('tight', need);
    // the room left between the plates, the same on both sides (the destination stays centred)
    const centre = window.innerWidth / 2;
    const money = document.querySelector<HTMLElement>('#hud .money');
    const left = money?.offsetWidth ? money.getBoundingClientRect().right : 0;
    const half = Math.min(centre - left, el.getBoundingClientRect().left - centre) - gap;
    const max = Math.max(0, Math.floor(Math.min(TASK_MAX * rem, 2 * half)));
    if (max !== this.taskMax) (this.taskMax = max), (task.style.maxWidth = `${max}px`);
  }
}
