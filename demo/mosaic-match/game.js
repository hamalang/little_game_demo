const $ = (selector) => document.querySelector(selector);
const solutionColumns = [0, 2, 4, 1, 3];
const makeRegions = (multiplier) => Array.from({ length: 25 }, (_, index) => (index % 5 + multiplier * Math.floor(index / 5)) % 5);
const catPuzzles = [
  { title: '猫咪观察 01', multiplier: 1, givens: [0, 14] },
  { title: '猫咪观察 02', multiplier: 2, givens: [7, 23] },
  { title: '猫咪观察 03', multiplier: 4, givens: [0, 23] }
].map((item) => ({ ...item, type: 'cat', regions: makeRegions(item.multiplier), solution: solutionColumns.map((column, row) => row * 5 + column) }));
const wordPuzzles = [
  { title: '字母花园 04', letters: ['S','T','A','R','M','O','O','N','L','E','A','F','P','I','N','E'], words: ['STAR','MOON'], paths: [[0,1,2,3],[4,5,6,7]] },
  { title: '字母花园 05', letters: ['L','O','T','B','A','A','D','I','E','M','R','N','S','P','U','C'], words: ['LAMP','BIRD'], paths: [[0,5,9,13],[3,7,10,6]] }
].map((item) => ({ ...item, type: 'word' }));
const levels = [
  ...catPuzzles.map((item, index) => ({ ...item, rules: `在 5×5 猫咪花园放置 5 只猫：每行、每列和每种花色区域各一只，猫咪之间不能相邻。已放猫会固定；再放满其余位置。${index === 0 ? '双击格子或选中后按 Enter 放猫。' : ''}` })),
  ...wordPuzzles.map((item, index) => ({ ...item, rules: `沿相邻字母连出目标词，每格最多使用一次；完成两词通关。${index === 0 ? '可斜向相邻。' : '点选目标词后按 Enter 提交。'}` }))
];
const SAVE_KEY = 'mosaic-match-campaign-v2';
let save;
try { save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch { save = {}; }
let unlocked = Math.max(0, Math.min(levels.length - 1, Number(save.unlocked) || 0));
let completed = new Set(Array.isArray(save.completed) ? save.completed : []);
let current = 0;
let cats = [];
let selectedCell = -1;
let path = [];
let solvedWords = new Set();
let moves = 0;
let mistakes = 0;
let hints = 0;
let hintCell = -1;
let errorCell = -1;
let errorTimer = 0;

function level() { return levels[current]; }
function isCatPuzzle() { return level().type === 'cat'; }
function setText(selector, value) { $(selector).textContent = String(value); }
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ unlocked, completed: [...completed] })); } catch { /* Progress saving is optional. */ } }
function region(index) { return level().regions[index]; }
function hasCat(index) { return cats.includes(index); }
function catConflict(index) {
  const row = Math.floor(index / 5), col = index % 5;
  return cats.some((other) => {
    const otherRow = Math.floor(other / 5), otherCol = other % 5;
    return row === otherRow || col === otherCol || region(index) === region(other) || Math.max(Math.abs(row - otherRow), Math.abs(col - otherCol)) <= 1;
  });
}
function adjacent(a, b) {
  const width = 4, rowA = Math.floor(a / width), colA = a % width;
  const rowB = Math.floor(b / width), colB = b % width;
  return Math.max(Math.abs(rowA - rowB), Math.abs(colA - colB)) === 1;
}
function renderLevels() {
  const nav = $('#levels'); nav.replaceChildren();
  levels.forEach((item, index) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'level-button';
    button.textContent = String(index + 1).padStart(2, '0');
    button.setAttribute('aria-label', `${item.title}${index > unlocked ? '，尚未解锁' : ''}${completed.has(index) ? '，已完成' : ''}`);
    button.disabled = index > unlocked; button.classList.toggle('active', index === current); button.classList.toggle('done', completed.has(index));
    button.onclick = () => loadLevel(index); nav.append(button);
  });
}
function renderStats() { setText('#moves', moves); setText('#mistakes', `${mistakes} / 3`); setText('#hints', hints); }
function renderTargets() {
  const root = $('#targets'); root.replaceChildren();
  if (isCatPuzzle()) {
    const chip = document.createElement('span'); chip.className = 'target-chip'; chip.textContent = `猫咪：${cats.length} / 5`; root.append(chip); return;
  }
  level().words.forEach((word) => { const chip = document.createElement('span'); chip.className = `target-chip${solvedWords.has(word) ? ' solved' : ''}`; chip.textContent = solvedWords.has(word) ? `${word} ✓` : word; root.append(chip); });
}
function renderBoard() {
  const root = $('#board'); root.replaceChildren();
  const size = isCatPuzzle() ? 25 : 16;
  root.classList.toggle('cat-board', isCatPuzzle());
  for (let index = 0; index < size; index += 1) {
    const tile = document.createElement('button'); tile.type = 'button'; tile.className = 'tile'; tile.dataset.index = String(index);
    if (isCatPuzzle()) {
      tile.classList.add(`region-${region(index)}`);
      const given = level().givens.includes(index);
      tile.classList.toggle('given', given); tile.classList.toggle('has-cat', hasCat(index));
      tile.classList.toggle('selected', selectedCell === index); tile.classList.toggle('hinted', hintCell === index); tile.classList.toggle('error', errorCell === index);
      tile.textContent = hasCat(index) ? '🐈' : '';
      tile.setAttribute('aria-label', `第 ${Math.floor(index / 5) + 1} 行第 ${index % 5 + 1} 列，区域 ${region(index) + 1}${hasCat(index) ? '，有猫' : '，空格'}`);
      tile.onclick = () => selectCatCell(index);
      tile.ondblclick = (event) => { event.preventDefault(); placeCat(index); };
    } else {
      const used = [...solvedWords].some((word) => level().paths[level().words.indexOf(word)].includes(index));
      tile.textContent = level().letters[index]; tile.classList.toggle('used', used);
      tile.classList.toggle('selected', path.includes(index)); tile.classList.toggle('hinted', hintCell === index); tile.classList.toggle('error', errorCell === index);
      tile.setAttribute('aria-label', `字母 ${level().letters[index]}${used ? '，已使用' : ''}`); tile.disabled = used; tile.onclick = () => chooseLetter(index);
    }
    root.append(tile);
  }
  $('#keypad').hidden = !isCatPuzzle();
  $('#place-cat').disabled = !isCatPuzzle() || selectedCell < 0 || hasCat(selectedCell);
  $('#clear-path').hidden = isCatPuzzle() || path.length === 0;
  $('#submit-word').hidden = isCatPuzzle();
}
function render() { setText('#puzzle-title', level().title); setText('#rules', level().rules); renderLevels(); renderTargets(); renderStats(); renderBoard(); }
function loadLevel(index) {
  if (index > unlocked || index < 0 || index >= levels.length) return;
  current = index; cats = isCatPuzzle() ? [...level().givens] : []; selectedCell = -1; path = []; solvedWords = new Set();
  moves = 0; mistakes = 0; hints = 0; hintCell = -1; errorCell = -1; $('#result').hidden = true;
  setText('#notice', isCatPuzzle() ? '观察花色区域；选中空格后双击或点“放置小猫”。' : '从任意字母开始，沿相邻格连出一个目标词。'); render();
}
function countMistake(message, index = -1) {
  mistakes += 1; errorCell = index; window.clearTimeout(errorTimer); errorTimer = window.setTimeout(() => { errorCell = -1; renderBoard(); }, 500);
  renderStats(); renderBoard();
  if (mistakes >= 3) finish(false); else setText('#notice', `${message} 还剩 ${3 - mistakes} 次机会。`);
}
function selectCatCell(index) {
  if (level().givens.includes(index)) { setText('#notice', '这是题目给出的猫咪线索。观察它所在的行、列和花色区域。'); return; }
  if (hasCat(index)) {
    if (selectedCell === index) { cats = cats.filter((cat) => cat !== index); selectedCell = -1; moves += 1; setText('#notice', '撤回了这只猫。'); render(); }
    else { selectedCell = index; renderBoard(); setText('#notice', '再次点按已放猫咪可以撤回。'); }
    return;
  }
  if (selectedCell === index) { placeCat(index); return; }
  selectedCell = index; hintCell = -1; renderBoard(); setText('#notice', `已选择第 ${Math.floor(index / 5) + 1} 行第 ${index % 5 + 1} 列；检查行、列、区域与相邻格。`);
}
function placeCat(index = selectedCell) {
  if (!isCatPuzzle() || index < 0 || level().givens.includes(index) || hasCat(index)) return;
  moves += 1; hintCell = -1;
  if (catConflict(index)) { countMistake('这只猫与已有猫同行、同列、同区域或相邻。', index); return; }
  cats.push(index); selectedCell = -1; setText('#notice', '花色区域安全！继续为每行和每列安排唯一猫咪。'); render();
  if (cats.length === 5) finish(true);
}
function chooseLetter(index) {
  if ([...solvedWords].some((word) => level().paths[level().words.indexOf(word)].includes(index))) return;
  hintCell = -1; const existing = path.indexOf(index);
  if (existing >= 0) path = path.slice(0, existing);
  else if (path.length === 0 || adjacent(path[path.length - 1], index)) { path.push(index); moves += 1; }
  else { setText('#notice', '下一格要与当前字母水平、垂直或斜向相邻。'); return; }
  setText('#notice', path.length ? `当前字母：${path.map((cell) => level().letters[cell]).join('')}。继续连接或提交。` : '选择相邻字母开始拼词。'); renderStats(); renderBoard();
}
function submitWord() {
  if (isCatPuzzle() || !path.length) return;
  const attempt = path.map((cell) => level().letters[cell]).join('');
  if (!level().words.includes(attempt) || solvedWords.has(attempt)) { path = []; countMistake(`“${attempt}”不是尚未完成的目标词。`); return; }
  solvedWords.add(attempt); path = []; hintCell = -1; setText('#notice', `${attempt} 拼对了！${solvedWords.size === level().words.length ? '本题完成。' : '再找下一个目标词。'}`); render();
  if (solvedWords.size === level().words.length) finish(true);
}
function useHint() {
  hints += 1; moves += 1;
  if (isCatPuzzle()) {
    const index = level().solution.find((cell) => !cats.includes(cell));
    if (index === undefined) { hints -= 1; moves -= 1; setText('#notice', '棋盘已经完成。'); return; }
    if (!cats.includes(index)) cats.push(index); selectedCell = -1; hintCell = index;
    setText('#notice', `提示：第 ${Math.floor(index / 5) + 1} 行、第 ${index % 5 + 1} 列可以安全放猫。`); render(); if (cats.length === 5) finish(true); return;
  }
  const wordIndex = level().words.findIndex((word) => !solvedWords.has(word));
  if (wordIndex < 0) { hints -= 1; moves -= 1; return; }
  hintCell = level().paths[wordIndex][0]; setText('#notice', `提示：下一个词从第 ${Math.floor(hintCell / 4) + 1} 行第 ${hintCell % 4 + 1} 列的 ${level().letters[hintCell]} 开始。`); renderStats(); renderBoard();
}
function finish(won) {
  $('#result').hidden = false; $('#result-mark').textContent = won ? '✦' : '↻';
  setText('#result-kicker', won ? '谜题完成' : '机会用完'); setText('#result-title', won ? '拼图完成' : '再试一次');
  setText('#result-copy', won ? `${level().title} 已解开，用了 ${moves} 步和 ${hints} 个提示。` : `三次错误机会都用完了。${isCatPuzzle() ? '重新检查行、列、花色区域和相邻约束。' : '沿相邻字母重新拼出目标词。'}`);
  const primary = $('#result-primary');
  if (won) {
    completed.add(current); unlocked = Math.max(unlocked, Math.min(levels.length - 1, current + 1)); persist(); renderLevels();
    primary.textContent = current < levels.length - 1 ? '下一题 →' : '再玩一遍'; primary.onclick = () => loadLevel(current < levels.length - 1 ? current + 1 : current);
  } else { primary.textContent = '重试本题'; primary.onclick = () => loadLevel(current); }
  $('#result-secondary').textContent = '关闭结果'; $('#result-secondary').onclick = () => { $('#result').hidden = true; }; primary.focus();
}
$('#place-cat').addEventListener('click', () => placeCat());
$('#hint').addEventListener('click', useHint);
$('#clear-path').addEventListener('click', () => { path = []; hintCell = -1; setText('#notice', '当前路径已清除。'); renderBoard(); });
$('#submit-word').addEventListener('click', submitWord);
$('#restart').addEventListener('click', () => loadLevel(current));
document.addEventListener('keydown', (event) => {
  if (!$('#result').hidden) return;
  if (isCatPuzzle()) {
    if (event.key === 'Enter') { event.preventDefault(); placeCat(); }
    if (event.key === 'Backspace' && selectedCell >= 0 && hasCat(selectedCell) && !level().givens.includes(selectedCell)) { cats = cats.filter((cat) => cat !== selectedCell); selectedCell = -1; render(); }
    if (/^[1-5]$/.test(event.key)) { const target = Number(event.key) - 1; const index = target * 5 + (selectedCell < 0 ? 0 : selectedCell % 5); selectCatCell(index); }
    return;
  }
  if (event.key === 'Enter') { event.preventDefault(); submitWord(); }
  if (event.key === 'Backspace') { event.preventDefault(); path.pop(); renderBoard(); }
});
loadLevel(unlocked);
