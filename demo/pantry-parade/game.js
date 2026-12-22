const colors = {
  red: ['红', '红色', '#dd705d', '●'], blue: ['蓝', '蓝色', '#6288b4', '◆'],
  gold: ['金', '金色', '#d4a044', '★'], mint: ['绿', '绿色', '#64a88a', '▲'],
  purple: ['紫', '紫色', '#9a78ad', '■'], orange: ['橙', '橙色', '#df8a50', '✿'],
  cyan: ['青', '青色', '#55a3a0', '⬟'], gray: ['清道', '清道', '#7f8e82', '·']
};
const levels = [
  { name: '早班直达', brief: '先认队首颜色。红车送走两位乘客，再依次调度蓝车与金车。', limit: 5, groups: [['red', 2], ['blue', 2], ['gold', 3]], vehicles: [
    ['red-1','bus','red',2,0,0,2,'E'], ['blue-1','bus','blue',2,3,2,2,'E'], ['gold-1','bus','gold',3,4,4,2,'S']
  ] },
  { name: '交错站台', brief: '蓝车停在红车前面，先把挡路的蓝车送走，红车的出口才会打开。', limit: 6, groups: [['blue', 2], ['red', 2], ['mint', 3]], vehicles: [
    ['red-2','bus','red',2,0,1,2,'E'], ['blue-2','bus','blue',2,3,1,2,'E'], ['mint-2','bus','mint',3,1,3,2,'S']
  ] },
  { name: '绿灯先行', brief: '黄车被同列的绿车堵住。先让队首的绿车出场，才能打开下一条路线。', limit: 7, groups: [['mint', 2], ['gold', 3], ['purple', 2]], vehicles: [
    ['gold-3','bus','gold',3,2,0,2,'S'], ['mint-3','bus','mint',2,2,3,2,'S'], ['purple-3','bus','purple',2,0,4,2,'E'], ['sweeper-3','car','gray',0,4,0,2,'E']
  ] },
  { name: '高峰换乘', brief: '先送走清道车，青色路线才能通过。其他巴士先别急着占用三个上客位。', limit: 8, groups: [['cyan', 3], ['orange', 2], ['purple', 3], ['red', 2]], vehicles: [
    ['cyan-4','bus','cyan',3,0,0,2,'E'], ['sweeper-4','car','gray',0,3,0,2,'E'], ['orange-4','bus','orange',2,1,3,2,'S'], ['purple-4','bus','purple',3,0,5,2,'E'], ['red-4','bus','red',2,4,1,2,'S']
  ] },
  { name: '末班联运', brief: '两处车道都被清道车挡住；蓝车还压在红车前方。排好队列，再逐条开路。', limit: 10, groups: [['gold', 2], ['blue', 2], ['red', 3], ['mint', 2], ['purple', 3]], vehicles: [
    ['gold-5','bus','gold',2,0,0,2,'E'], ['sweeper-5a','car','gray',0,3,0,2,'E'], ['red-5','bus','red',3,4,1,2,'S'], ['green-5','bus','mint',2,0,3,2,'E'], ['sweeper-5b','car','gray',0,3,3,2,'E'], ['blue-5','bus','blue',2,4,4,2,'S'], ['purple-5','bus','purple',3,0,5,2,'E']
  ] }
].map((level) => ({
  ...level,
  bayCount: 3,
  vehicles: level.vehicles.map(([id, kind, color, seats, x, y, len, dir]) => ({ id, kind, color, seats, x, y, len, dir }))
}));

const $ = (selector) => document.querySelector(selector);
const arrows = { E: '→', W: '←', N: '↑', S: '↓' };
const storageKey = 'pantry-parade-progress-v2';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { saved = {}; }
let unlocked = Math.max(1, Math.min(levels.length, Number(saved.unlocked) || 1));
let current = 0;
let state;
let history = null;
let busy = false;
let sound = false;
let audio;

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function persist() { try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch { /* optional */ } }
function colorName(key) { return colors[key][1]; }
function totalPeople() { return levels[current].groups.reduce((sum, group) => sum + group[1], 0); }
function servedPeople() { return levels[current].groups.slice(0, state.queueIndex).reduce((sum, group) => sum + group[1], 0); }
function remainingBays() { return levels[current].bayCount - state.waiting.length; }

