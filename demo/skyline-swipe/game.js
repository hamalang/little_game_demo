const WIDTH = 12;
const HEIGHT = 12;
const GOAL = 22;
const SAVE_KEY = 'skyline-swipe-progress-v2';
const $ = (selector) => document.querySelector(selector);
const board = $('#board');
const cellButtons = [];
const directions = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] };
let best = readBest();
let game;

function readBest() {
  try { return Math.max(0, Math.min(100, Number(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}').best) || 0)); }
  catch { return 0; }
}
function saveBest(area) {
  best = Math.max(best, area);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ best, clears: game.clears })); } catch { /* Local progress is optional. */ }
}
function key(x, y) { return y * WIDTH + x; }
function coords(index) { return { x: index % WIDTH, y: Math.floor(index / WIDTH) }; }
function makeState() {
  const owned = new Set();
  for (let y = 4; y <= 7; y += 1) for (let x = 4; x <= 7; x += 1) owned.add(key(x, y));
  return { owned, trail: [], player: key(5, 5), turn: 0, mode: 'ready', clears: Number(readSave().clears) || 0 };
}
function readSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { return {}; }
}
function percent() { return Math.floor((game.owned.size / (WIDTH * HEIGHT)) * 100); }
function inBounds(x, y) { return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT; }
function hazardPoints() { return game.hazards.map((hazard) => hazard.index); }
function render() {
  const hazards = new Set(hazardPoints());
  const trail = new Set(game.trail);
  for (let i = 0; i < cellButtons.length; i += 1) {
    const cell = cellButtons[i];
    const point = coords(i);
    const isPlayer = i === game.player;
    cell.className = 'city-cell';
    if (game.owned.has(i)) cell.classList.add('is-owned');
    if (trail.has(i)) cell.classList.add('is-trail');
    if (hazards.has(i)) cell.classList.add('is-hazard');
    if (isPlayer) cell.classList.add('is-player');
    cell.textContent = isPlayer ? '◆' : hazards.has(i) ? '✦' : game.owned.has(i) ? '' : trail.has(i) ? '•' : '';
    const label = game.owned.has(i) ? '安全领地' : trail.has(i) ? '暴露尾迹' : hazards.has(i) ? '巡逻信号' : '未占领街区';
    cell.setAttribute('aria-label', '第' + (point.y + 1) + '行第' + (point.x + 1) + '列，' + label + (isPlayer ? '，玩家' : ''));
    cell.setAttribute('aria-current', isPlayer ? 'location' : 'false');
  }
  const area = percent();
  $('#area').textContent = area + '%';
  $('#goal').textContent = GOAL + '%';
  $('#safe-count').textContent = game.owned.size + ' 格';
  $('#best').textContent = best + '%';
  $('#progress').style.width = Math.min(100, area / GOAL * 100) + '%';
  $('#progress-label').textContent = area >= GOAL ? '拓界目标已达成' : '离目标还差 ' + (GOAL - area) + '%';
  board.setAttribute('aria-label', WIDTH + '乘' + HEIGHT + ' 城市地图，领地 ' + area + '%，目标 ' + GOAL + '%');
}
function setNotice(message, danger = false) {
  $('#notice').textContent = message;
  $('#notice').classList.toggle('is-danger', danger);
}
function showResult(kind, reason = '') {
  game.mode = kind;
  $('#overlay').hidden = false;
  if (kind === 'won') {
    const area = percent();
    game.clears += 1;
    saveBest(area);
    $('#result-mark').textContent = '✦';
    $('#result-kicker').textContent = 'BLOCKS CONNECTED';
    $('#result-title').textContent = '街区，拓进地图了';
    $('#result-copy').textContent = '领地来到 ' + area + '%，超过 ' + GOAL + '% 的城市目标。下一局可以从另一条路线开始。';
    $('#primary').textContent = '再开一局 →';
  } else if (kind === 'lost') {
    $('#result-mark').textContent = '×';
    $('#result-kicker').textContent = 'TRAIL INTERRUPTED';
    $('#result-title').textContent = '巡逻信号截住了路线';
    $('#result-copy').textContent = reason + '本次领地为 ' + percent() + '%。回到安全区后再出发，试试换一条路线或先观察信号节奏。';
    $('#primary').textContent = '重试这局 ↻';
  } else {
    $('#result-mark').textContent = '◫';
    $('#result-kicker').textContent = 'CITY CLAIM · ROUND 01';
    $('#result-title').textContent = '回到街区，开始拓界';
    $('#result-copy').textContent = '方向键走格。离开青色领地后会留下暴露尾迹；接回自己的颜色，才能把圈住的街区纳入地图。';
    $('#primary').textContent = '开始这一局 →';
  }
  render();
}
function moveHazard(value, direction) {
  const { x } = coords(value);
  const next = x + direction;
  if (next < 1 || next > WIDTH - 2) return { index: value, direction: -direction };
  return { index: key(next, coords(value).y), direction };
}
function advanceHazards() {
  game.turn += 1;
  if (game.turn % 2 === 0) {
    const result = moveHazard(game.hazards[0].index, game.hazards[0].direction);
    Object.assign(game.hazards[0], result);
  }
  if (game.turn % 3 === 0) {
    const result = moveHazard(game.hazards[1].index, game.hazards[1].direction);
    Object.assign(game.hazards[1], result);
  }
}
function hasCollision() {
  const trail = new Set(game.trail);
  return game.hazards.some((hazard) => hazard.index === game.player || trail.has(hazard.index));
}
function waitBeat() {
  if (game.mode !== 'playing') return;
  advanceHazards();
  if (hasCollision()) return lose('巡逻信号碰到了你或仍在地图上的尾迹。');
  setNotice('原地等了一拍。巡逻信号已经移动，安全领地没有变化。');
  render();
}
function lose(reason) { showResult('lost', reason); }
function capture() {
  const walls = new Set([...game.owned, ...game.trail]);
  const reached = new Set();
  const queue = [];
  const add = (index) => { if (!walls.has(index) && !reached.has(index)) { reached.add(index); queue.push(index); } };
  for (let x = 0; x < WIDTH; x += 1) { add(key(x, 0)); add(key(x, HEIGHT - 1)); }
  for (let y = 0; y < HEIGHT; y += 1) { add(key(0, y)); add(key(WIDTH - 1, y)); }
  game.hazards.forEach((hazard) => add(hazard.index));
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const { x, y } = coords(queue[cursor]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx; const ny = y + dy;
      if (inBounds(nx, ny)) add(key(nx, ny));
    }
  }
  for (let index = 0; index < WIDTH * HEIGHT; index += 1) {
    if (!reached.has(index)) game.owned.add(index);
  }
  game.trail = [];
  const area = percent();
  setNotice('路线安全接回街区！领地扩大到 ' + area + '%。');
  render();
  if (area >= GOAL) showResult('won');
}
function step(dx, dy) {
  if (game.mode !== 'playing') return;
  const current = coords(game.player);
  const x = current.x + dx; const y = current.y + dy;
  if (!inBounds(x, y)) { setNotice('地图边缘挡住了这一步；换个方向继续。'); return; }
  const target = key(x, y);
  if (game.hazards.some((hazard) => hazard.index === target)) return lose('你走进了巡逻信号所在的街区。');
  const inTrail = game.trail.indexOf(target);
  if (inTrail >= 0) {
    if (inTrail === game.trail.length - 1) { setNotice('这格已经是尾迹尽头，继续画下一步或回到安全区。'); return; }
    if (inTrail === game.trail.length - 2) {
      game.trail.pop(); game.player = target; advanceHazards();
      if (hasCollision()) return lose('巡逻信号追上了你的尾迹。');
      setNotice('沿尾迹退回一格。'); render(); return;
    }
    return lose('路线和自己的尾迹交叉了。');
  }
  const closing = game.trail.length > 0 && game.owned.has(target);
  if (!game.owned.has(target)) game.trail.push(target);
  game.player = target;
  advanceHazards();
  if (hasCollision()) return lose('巡逻信号碰到了你或仍在地图上的尾迹。');
  if (closing) { capture(); return; }
  if (game.trail.length) setNotice('尾迹已伸出 ' + game.trail.length + ' 格。继续画路线，或转向接回青色安全区。');
  else setNotice('安全区内可以慢慢调整方向；跨出青色街区就会开始画尾迹。');
  render();
}
function freshGame(mode = 'ready') {
  game = { owned: new Set(), trail: [], player: key(5, 5), turn: 0, mode, clears: Number(readSave().clears) || 0, hazards: [{ index: key(2, 2), direction: 1 }, { index: key(9, 9), direction: -1 }] };
  for (let y = 4; y <= 7; y += 1) for (let x = 4; x <= 7; x += 1) game.owned.add(key(x, y));
  render();
  setNotice(mode === 'playing' ? '起点在安全区。走出去画线，再接回青色街区。' : '用方向键离开青色安全区，画出一条路线，再回到自己的街区完成圈地。');
  if (mode === 'ready') showResult('ready');
  else $('#overlay').hidden = true;
}
function buildBoard() {
  board.replaceChildren();
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'city-cell';
      cell.setAttribute('role', 'gridcell');
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      cell.addEventListener('click', () => {
        const dx = x - coords(game.player).x; const dy = y - coords(game.player).y;
        if (Math.abs(dx) + Math.abs(dy) === 1) step(dx, dy);
        else if (dx || dy) setNotice('每次点按走一格；可以点相邻街区或使用方向按钮。');
      });
      cellButtons.push(cell);
      board.append(cell);
    }
  }
}
document.querySelectorAll('.direction-pad button').forEach((button) => button.addEventListener('click', () => {
  if (button.dataset.wait) waitBeat();
  else step(Number(button.dataset.dx), Number(button.dataset.dy));
}));
$('#restart').addEventListener('click', () => freshGame('playing'));
$('#primary').addEventListener('click', () => freshGame('playing'));
document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (!$('#overlay').hidden) { if (event.key === 'Enter') $('#primary').click(); return; }
  const direction = directions[event.key];
  if (direction) { event.preventDefault(); step(direction[0], direction[1]); }
  else if (event.key === ' ' || event.key === 'Spacebar') { event.preventDefault(); waitBeat(); }
  else if (event.key.toLowerCase() === 'r') freshGame('playing');
});
buildBoard();
freshGame('ready');
