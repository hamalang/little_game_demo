const SAVE_KEY = 'tiny-foundry-shift-v2';
const GOALS = [
  { title: 'Stock the ore table', copy: 'Mine 8 raw ore. Click the mine button or press Space.', target: 8, unit: 'ore', reward: 6, value: (s) => s.total.ore },
  { title: 'Wake the brick furnace', copy: 'Smelt 6 ingots. Each batch needs 3 ore and makes 2 ingots.', target: 6, unit: 'ingots smelted', reward: 10, value: (s) => s.total.ingots },
  { title: 'Build the first machine parts', copy: 'Assemble 4 parts. Each pair costs 4 ingots at Bench 3.', target: 4, unit: 'parts assembled', reward: 14, value: (s) => s.total.gears },
  { title: 'Give the line a crew', copy: 'Hire any two workers. Pick the stations you want to automate first.', target: 2, unit: 'workers hired', reward: 20, value: (s) => totalWorkers(s) },
  { title: 'Ship the harbor order', copy: 'Make 5 machine parts and pack them for the harbor.', target: 5, unit: 'parts shipped', reward: 30, value: (s) => s.total.deliveries },
];
const STATIONS = { mine: 'pick crew', smelt: 'furnace hands', assemble: 'bench hands' };
const $ = (selector) => document.querySelector(selector);

function freshState() {
  return {
    ore: 0, ingots: 0, gears: 0, credits: 0,
    workers: { mine: 0, smelt: 0, assemble: 0 },
    total: { ore: 0, ingots: 0, gears: 0, deliveries: 0 },
    auto: { mine: 0, smelt: 0, assemble: 0 },
    goal: 0, best: 0, lastSeen: Date.now(),
  };
}
function totalWorkers(target) { return Object.values(target.workers).reduce((sum, value) => sum + value, 0); }
function simulate(target, seconds) {
  const time = Math.max(0, Math.min(8 * 60 * 60, seconds));
  const mined = time * target.workers.mine * 0.9;
  target.ore += mined;
  target.total.ore += mined;
  target.auto.smelt += time * target.workers.smelt * 0.18;
  while (target.auto.smelt >= 1 && target.ore >= 3) {
    target.auto.smelt -= 1;
    target.ore -= 3;
    target.ingots += 2;
    target.total.ingots += 2;
  }
  if (target.ore < 3) target.auto.smelt = Math.min(0.99, target.auto.smelt);
  target.auto.assemble += time * target.workers.assemble * 0.12;
  while (target.auto.assemble >= 1 && target.ingots >= 4) {
    target.auto.assemble -= 1;
    target.ingots -= 4;
    target.gears += 2;
    target.total.gears += 2;
  }
  if (target.ingots < 4) target.auto.assemble = Math.min(0.99, target.auto.assemble);
}
function loadState() {
  const base = freshState();
  try {
    const stored = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!stored || typeof stored !== 'object') return base;
    const target = {
      ...base, ...stored,
      workers: { ...base.workers, ...stored.workers },
      total: { ...base.total, ...stored.total },
      auto: { ...base.auto, ...stored.auto },
      goal: Math.max(0, Math.min(GOALS.length, Number(stored.goal) || 0)),
    };
    const away = Math.min(8 * 60 * 60, Math.max(0, (Date.now() - Number(target.lastSeen || Date.now())) / 1000));
    if (away > 3 && totalWorkers(target) > 0) {
      const before = { ...target };
      simulate(target, away);
      target.offline = { seconds: Math.floor(away), ore: Math.max(0, target.ore - before.ore), ingots: Math.max(0, target.ingots - before.ingots), gears: Math.max(0, target.gears - before.gears) };
    }
    target.lastSeen = Date.now();
    return target;
  } catch { return base; }
}
let state = loadState();
let lastTick = Date.now();
let resultShown = false;