function loadLevel(index, intro = true) {
  current = Math.max(0, Math.min(unlocked - 1, index));
  state = { vehicles: clone(levels[current].vehicles), waiting: [], queueIndex: 0, moves: 0, mode: intro ? 'ready' : 'playing', selected: null };
  history = null;
  busy = false;
  render();
  if (intro) showIntro(); else $('#overlay').hidden = true;
}

function occupiedCells(vehicle) {
  const result = [];
  for (let i = 0; i < vehicle.len; i += 1) {
    result.push(vehicle.dir === 'E' || vehicle.dir === 'W' ? (vehicle.x + i) + ',' + vehicle.y : vehicle.x + ',' + (vehicle.y + i));
  }
  return result;
}

function blockerFor(vehicle) {
  const occupied = new Map();
  for (const other of state.vehicles) {
    if (other.id !== vehicle.id) for (const cell of occupiedCells(other)) occupied.set(cell, other);
  }
  const path = [];
  if (vehicle.dir === 'E') for (let x = vehicle.x + vehicle.len; x < 6; x += 1) path.push(x + ',' + vehicle.y);
  if (vehicle.dir === 'W') for (let x = vehicle.x - 1; x >= 0; x -= 1) path.push(x + ',' + vehicle.y);
  if (vehicle.dir === 'S') for (let y = vehicle.y + vehicle.len; y < 6; y += 1) path.push(vehicle.x + ',' + y);
  if (vehicle.dir === 'N') for (let y = vehicle.y - 1; y >= 0; y -= 1) path.push(vehicle.x + ',' + y);
  return path.map((cell) => occupied.get(cell)).find(Boolean) || null;
}

function description(vehicle) {
  return vehicle.kind === 'car' ? '清道车' : colorName(vehicle.color) + '巴士，' + vehicle.seats + '座';
}

function renderQueue() {
  const el = $('#passengers');
  el.replaceChildren();
  for (const group of levels[current].groups.slice(state.queueIndex)) {
    for (let i = 0; i < group[1]; i += 1) {
      const person = document.createElement('span');
      person.className = 'passenger';
      person.style.setProperty('--paint', colors[group[0]][2]);
      person.title = colorName(group[0]) + '乘客';
      person.setAttribute('aria-label', colorName(group[0]) + '乘客');
      person.innerHTML = '<b>' + colors[group[0]][3] + '</b>';
      el.append(person);
    }
  }
  const rest = levels[current].groups.slice(state.queueIndex);
  $('#queue-caption').textContent = rest.length
    ? rest.map((group) => colorName(group[0]) + ' × ' + group[1]).join('　→　')
    : '乘客已全部送达，清空停车场即可交班。';
}

function vehicleMarkup(vehicle) {
  const windows = Array.from({ length: Math.min(vehicle.seats || 2, 3) }, () => '<i></i>').join('');
  const label = vehicle.kind === 'car' ? '清道车' : colors[vehicle.color][0];
  const seats = vehicle.kind === 'bus' ? '<span>' + vehicle.seats + '座</span>' : '';
  return '<span class="bus-body"><span class="bus-windows">' + windows + '</span><span class="bus-info"><span>' + label + '</span>' + seats + '</span></span><span class="bus-arrow">' + arrows[vehicle.dir] + '</span>';
}

