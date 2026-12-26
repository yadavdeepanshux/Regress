const seed = {
  best: { version: '2.4.1', accuracy: 94.2, promotedAt: Date.now() - 2 * 60 * 60 * 1000 },
  counts: { runs: 8, regressions: 3 },
  guardrails: true,
  runs: [
    { id: 'exp-4187', name: 'Support intent pass', version: '2.4.1', delta: 0.8, status: 'Promoted' },
    { id: 'exp-4186', name: 'Long-form response tune', version: '2.4.0', delta: -2.3, status: 'Rolled back' },
    { id: 'exp-4179', name: 'Intent balance v3', version: '2.3.9', delta: 0.4, status: 'Promoted' },
    { id: 'exp-4172', name: 'Tone alignment pass', version: '2.3.8', delta: 0.2, status: 'Promoted' }
  ]
};
let state;
try { state = { ...seed, ...JSON.parse(localStorage.getItem('regress-dashboard-state') || '{}') }; } catch { state = structuredClone(seed); }
state.best = { ...seed.best, ...(state.best || {}) };
state.counts = { ...seed.counts, ...(state.counts || {}) };
state.runs = Array.isArray(state.runs) ? state.runs : structuredClone(seed.runs);
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
let toastTimer;
function toast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3400); }
function save() { localStorage.setItem('regress-dashboard-state', JSON.stringify(state)); }
function nextVersion(v) { const parts = v.split('.').map(Number); parts[2]++; return parts.join('.'); }
function render() {
  const version = state.best.version;
  const accuracy = Number(state.best.accuracy).toFixed(1);
  document.querySelectorAll('.best-version').forEach(el => el.textContent = version);
  $('#heading-version').textContent = version;
  $('#accuracy-value').textContent = `${accuracy}%`;
  $('#chart-current').textContent = `${accuracy}%`;
  $('#mean-value').textContent = (Number(accuracy) / 100).toFixed(3);
  $('#modal-accuracy').textContent = accuracy;
  $('#regression-count').textContent = String(state.counts.regressions).padStart(2, '0');
  $('#nav-count').textContent = String(state.counts.runs).padStart(2, '0');
  $('#guard-toggle').classList.toggle('on', !!state.guardrails);
  $('#guard-toggle').setAttribute('aria-checked', String(!!state.guardrails));
  $('#runs-body').innerHTML = state.runs.slice(0, 4).map(r => `<tr><td><span class="run-name ${r.status === 'Promoted' ? '' : 'fail'}">${esc(r.id)}</span></td><td class="checkpoint-cell">v${esc(r.version)}</td><td><span class="change ${r.delta >= 0 ? 'up' : 'down'}">${r.delta >= 0 ? '+' : '−'}${Math.abs(r.delta).toFixed(1)} pp</span></td><td><span class="status ${r.status === 'Promoted' ? 'promoted' : 'rollback'}">${r.status === 'Promoted' ? '✓ ' : '⤺ '}${esc(r.status)}</span></td><td><button class="row-more" aria-label="Show run details" data-id="${esc(r.id)}">···</button></td></tr>`).join('');
  $('#run-summary').textContent = `Showing ${Math.min(4, state.runs.length)} of ${state.runs.length} experiments`;
  document.querySelectorAll('.row-more').forEach(button => button.addEventListener('click', () => { const r = state.runs.find(x => x.id === button.dataset.id); toast(`${r.id}: ${r.name} — ${r.status.toLowerCase()} at ${r.delta >= 0 ? '+' : '−'}${Math.abs(r.delta).toFixed(1)} pp.`); }));
  save();
}
function openInfo(title, copy, kicker = 'REGRESS LAB') { $('#info-kicker').textContent = kicker; $('#info-title').textContent = title; $('#info-copy').textContent = copy; $('#info-dialog').showModal(); }
const runDialog = $('#run-dialog');
$('#new-run').addEventListener('click', () => runDialog.showModal());
$('.modal-close').addEventListener('click', e => e.target.closest('dialog').close());
$('.modal-cancel').addEventListener('click', () => runDialog.close());
$('#run-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const name = String(form.get('name') || 'Training experiment').trim() || 'Training experiment';
  const approach = String(form.get('approach'));
  const candidates = { support: { delta: 1.8, sliceDrop: .3 }, balanced: { delta: .8, sliceDrop: -.2 }, tune: { delta: -.7, sliceDrop: -1.1 }, augment: { delta: .4, sliceDrop: -2.6 } };
  const candidate = candidates[approach] || candidates.support;
  const pass = !state.guardrails || (candidate.delta >= .5 && candidate.sliceDrop > -2);
  state.counts.runs++;
  const id = `exp-${4187 + state.counts.runs - 8}`;
  const newVersion = pass ? nextVersion(state.best.version) : state.best.version;
  state.runs.unshift({ id, name, version: newVersion, delta: candidate.delta, status: pass ? 'Promoted' : 'Rolled back' });
  if (pass) state.best = { version: newVersion, accuracy: +(Number(state.best.accuracy) + candidate.delta).toFixed(1), promotedAt: Date.now() };
  else state.counts.regressions++;
  render(); runDialog.close(); event.currentTarget.reset();
  toast(pass ? `${id} passed evaluation and promoted as v${newVersion}.` : `${id} failed a guardrail. Restored v${state.best.version}; failure saved for review.`);
});
$('#map-info').addEventListener('click', () => openInfo('Read the model map', 'Each cluster represents examples in an evaluation slice. Green regions show stable performance. A coral cluster marks a group where the candidate fell behind the protected checkpoint. Regress keeps the failed run for diagnosis and restores the best checkpoint automatically.', 'EVALUATION LANDSCAPE'));
$('#rules').addEventListener('click', () => openInfo('Promotion guardrails', 'A candidate must improve overall accuracy by at least 0.5 percentage points and must not drop more than 2.0 points on any evaluation slice. Failed candidates remain in the experiment log while the best checkpoint stays active.', 'CHECKPOINT PROTECTION'));
$('#guard-toggle').addEventListener('click', () => { state.guardrails = !state.guardrails; render(); toast(`Promotion guardrails ${state.guardrails ? 'enabled' : 'disabled'}.`); });
$('#guard-toggle').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); $('#guard-toggle').click(); } });
$('#period').addEventListener('click', () => toast('Evaluation history is showing the last 30 days.'));
$('#metric-select').addEventListener('click', () => toast('Metric distribution: model accuracy across evaluation examples.'));
$('#chart-metric').addEventListener('click', () => toast('Performance history is showing accuracy against the v2.3.8 baseline.'));
$('#view-all').addEventListener('click', () => { if (state.runs.length <= 4) toast('All recorded experiments are already visible.'); else { $('#runs-body').innerHTML = state.runs.map(r => `<tr><td><span class="run-name ${r.status === 'Promoted' ? '' : 'fail'}">${esc(r.id)}</span></td><td class="checkpoint-cell">v${esc(r.version)}</td><td><span class="change ${r.delta >= 0 ? 'up' : 'down'}">${r.delta >= 0 ? '+' : '−'}${Math.abs(r.delta).toFixed(1)} pp</span></td><td><span class="status ${r.status === 'Promoted' ? 'promoted' : 'rollback'}">${r.status === 'Promoted' ? '✓ ' : '⤺ '}${esc(r.status)}</span></td><td></td></tr>`).join(''); $('#run-summary').textContent = `Showing all ${state.runs.length} experiments`; }});
document.querySelectorAll('.nav-item').forEach(item => item.addEventListener('click', e => { e.preventDefault(); document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active')); item.classList.add('active'); const destination = item.getAttribute('href'); if (destination === '#runs') $('#runs').scrollIntoView({ behavior: 'smooth', block: 'center' }); else if (destination === '#checkpoint') $('#checkpoint').scrollIntoView({ behavior: 'smooth', block: 'center' }); else if (destination === '#overview') window.scrollTo({ top: 0, behavior: 'smooth' }); else toast(`${item.textContent.trim()} selected. This prototype keeps navigation on the performance dashboard.`); }));
document.querySelectorAll('footer a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); toast(`${a.textContent.trim()} is not connected in this prototype.`); }));
const bars = [9,12,17,23,30,37,46,56,67,77,88,96,91,82,71,58,47,38,31,25,20,16,13,11,9,8,7,6,5,4,3,3];
$('.hist-bars').innerHTML = bars.map(h => `<i style="height:${h}%"></i>`).join('');
render();
