const $ = (selector) => document.querySelector(selector);
const laneColors = ['#9de2c1', '#fa8b83', '#f4cf7a', '#b9a8f3'];
const charts = {
  garden: { title: '晨光花园', bpm: 84, events: [[0,0],[1,2],[2,1],[3,3],[4,0],[4.5,2],[5,3],[6,1],[7,0],[8,2],[9,3],[10,1],[11,2],[12,0],[12.5,1],[13,3],[14,2],[15,1]] },
  city: { title: '雨夜车站', bpm: 104, events: [[0,1],[.5,2],[1,0],[2,3],[3,1],[4,2],[4.5,0],[5,3],[6,1],[7,2],[8,0],[8.5,3],[9,1],[10,2],[11,0],[12,3],[12.5,2],[13,1],[14,0],[15,3],[16,2],[17,1],[18,3],[19,0]] },
  neon: { title: '星火舞会', bpm: 126, events: [[0,0],[.5,2],[1,1],[1.5,3],[2,0],[3,2],[3.5,1],[4,3],[5,0],[5.5,1],[6,2],[7,3],[8,1],[8.5,0],[9,3],[10,2],[10.5,1],[11,0],[12,3],[13,2],[13.5,0],[14,1],[15,3],[16,0],[16.5,2],[17,1],[18,3],[18.5,2],[19,0],[20,1],[21,3],[21.5,0],[22,2],[23,1]] }
};
const SAVE_KEY = 'beat-bloom-score-v2';
const TRAVEL_MS = 1500;
const LATE_WINDOW = 180;
let saved = {};
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch { saved = {}; }
let chartKey = 'garden';
let notes = [];
let playing = false;
let startedAt = 0;
let score = 0;
let combo = 0;
let bestCombo = 0;
let perfect = 0;
let good = 0;
let misses = 0;
let extraMisses = 0;
let animation = 0;