function renderLot() {
  const root = $('#lot');
  root.replaceChildren();
  state.vehicles.forEach((vehicle) => {
    const blocker = blockerFor(vehicle);
    const horizontal = vehicle.dir === 'E' || vehicle.dir === 'W';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bus ' + (horizontal ? 'h' : 'v') + (blocker ? ' blocked' : ' ready') + (state.selected === vehicle.id ? ' hint' : '') + (vehicle.kind === 'car' ? ' car' : '');
    button.style.setProperty('--x', vehicle.x);
    button.style.setProperty('--y', vehicle.y);
    button.style.setProperty('--w', horizontal ? vehicle.len : 1);
    button.style.setProperty('--h', horizontal ? 1 : vehicle.len);
    button.style.setProperty('--paint', colors[vehicle.color][2]);
    button.dataset.dir = vehicle.dir;
    button.dataset.id = vehicle.id;
    button.setAttribute('aria-pressed', String(state.selected === vehicle.id));
    button.setAttribute('aria-label', description(vehicle) + '，方向' + arrows[vehicle.dir] + (blocker ? '，被' + description(blocker) + '挡住' : '，路线畅通') + '。按回车调度。');
    button.title = description(vehicle) + ' ' + arrows[vehicle.dir] + (blocker ? ' · 前方有' + description(blocker) : ' · 路线畅通');
    button.innerHTML = vehicleMarkup(vehicle);
    button.addEventListener('click', () => selectVehicle(vehicle.id));
    root.append(button);
  });
}

function renderBays() {
  const root = $('#bays');
  root.replaceChildren();
  for (let i = 0; i < levels[current].bayCount; i += 1) {
    const vehicle = state.waiting[i];
    const bay = document.createElement(vehicle ? 'button' : 'div');
    bay.className = 'bay ' + (vehicle ? 'has-bus' : 'empty') + (vehicle && vehicle.departing ? ' departing' : '');
    bay.style.setProperty('--paint', vehicle ? colors[vehicle.color][2] : '#fff');
    if (!vehicle) {
      bay.setAttribute('aria-label', '上客位' + (i + 1) + '，空闲');
      bay.innerHTML = '<span>上客位 ' + (i + 1) + '</span>';
    } else {
      bay.type = 'button';
      bay.disabled = busy || state.mode !== 'playing' || vehicle.departing;
      bay.setAttribute('aria-label', '上客位' + (i + 1) + '：' + description(vehicle) + '，已载' + vehicle.loaded + '人，点击提前出站');
      bay.title = description(vehicle) + '：' + vehicle.loaded + '/' + vehicle.seats + ' 位。点击可提前出站。';
      const seats = Array.from({ length: vehicle.seats }, (_, seat) => '<i class="' + (seat < vehicle.loaded ? 'filled' : '') + '"></i>').join('');
      bay.innerHTML = '<span class="bay-bus">' + colors[vehicle.color][3] + ' ' + colorName(vehicle.color) + ' <strong>' + vehicle.loaded + '/' + vehicle.seats + '</strong></span><span class="seats" aria-hidden="true">' + seats + '</span><span>点此出站</span>';
      bay.addEventListener('click', () => departEarly(vehicle.id));
    }
    root.append(bay);
  }
}

function renderLevels() {
  const root = $('#level-picker');
  root.replaceChildren();
  levels.forEach((level, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level-choice' + (index === current ? ' active' : '') + (saved.best && saved.best[index] ? ' finished' : '');
    button.textContent = String(index + 1).padStart(2, '0');
    button.disabled = index >= unlocked || busy;
    button.setAttribute('aria-label', '路线 ' + (index + 1) + '：' + level.name + (index >= unlocked ? '，尚未解锁' : ''));
    button.setAttribute('aria-current', index === current ? 'step' : 'false');
    button.addEventListener('click', () => loadLevel(index, true));
    root.append(button);
  });
}