function amount(value) {
  const rounded = Math.round(value * 10) / 10;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 1 });
}
function save() {
  state.lastSeen = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { note('This browser could not save the factory. Check its local storage settings.'); }
}
function note(text, warning = false) {
  $('#notice').textContent = text;
  $('#notice').classList.toggle('warn', warning);
}
function goalValue(target, goalIndex = target.goal) {
  return goalIndex >= GOALS.length ? GOALS[GOALS.length - 1].value(target) : GOALS[goalIndex].value(target);
}
function checkGoal(announce = true) {
  while (state.goal < GOALS.length && goalValue(state) >= GOALS[state.goal].target) {
    const done = state.goal;
    state.credits += GOALS[done].reward;
    state.best = Math.max(state.best, done + 1);
    state.goal += 1;
    if (announce) note('Objective complete: ' + GOALS[done].title + '. +' + GOALS[done].reward + ' workshop credits.');
    if (state.goal === GOALS.length && !resultShown) {
      resultShown = true;
      if (announce) showResult();
    }
  }
}
function renderLadder() {
  const list = $('#ladder');
  list.replaceChildren();
  GOALS.forEach((goal, index) => {
    const item = document.createElement('li');
    item.className = index < state.goal ? 'done' : index === state.goal ? 'current' : 'waiting';
    const number = document.createElement('span');
    number.className = 'ladder-number';
    number.textContent = index < state.goal ? '✓' : String(index + 1).padStart(2, '0');
    const copy = document.createElement('span');
    copy.className = 'ladder-copy';
    const title = document.createElement('b');
    title.textContent = goal.title;
    const detail = document.createElement('small');
    detail.textContent = index < state.goal ? 'Shift objective cleared' : index === state.goal ? amount(Math.min(goal.target, goal.value(state))) + ' / ' + goal.target + ' ' + goal.unit : 'Waiting on the previous objective';
    copy.append(title, detail);
    item.append(number, copy);
    list.append(item);
  });
}
function render() {
  checkGoal(false);
  $('#ore').textContent = amount(state.ore);
  $('#ingots').textContent = amount(state.ingots);
  $('#gears').textContent = amount(state.gears);
  $('#credits').textContent = amount(state.credits);
  $('#shift-number').textContent = String(state.goal >= GOALS.length ? 2 : 1).padStart(2, '0');
  $('#mine-workers').textContent = state.workers.mine;
  $('#smelt-workers').textContent = state.workers.smelt;
  $('#assemble-workers').textContent = state.workers.assemble;
  $('#line-status').textContent = totalWorkers(state) ? 'RUNNING' : 'READY';
  $('#line-status').parentElement.classList.toggle('running', totalWorkers(state) > 0);
  const furnaceOpen = state.goal >= 1;
  const benchOpen = state.goal >= 2;
  const crewOpen = state.goal >= 3;
  $('#furnace-station').classList.toggle('locked', !furnaceOpen);
  $('#assembly-station').classList.toggle('locked', !benchOpen);
  $('#furnace-lock').hidden = furnaceOpen;
  $('#assembly-lock').hidden = benchOpen;
  $('#smelt').disabled = !furnaceOpen || state.ore < 3;
  $('#assemble').disabled = !benchOpen || state.ingots < 4;
  document.querySelectorAll('[data-hire]').forEach((button) => {
    const station = button.dataset.hire;
    button.disabled = !crewOpen || state.credits < 10;
    button.textContent = state.credits < 10 ? 'Hire · 10 cr' : 'Hire ' + STATIONS[station] + ' · 10 cr';
  });
  $('#mine').disabled = false;
  const objective = state.goal < GOALS.length ? GOALS[state.goal] : null;
  if (objective) {
    const value = Math.min(objective.target, goalValue(state));
    const percent = Math.round(value / objective.target * 100);
    $('#objective-number').innerHTML = String(state.goal + 1).padStart(2, '0') + ' <i>/ 05</i>';
    $('#objective-title').textContent = objective.title;
    $('#objective-copy').textContent = objective.copy;
    $('#objective-progress').textContent = amount(value) + ' / ' + objective.target + ' ' + objective.unit;
    $('#objective-percent').textContent = percent + '%';
    $('#objective-bar').style.width = percent + '%';
    $('#objective-reward').textContent = '+' + objective.reward + ' credits';
  } else {
    $('#objective-number').innerHTML = '✓ <i>/ 05</i>';
    $('#objective-title').textContent = 'Keep the little works running';
    $('#objective-copy').textContent = 'The first harbor shipment is away. Keep refining the line and earning workshop credits.';
    $('#objective-progress').textContent = 'First shift complete';
    $('#objective-percent').textContent = '100%';
    $('#objective-bar').style.width = '100%';
    $('#objective-reward').textContent = 'SHIFT CLEARED';
  }
  $('#deliver').disabled = state.goal < 4 || state.gears < 5;
  $('#delivery-status').textContent = state.goal < 4 ? 'Shipping opens after the first crew is hired.' : state.gears >= 5 ? 'Five parts are ready for the harbor crate.' : amount(state.gears) + ' / 5 parts ready for the harbor crate.';
  $('#ladder').classList.toggle('completed', state.goal >= GOALS.length);
  renderLadder();
}
function mine() {
  state.ore += 1;
  state.total.ore += 1;
  note('A clean chunk of ore is on the sorting table.');
  checkGoal();
  save(); render();
}
function smelt() {
  if (state.goal < 1) return note('Finish the ore table objective to open the furnace.', true);
  if (state.ore < 3) return note('The brick furnace needs 3 raw ore for one batch.', true);
  state.ore -= 3; state.ingots += 2; state.total.ingots += 2;
  note('Three ore fused into two clean ingots.');
  checkGoal(); save(); render();
}
function assemble() {
  if (state.goal < 2) return note('Finish the furnace objective to open Bench 3.', true);
  if (state.ingots < 4) return note('Bench 3 needs 4 ingots to make two machine parts.', true);
  state.ingots -= 4; state.gears += 2; state.total.gears += 2;
  note('Bench 3 fitted two new machine parts.');
  checkGoal(); save(); render();
}
function hire(station) {
  if (state.goal < 3) return note('Finish the first machine parts before hiring a crew.', true);
  if (state.credits < 10) return note('A worker costs 10 workshop credits.', true);
  state.credits -= 10; state.workers[station] += 1;
  note('A new ' + STATIONS[station] + ' joined the ' + station + ' station. Production will continue while you are away.');
  checkGoal(); save(); render();
}
function deliver() {
  if (state.goal < 4) return note('Hire two workers to open the harbor shipment.', true);
  if (state.gears < 5) return note('The harbor crate needs five machine parts.', true);
  state.gears -= 5; state.total.deliveries += 5; state.credits += 20;
  note('Five parts shipped safely. The harbor paid 20 credits.');
  checkGoal(); save(); render();
}
function showResult() {
  $('#result-copy').textContent = 'You linked the mine, furnace, and bench, then sent five parts to the harbor. Your crew keeps the production line moving.';
  $('#result').hidden = false;
  $('#result-close').focus();
}
$('#mine').addEventListener('click', mine);
$('#smelt').addEventListener('click', smelt);
$('#assemble').addEventListener('click', assemble);
$('#deliver').addEventListener('click', deliver);
document.querySelectorAll('[data-hire]').forEach((button) => button.addEventListener('click', () => hire(button.dataset.hire)));
$('#result-close').addEventListener('click', () => { $('#result').hidden = true; });
$('#result').addEventListener('click', (event) => { if (event.target === $('#result')) $('#result').hidden = true; });
$('#reset').addEventListener('click', () => {
  if (!window.confirm('Reset this factory shift and clear its saved inventory?')) return;
  const best = state.best;
  state = freshState(); state.best = best; resultShown = false;
  $('#result').hidden = true; note('Fresh shift started. Mine 8 ore to stock the sorting table.');
  save(); render();
});
document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.target instanceof HTMLButtonElement) return;
  const key = event.key.toLowerCase();
  if (event.code === 'Space' || key === 'm') { event.preventDefault(); mine(); }
  else if (key === 's') smelt();
  else if (key === 'a') assemble();
  else if (key === 'd') deliver();
});
if (state.offline && (state.offline.ore || state.offline.ingots || state.offline.gears)) {
  const offline = state.offline;
  setTimeout(() => note('While you were away (' + Math.floor(offline.seconds / 60) + ' min), the crew made ' + amount(offline.ore) + ' ore, ' + amount(offline.ingots) + ' ingots, and ' + amount(offline.gears) + ' parts.'), 180);
  delete state.offline;
}
setInterval(() => {
  const now = Date.now();
  const seconds = Math.min(60, Math.max(0, (now - lastTick) / 1000));
  lastTick = now;
  simulate(state, seconds);
  checkGoal();
  save(); render();
}, 1000);
save();
render();