function setText(selector, text) { $(selector).textContent = String(text); }
function gradeFor(accuracy) { return accuracy >= 95 ? 'S' : accuracy >= 85 ? 'A' : accuracy >= 70 ? 'B' : 'C'; }
function accuracy() { return notes.length ? Math.round(((perfect + good) / (notes.length + extraMisses)) * 1000) / 10 : 0; }
function renderStats() {
  setText('#score', score); setText('#combo', combo); setText('#best-combo', bestCombo);
  setText('#accuracy', notes.length ? accuracy() + '%' : '—');
}
function clearNotes() {
  document.querySelectorAll('.note').forEach((node) => node.remove());
}
function prepareChart() {
  cancelAnimationFrame(animation);
  clearNotes();
  chartKey = $('#chart').value;
  const chart = charts[chartKey];
  setText('#song-title', chart.title);
  const beat = 60000 / chart.bpm;
  notes = chart.events.map(([beatIndex, lane], index) => {
    const element = document.createElement('span');
    element.className = 'note';
    element.setAttribute('aria-hidden', 'true');
    element.style.setProperty('--note', laneColors[lane]);
    $$('.lane')[lane].append(element);
    return { lane, at: TRAVEL_MS + beatIndex * beat, element, judged: false, id: index };
  });
  playing = false; score = 0; combo = 0; bestCombo = 0; perfect = 0; good = 0; misses = 0; extraMisses = 0;
  renderStats();
}
function $$(selector) { return [...document.querySelectorAll(selector)]; }
function startChart() {
  prepareChart();
  startedAt = performance.now();
  playing = true;
  $('#start').textContent = '重新开始';
  setText('#notice', '准备好……音符靠近金色判定线时敲击对应轨道。');
  setText('#judgement', 'LISTEN');
  animation = requestAnimationFrame(tick);
}
function finishChart() {
  playing = false; cancelAnimationFrame(animation);
  const result = accuracy();
  const grade = gradeFor(result);
  const previous = saved[chartKey] || { score: 0, grade: '—' };
  if (score > (previous.score || 0)) saved[chartKey] = { score, grade, accuracy: result };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(saved)); } catch { /* Best scores are optional. */ }
  setText('#result-title', grade === 'S' ? '完美盛放！' : grade === 'A' ? '节奏正好！' : '旋律完成');
  setText('#result-copy', charts[chartKey].title + ' 的最后一拍已经落下。' + (score > (previous.score || 0) ? '刷新了这首曲目的个人最佳！' : '再试一次，看看能否刷新个人最佳。'));
  setText('#grade', grade); setText('#result-accuracy', result + '%'); setText('#result-combo', bestCombo);
  $('#result').hidden = false; $('#again').focus();
  setText('#notice', '曲目结束 · ' + grade + ' 级 · ' + score + ' 分');
  renderStats();
}
function miss(note, extra = false) {
  note.judged = true; note.element.remove(); misses += 1; combo = 0;
  if (extra) extraMisses += 1;
  setText('#judgement', 'MISS'); setText('#notice', extra ? '这里没有可接的音符，注意观察下一拍。' : '漏拍了。跟上下一颗音符，继续保持节奏。');
  renderStats();
}
function tapLane(lane) {
  const button = $$('.lane')[lane];
  button.classList.add('pressed'); setTimeout(() => button.classList.remove('pressed'), 100);
  if (!playing) return;
  const elapsed = performance.now() - startedAt;
  const target = notes.filter((note) => !note.judged && note.lane === lane && Math.abs(note.at - elapsed) <= LATE_WINDOW)
    .sort((a, b) => Math.abs(a.at - elapsed) - Math.abs(b.at - elapsed))[0];
  if (!target) { extraMisses += 1; combo = 0; setText('#judgement', 'MISS'); setText('#notice', '空拍。等下一颗音符靠近判定线再敲。'); renderStats(); return; }
  const delta = Math.abs(target.at - elapsed);
  target.judged = true; target.element.remove(); combo += 1; bestCombo = Math.max(bestCombo, combo);
  if (delta <= 70) { perfect += 1; score += 1000 + Math.min(400, Math.max(0, combo - 1) * 12); setText('#judgement', 'PERFECT'); setText('#notice', '节奏精准！继续保持连击。'); }
  else if (delta <= 160) { good += 1; score += 650 + Math.min(200, Math.max(0, combo - 1) * 6); setText('#judgement', 'GOOD'); setText('#notice', '接拍成功。把下一颗音符也稳稳接住。'); }
  else { misses += 1; combo = 0; score += 150; setText('#judgement', 'LATE'); setText('#notice', '稍微错过中心点。下一拍尽量贴近金线。'); }
  renderStats();
}
function tick(now) {
  if (!playing) return;
  const elapsed = now - startedAt;
  const field = $('#playfield');
  const hitY = field.clientHeight * .78;
  const travel = hitY + 35;
  for (const note of notes) {
    if (note.judged) continue;
    const until = note.at - elapsed;
    if (until > TRAVEL_MS) { note.element.style.visibility = 'hidden'; continue; }
    note.element.style.visibility = 'visible';
    note.element.style.top = (hitY - (until / TRAVEL_MS) * travel) + 'px';
    if (until < -LATE_WINDOW) miss(note);
  }
  const done = notes.every((note) => note.judged);
  if (done) { finishChart(); return; }
  animation = requestAnimationFrame(tick);
}
$$('.lane').forEach((button) => button.addEventListener('click', () => tapLane(Number(button.dataset.lane))));
document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || $('#result').hidden === false) return;
  const lane = { d: 0, f: 1, j: 2, k: 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 }[event.key.toLowerCase()];
  if (lane !== undefined) { event.preventDefault(); tapLane(lane); }
});
$('#chart').addEventListener('change', () => { prepareChart(); $('#start').textContent = '开始演奏'; });
$('#start').addEventListener('click', startChart);
$('#again').addEventListener('click', startChart);
$('#close-result').addEventListener('click', () => { $('#result').hidden = true; $('#start').focus(); });
prepareChart();