function render() {
  const level = levels[current];
  const served = servedPeople();
  $('#level').textContent = String(current + 1).padStart(2, '0') + ' / 05';
  $('#moves').textContent = Math.max(0, level.limit - state.moves) + ' / ' + level.limit;
  $('#served').textContent = served + ' / ' + totalPeople();
  $('#level-name').textContent = level.name;
  $('#progress').style.width = (served / totalPeople() * 100) + '%';
  $('#brief').textContent = level.brief;
  $('#bay-count').textContent = level.bayCount + ' 个车位 · ' + remainingBays() + ' 空闲';
  renderQueue();
  renderBays();
  renderLot();
  renderLevels();
  const selected = state.vehicles.find((vehicle) => vehicle.id === state.selected);
  const dispatch = $('#dispatch');
  dispatch.disabled = state.mode !== 'playing' || busy || !selected || (selected.kind === 'bus' && remainingBays() <= 0);
  dispatch.innerHTML = !selected ? '选择车辆后调度 <kbd>Enter</kbd>' : selected.kind === 'car' ? '清出' + description(selected) + ' <kbd>Enter</kbd>' : '调度' + colorName(selected.color) + '巴士 <kbd>Enter</kbd>';
  $('#undo').disabled = !history || state.mode !== 'playing' || busy;
  $('#hint').disabled = state.mode !== 'playing' || busy;
  $('#restart').disabled = busy;
}

function notice(message, warning = false) {
  $('#notice').textContent = message;
  $('#notice').classList.toggle('warning', warning);
}

function selectVehicle(id) {
  if (state.mode !== 'playing' || busy) return;
  state.selected = id;
  const vehicle = state.vehicles.find((item) => item.id === id);
  const blocker = blockerFor(vehicle);
  notice(blocker
    ? description(vehicle) + '前方被' + description(blocker) + '挡住。先想想哪辆车能把路清出来。'
    : vehicle.kind === 'car'
      ? '这是一辆清道车。路线畅通，调度一次可把它驶出停车场。'
      : '路线畅通。' + colorName(vehicle.color) + '巴士有 ' + vehicle.seats + ' 个座位，可载走队首同色乘客。');
  render();
}

function saveSnapshot() {
  history = clone({ vehicles: state.vehicles, waiting: state.waiting, queueIndex: state.queueIndex, moves: state.moves, selected: state.selected, mode: state.mode });
  state.moves += 1;
}

function complete() {
  return state.queueIndex >= levels[current].groups.length && state.vehicles.length === 0 && state.waiting.length === 0;
}

function afterAction() {
  render();
  if (complete()) win();
  else if (state.moves >= levels[current].limit) lose();
}

function dispatch() {
  if (state.mode !== 'playing' || busy) return;
  const vehicle = state.vehicles.find((item) => item.id === state.selected);
  if (!vehicle) return notice('先点选停车场里的车辆，再按调度。', true);
  if (vehicle.kind === 'bus' && remainingBays() <= 0) return notice('上客区已满。先让一辆等候中的巴士出站，腾出车位。', true);
  saveSnapshot();
  const blocker = blockerFor(vehicle);
  if (blocker) {
    notice(description(vehicle) + '出不了站：前方被' + description(blocker) + '挡住。这次调度已用掉。', true);
    tone(190);
    afterAction();
    return;
  }
  state.vehicles = state.vehicles.filter((item) => item.id !== vehicle.id);
  state.selected = null;
  if (vehicle.kind === 'car') {
    notice('清道车顺利驶出，停车场里多了一条畅通路线。');
    tone(330);
    afterAction();
    return;
  }
  vehicle.loaded = 0;
  vehicle.departing = false;
  state.waiting.push(vehicle);
  notice(colorName(vehicle.color) + '巴士驶入上客区，正在查看队首乘客。');
  tone(420);
  render();
  boardPassengers();
}

