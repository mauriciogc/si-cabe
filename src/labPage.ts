import RAPIER from '@dimforge/rapier3d-compat';
import { runLab } from './sim/lab.ts';
import { loadTuning } from './sim/tuning.ts';

const out = document.getElementById('out')!;
const status = document.getElementById('status')!;

async function run() {
  status.textContent = 'corriendo…';
  out.innerHTML = '';
  await RAPIER.init();
  await new Promise((r) => setTimeout(r, 30));
  const t0 = performance.now();
  const results = runLab(loadTuning());
  out.innerHTML =
    '<tr><th></th><th>Prueba</th><th>Resultado</th><th>Meta</th></tr>' +
    results
      .map(
        (r) =>
          `<tr><td class="${r.pass ? 'ok' : 'fail'}">${r.pass ? 'OK' : 'FALLA'}</td><td>${r.name}</td><td>${r.value}${
            r.note ? `<div class="note">${r.note}</div>` : ''
          }</td><td>${r.target}</td></tr>`,
      )
      .join('');
  status.textContent = `${results.filter((r) => r.pass).length}/${results.length} OK · ${((performance.now() - t0) / 1000).toFixed(1)} s`;
}
document.getElementById('run')!.onclick = run;
run();