function boardPassengers() {
  if (state.mode !== 'playing') return;
  let boarded = false;
  const departing = [];
  while (state.queueIndex < levels[current].groups.length) {
    const group = levels[current].groups[state.queueIndex];
    const bus = state.waiting.find((item) => !item.departing && item.color === group[0] && item.seats - item.loaded >= group[1]);
    if (!bus) break;
    bus.loaded += group[1];
    state.queueIndex += 1;
    boarded = true;
    notice(colorName(group[0]) + '巴士接到 ' + group[1] + ' 位乘客。' + bus.loaded + '/' + bus.seats + ' 个座位已使用。');
    if (bus.loaded >= bus.seats || state.queueIndex >= levels[current].groups.length) {
      bus.departing = true;
      departing.push(bus);
    }
  }
  if (state.queueIndex >= levels[current].groups.length) {
    for (const bus of state.waiting) {
      if (bus.loaded > 0 && !bus.departing) {
        bus.departing = true;
        departing.push(bus);
      }
    }
  }
  if (boarded) tone(590);
  if (!departing.length) {
    afterAction();
    return;
  }
  busy = true;
  render();
  const ids = departing.map((bus) => bus.id);
  setTimeout(() => {
    state.waiting = state.waiting.filter((bus) => !ids.includes(bus.id));
    busy = false;
    if (state.queueIndex >= levels[current].groups.length) notice('乘客已全部送达。把剩余巴士驶出上客区，再完成交班。');
    render();
    boardPassengers();
  }, 380);
}

function departEarly(id) {
  if (state.mode !== 'playing' || busy) return;
  const bus = state.waiting.find((item) => item.id === id);
  if (!bus || bus.departing) return;
  saveSnapshot();
  state.waiting = state.waiting.filter((item) => item.id !== id);
  notice(bus.loaded
    ? colorName(bus.color) + '巴士带着 ' + bus.loaded + ' 位乘客提前出站，已腾出上客位。'
    : colorName(bus.color) + '巴士空车出站，已腾出上客位。');
  tone(300);
  render();
  boardPassengers();
}

function undo() {
  if (!history || state.mode !== 'playing' || busy) return;
  state = clone(history);
  history = null;
  notice('已撤销上一步调度。重新规划路线吧。');
  render();
}

function hint() {
  if (state.mode !== 'playing' || busy) return;
  const group = levels[current].groups[state.queueIndex];
  if (!group) return notice(state.waiting.length ? '乘客都送到了，点一辆上客区里的巴士，让它出站。' : '乘客都送到了，把停车场剩余车辆驶出即可交班。');
  const waiting = state.waiting.find((bus) => bus.color === group[0] && bus.seats - bus.loaded >= group[1]);
  if (waiting) return notice('队首是' + colorName(group[0]) + '乘客；上客区已经有对应巴士，等待自动上车或先安排其他车辆。');
  const candidates = state.vehicles.filter((vehicle) => vehicle.kind === 'bus' && vehicle.color === group[0] && vehicle.seats >= group[1]);
  const ready = candidates.find((vehicle) => !blockerFor(vehicle));
  if (ready) {
    state.selected = ready.id;
    notice('提示：队首需要' + colorName(group[0]) + '巴士。' + description(ready) + '路线畅通，可以调度。');
    render();
    return;
  }
  const candidate = candidates.find((vehicle) => blockerFor(vehicle));
  if (candidate) {
    const blocker = blockerFor(candidate);
    state.selected = blocker.id;
    notice('提示：' + colorName(group[0]) + '巴士被' + description(blocker) + '挡住。' + (blockerFor(blocker) ? '先处理它前方的' + description(blockerFor(blocker)) + '。' : '先选中这辆车，把它驶出。'));
    render();
    return;
  }
  notice('队首需要' + colorName(group[0]) + '巴士，座位数至少 ' + group[1] + '。检查上客位里是否有匹配的车。', true);
}

function win() {
  state.mode = 'won';
  unlocked = Math.max(unlocked, Math.min(levels.length, current + 2));
  saved.unlocked = unlocked;
  saved.best = saved.best || {};
  const oldBest = Number(saved.best[current]);
  if (!oldBest || state.moves < oldBest) saved.best[current] = state.moves;
  persist();
  $('#modal-kicker').textContent = current === levels.length - 1 ? 'LAST BUS, PERFECT TIMING' : 'ROUTE CLEARED';
  $('#modal-title').textContent = current === levels.length - 1 ? '末班车，准点抵达' : '线路畅通，乘客到站';
  $('#modal-copy').textContent = '第 ' + (current + 1) + ' 条路线完成：用 ' + state.moves + ' 次调度送达 ' + totalPeople() + ' 位乘客。' + (current < levels.length - 1 ? '下一站有新的车道关系等你拆解。' : '五条路线全部完成，调度员！');
  $('#modal-stars').textContent = state.moves <= levels[current].limit - 2 ? '★★★' : state.moves <= levels[current].limit - 1 ? '★★☆' : '★☆☆';
  $('#primary').textContent = current < levels.length - 1 ? '下一站 →' : '再跑一轮 →';
  $('#modal-footnote').textContent = '本地最佳：' + saved.best[current] + ' 次调度';
  render();
  $('#overlay').hidden = false;
}

function lose() {
  state.mode = 'lost';
  $('#modal-kicker').textContent = 'ROUTE BLOCKED';
  $('#modal-title').textContent = '调度次数用完了';
  $('#modal-copy').textContent = '乘客还在等车。重试这条路线，先清理阻挡车辆，再按队首颜色安排巴士。';
  $('#modal-stars').textContent = '';
  $('#primary').textContent = '重试路线 ↻';
  $('#modal-footnote').textContent = '提示按钮可以指出下一辆合适的车。';
  $('#overlay').hidden = false;
  render();
}

function showIntro() {
  $('#modal-kicker').textContent = 'ROUTE ' + String(current + 1).padStart(2, '0') + ' · ' + levels[current].name.toUpperCase();
  $('#modal-title').textContent = current === 0 ? '下一班车，准备出发' : '第 ' + (current + 1) + ' 条路线，准备出发';
  $('#modal-copy').textContent = levels[current].brief;
  $('#modal-stars').textContent = '';
  $('#primary').textContent = '开始调度 →';
  $('#modal-footnote').textContent = '没有倒计时，慢慢想好每一步。';
  $('#overlay').hidden = false;
}

function tone(frequency) {
  if (!sound) return;
  try {
    audio = audio || new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.035, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .09);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + .1);
  } catch { /* Sound is optional. */ }
}

$('#primary').addEventListener('click', () => {
  if (state.mode === 'ready') {
    state.mode = 'playing';
    $('#overlay').hidden = true;
    notice('先看队首颜色，再点一辆路线畅通的巴士。');
    render();
  } else if (state.mode === 'won') loadLevel(current < levels.length - 1 ? current + 1 : 0, true);
  else if (state.mode === 'lost') {
    loadLevel(current, false);
    notice('路线重置完成。先观察挡路车辆，再按队列顺序调度。');
  }
});
$('#dispatch').addEventListener('click', dispatch);
$('#undo').addEventListener('click', undo);
$('#hint').addEventListener('click', hint);
$('#restart').addEventListener('click', () => loadLevel(current, false));
$('#sound').addEventListener('click', (event) => {
  sound = !sound;
  event.currentTarget.textContent = sound ? '音效 开' : '音效 关';
  event.currentTarget.setAttribute('aria-pressed', String(sound));
  tone(420);
});
document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (!$('#overlay').hidden) {
    if (event.key === 'Enter') $('#primary').click();
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    if (event.target instanceof HTMLButtonElement && event.target.id !== 'dispatch') return;
    event.preventDefault();
    dispatch();
  } else if (/^[1-9]$/.test(event.key)) {
    const vehicle = state.vehicles[Number(event.key) - 1];
    if (vehicle) selectVehicle(vehicle.id);
  } else if (event.key.toLowerCase() === 'h') hint();
  else if (event.key.toLowerCase() === 'r') loadLevel(current, false);
  else if (event.key.toLowerCase() === 'u') undo();
});

loadLevel(0, true);
