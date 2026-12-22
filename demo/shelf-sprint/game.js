const LEVELS = [
  { name: '玄关', scene: '玄关 · 晨光', capacity: 5, par: 12, theme: 'entryway', categories: [
    { id: 'shoe', name: '鞋子', icon: '鞋', objects: [['鞋', '运动鞋'], ['靴', '短靴'], ['鞋', '便鞋']] },
    { id: 'key', name: '钥匙', icon: '钥', objects: [['钥', '铜钥匙'], ['匙', '老钥匙'], ['锁', '钥匙盒']] },
    { id: 'mail', name: '信件', icon: '信', objects: [['信', '信封'], ['邮', '明信片'], ['笺', '便笺']] },
    { id: 'plant', name: '绿植', icon: '盆', objects: [['盆', '小盆栽'], ['叶', '枝叶'], ['芽', '新芽']] }
  ], blocks: { shoe2: 'key0', key2: 'shoe0', mail2: 'plant0', plant2: 'mail0' } },
  { name: '暖厨房', scene: '暖厨房 · 午后', capacity: 5, par: 12, theme: 'kitchen', categories: [
    { id: 'cup', name: '杯子', icon: '咖', objects: [['咖', '热咖啡'], ['奶', '牛奶杯'], ['茶', '茶杯']] },
    { id: 'fruit', name: '水果', icon: '橘', objects: [['橘', '橘子'], ['柠', '柠檬'], ['梨', '梨子']] },
    { id: 'plate', name: '餐具', icon: '盘', objects: [['盘', '餐盘'], ['勺', '小勺'], ['碗', '汤碗']] },
    { id: 'spice', name: '调料', icon: '盐', objects: [['盐', '盐罐'], ['蜜', '蜂蜜'], ['香', '香料罐']] }
  ], blocks: { cup2: 'fruit0', fruit2: 'plate0', plate2: 'cup0', spice2: 'fruit1' } },
  { name: '小书房', scene: '小书房 · 雨天', capacity: 5, par: 12, theme: 'study', categories: [
    { id: 'book', name: '书本', icon: '册', objects: [['书', '红色故事书'], ['本', '蓝色笔记本'], ['册', '绿色手册']] },
    { id: 'pen', name: '文具', icon: '笔', objects: [['笔', '铅笔'], ['墨', '签字笔'], ['尺', '直尺']] },
    { id: 'light', name: '灯具', icon: '灯', objects: [['灯', '灯泡'], ['光', '手电筒'], ['烛', '小蜡烛']] },
    { id: 'toy', name: '玩具', icon: '熊', objects: [['熊', '小熊'], ['球', '悠悠球'], ['拼', '拼图块']] }
  ], blocks: { book2: 'pen0', pen2: 'book0', light2: 'toy0', toy2: 'light0' } },
  { name: '洗衣角', scene: '洗衣角 · 清新日', capacity: 6, par: 12, theme: 'laundry', categories: [
    { id: 'sock', name: '袜子', icon: '袜', objects: [['纹', '条纹袜'], ['蓝', '蓝袜子'], ['白', '小白袜']] },
    { id: 'shirt', name: '衣物', icon: '衣', objects: [['衫', 'T 恤'], ['外', '外套'], ['裙', '连衣裙']] },
    { id: 'towel', name: '毛巾', icon: '篮', objects: [['篮', '洗衣篮'], ['巾', '浴巾'], ['布', '小毛巾']] },
    { id: 'wash', name: '洗护', icon: '泡', objects: [['液', '洗衣液'], ['泡', '泡泡瓶'], ['皂', '香皂']] }
  ], blocks: { sock2: 'shirt0', shirt2: 'towel0', towel2: 'wash0', wash2: 'sock0' } },
  { name: '阁楼角落', scene: '阁楼角落 · 金色午后', capacity: 6, par: 12, theme: 'attic', categories: [
    { id: 'box', name: '收纳盒', icon: '箱', objects: [['箱', '纸箱'], ['具', '工具盒'], ['包', '旧行李箱']] },
    { id: 'clock', name: '钟表', icon: '钟', objects: [['闹', '闹钟'], ['表', '旧手表'], ['钟', '挂钟']] },
    { id: 'photo', name: '照片', icon: '框', objects: [['框', '相框'], ['机', '旧相机'], ['拍', '拍立得']] },
    { id: 'kite', name: '风筝', icon: '筝', objects: [['筝', '纸风筝'], ['球', '气球'], ['羽', '羽毛']] }
  ], blocks: { box2: 'clock0', clock2: 'photo0', photo2: 'kite0', kite2: 'box0' } }
];

const STORAGE_KEY = 'shelf-sprint-progress-v2';
const $ = (selector) => document.querySelector(selector);
const ui = {
  roomName: $('#room-name'), sceneLabel: $('#scene-label'), scene: $('#room-scene'),
  items: $('#items'), targets: $('#targets'), tray: $('#tray'), roomMap: $('#room-map'),
  roomProgress: $('#room-progress'), progressBar: $('#progress-bar'), basketCount: $('#basket-count'),
  trayCount: $('#tray-count'), moves: $('#moves'), best: $('#best'), notice: $('#notice'),
  modal: $('#modal'), modalArt: $('#modal-art'), modalKicker: $('#modal-kicker'),
  modalTitle: $('#modal-title'), modalCopy: $('#modal-copy'), primary: $('#modal-primary'),
  secondary: $('#modal-secondary'), undo: $('#undo'), restart: $('#restart')
};

const emptyProfile = () => ({ unlocked: 1, bestMoves: {}, bestStars: {} });
function readProfile() {
  try { return { ...emptyProfile(), ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }; }
  catch { return emptyProfile(); }
}
let profile = readProfile();
let levelIndex = 0;
let roomItems = [];
let trayItems = [];
let baskets = {};
let moves = 0;
let history = [];
let phase = 'ready';

function activeLevel() { return LEVELS[levelIndex]; }
function makeItems(level) {
  return level.categories.flatMap((category) => category.objects.map(([icon, label], index) => {
    const id = category.id + index;
    return { id, category: category.id, categoryName: category.name, icon, label, blockedBy: level.blocks[id] ? [level.blocks[id]] : [] };
  }));
}
function snapshot() {
  history.push({ roomItems: structuredClone(roomItems), trayItems: structuredClone(trayItems), baskets: { ...baskets }, moves });
  if (history.length > 40) history.shift();
}
function restoreLast() {
  const state = history.pop();
  if (!state) return false;
  ({ roomItems, trayItems, baskets, moves } = state);
  phase = 'playing';
  ui.notice.textContent = '撤销完成，重新看看遮挡顺序。';
  render();
  return true;
}
function saveProfile() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(profile)); } catch { /* Storage is optional. */ }
}
function isBlocked(item) { return item.blockedBy.some((id) => roomItems.some((other) => other.id === id)); }
function starCount() {
  if (moves <= activeLevel().par) return 3;
  if (moves <= activeLevel().par + 3) return 2;
  return 1;
}

function showModal(kind) {
  const level = activeLevel();
  ui.modal.hidden = false;
  ui.secondary.hidden = kind === 'ready';
  if (kind === 'ready') {
    ui.modalArt.textContent = '篮';
    ui.modalKicker.textContent = '第 ' + (levelIndex + 1) + ' 间 · ' + level.name;
    ui.modalTitle.textContent = '准备好开始了吗？';
    ui.modalCopy.textContent = '收齐三件同类物品即可放上货架。被挡住的物品暂时不能移动，托盘满了就要重新规划。';
    ui.primary.textContent = '开始整理';
    ui.secondary.textContent = '先看看房间';
  } else if (kind === 'won') {
    const stars = starCount();
    ui.modalArt.textContent = stars === 3 ? '净' : '好';
    ui.modalKicker.textContent = '房间恢复清爽';
    ui.modalTitle.textContent = level.name + '整理完成！';
    ui.modalCopy.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars) + '　用了 ' + moves + ' 步。新房间已经为你打开。';
    ui.primary.textContent = levelIndex < LEVELS.length - 1 ? '下一间房' : '再整理一次';
    ui.secondary.textContent = '重玩本关';
  } else {
    ui.modalArt.textContent = '篮';
    ui.modalKicker.textContent = '托盘暂时放满了';
    ui.modalTitle.textContent = '换个顺序再试试';
    ui.modalCopy.textContent = '撤销最近一次选择，或重新开始这间房。整理没有倒计时，慢慢观察遮挡关系就好。';
    ui.primary.textContent = '重新整理';
    ui.secondary.textContent = history.length ? '撤销一步' : '看看房间';
  }
}

function startLevel(index, startImmediately = false) {
  levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  roomItems = makeItems(activeLevel());
  trayItems = [];
  baskets = Object.fromEntries(activeLevel().categories.map((category) => [category.id, 0]));
  moves = 0;
  history = [];
  phase = startImmediately ? 'playing' : 'ready';
  render();
  if (startImmediately) {
    ui.modal.hidden = true;
    ui.notice.textContent = '先整理未被遮挡的物品；凑齐同类三件即可归架。';
  } else showModal('ready');
}

function chooseItem(id) {
  if (phase !== 'playing') return;
  const item = roomItems.find((candidate) => candidate.id === id);
  if (!item || isBlocked(item)) return;
  snapshot();
  roomItems = roomItems.filter((candidate) => candidate.id !== id);
  trayItems.push(item);
  moves += 1;
  const count = trayItems.filter((candidate) => candidate.category === item.category).length;
  if (count === 3) {
    trayItems = trayItems.filter((candidate) => candidate.category !== item.category);
    baskets[item.category] += 3;
    ui.notice.textContent = '收齐三件' + item.categoryName + '，已经整齐地放上货架！';
  } else {
    ui.notice.textContent = item.label + '放进托盘。' + item.categoryName + '还差 ' + (3 - count) + ' 件；继续留意被挡住的物品。';
  }
  if (Object.values(baskets).every((countForCategory) => countForCategory === 3)) {
    phase = 'won';
    const key = String(levelIndex + 1);
    profile.unlocked = Math.max(profile.unlocked, Math.min(LEVELS.length, levelIndex + 2));
    profile.bestMoves[key] = profile.bestMoves[key] ? Math.min(profile.bestMoves[key], moves) : moves;
    profile.bestStars[key] = Math.max(profile.bestStars[key] || 0, starCount());
    saveProfile();
    ui.notice.textContent = '房间已经收拾好了！';
  } else if (trayItems.length >= activeLevel().capacity) {
    phase = 'lost';
    ui.notice.textContent = '托盘满了。撤销一步，先整理出一组三件物品吧。';
  }
  render();
  if (phase === 'won') showModal('won');
  if (phase === 'lost') showModal('lost');
}

function returnItemToRoom(id) {
  if (phase !== 'playing') return;
  const index = trayItems.findIndex((item) => item.id === id);
  if (index < 0) return;
  snapshot();
  const [item] = trayItems.splice(index, 1);
  roomItems.push(item);
  moves += 1;
  ui.notice.textContent = item.label + '放回房间。它可能会再次挡住后面的物品。';
  render();
}

function renderMap() {
  ui.roomMap.replaceChildren();
  LEVELS.forEach((level, index) => {
    const button = document.createElement('button');
    const unlocked = index < profile.unlocked;
    button.type = 'button';
    button.className = 'room-tab' + (index === levelIndex ? ' is-current' : '') + (unlocked ? '' : ' is-locked');
    button.disabled = !unlocked;
    button.setAttribute('aria-current', index === levelIndex ? 'step' : 'false');
    button.textContent = unlocked ? String(index + 1).padStart(2, '0') + ' ' + level.name : String(index + 1).padStart(2, '0') + ' 未开放';
    const stars = profile.bestStars[String(index + 1)] || 0;
    if (stars) button.title = '最佳 ' + '★'.repeat(stars) + '☆'.repeat(3 - stars);
    button.addEventListener('click', () => { if (index !== levelIndex) startLevel(index); });
    ui.roomMap.append(button);
  });
}

function renderItems() {
  ui.items.replaceChildren();
  roomItems.forEach((item) => {
    const blocked = isBlocked(item);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'clutter-item' + (blocked ? ' is-covered' : '');
    button.dataset.category = item.category;
    button.disabled = blocked || phase !== 'playing';
    button.setAttribute('aria-label', blocked ? item.label + '，被其他物品挡住' : item.label + '，' + item.categoryName);
    button.title = blocked ? item.label + '被挡住，先移开前面的物品' : item.label + ' · ' + item.categoryName;
    button.innerHTML = '<span class="object-icon" aria-hidden="true">' + item.icon + '</span><span class="object-label">' + item.label + '</span>' + (blocked ? '<span class="covered-mark" aria-hidden="true">被挡</span>' : '<span class="pick-mark" aria-hidden="true">＋</span>');
    button.addEventListener('click', () => chooseItem(item.id));
    ui.items.append(button);
  });
}

function renderTargets() {
  ui.targets.replaceChildren();
  activeLevel().categories.forEach((category) => {
    const count = baskets[category.id] || 0;
    const target = document.createElement('div');
    target.className = 'target-row' + (count === 3 ? ' is-complete' : '');
    target.setAttribute('aria-label', category.name + ' ' + count + ' / 3');
    const dots = [0, 1, 2].map((index) => '<i class="' + (index < count ? 'is-filled' : '') + '">' + (index < count ? category.objects[index][0] : '·') + '</i>').join('');
    target.innerHTML = '<span class="target-icon" aria-hidden="true">' + category.icon + '</span><span class="target-name">' + category.name + '</span><span class="target-dots" aria-hidden="true">' + dots + '</span><strong>' + count + '/3</strong>';
    ui.targets.append(target);
  });
}

function renderTray() {
  ui.tray.replaceChildren();
  for (let index = 0; index < activeLevel().capacity; index += 1) {
    const item = trayItems[index];
    const slot = document.createElement(item ? 'button' : 'div');
    slot.className = 'tray-slot' + (item ? ' has-item' : ' is-empty');
    slot.setAttribute('role', 'listitem');
    if (item) {
      slot.type = 'button';
      slot.setAttribute('aria-label', item.label + '，点按放回房间');
      slot.title = '点按把' + item.label + '放回房间';
      slot.innerHTML = '<span>' + item.icon + '</span><small>' + item.categoryName + '</small>';
      slot.addEventListener('click', () => returnItemToRoom(item.id));
    } else {
      slot.setAttribute('aria-label', '空位');
      slot.innerHTML = '<span aria-hidden="true">＋</span>';
    }
    ui.tray.append(slot);
  }
}

function render() {
  const level = activeLevel();
  ui.roomName.textContent = level.name;
  ui.sceneLabel.textContent = level.scene;
  ui.scene.className = 'room-scene scene--' + level.theme;
  ui.basketCount.textContent = Object.values(baskets).filter((count) => count === 3).length + ' / ' + level.categories.length;
  ui.trayCount.textContent = trayItems.length + ' / ' + level.capacity;
  ui.moves.textContent = String(moves);
  ui.best.textContent = profile.bestMoves[String(levelIndex + 1)] || '—';
  const total = level.categories.length * 3;
  const sorted = Object.values(baskets).reduce((sum, count) => sum + count, 0);
  const percent = Math.round((sorted / total) * 100);
  ui.roomProgress.textContent = percent + '%';
  ui.progressBar.style.width = percent + '%';
  ui.undo.disabled = history.length === 0 || phase === 'ready';
  ui.restart.disabled = phase === 'ready';
  renderMap();
  renderItems();
  renderTargets();
  renderTray();
}

ui.primary.addEventListener('click', () => {
  if (phase === 'ready' || phase === 'lost') { startLevel(levelIndex, true); return; }
  if (phase === 'won' && levelIndex < LEVELS.length - 1) { startLevel(levelIndex + 1, true); return; }
  startLevel(levelIndex, true);
});
ui.secondary.addEventListener('click', () => {
  if (phase === 'won') { startLevel(levelIndex, true); return; }
  if (phase === 'lost' && history.length) { restoreLast(); ui.modal.hidden = true; return; }
  ui.modal.hidden = true;
});
ui.undo.addEventListener('click', () => { if (restoreLast()) ui.modal.hidden = true; });
ui.restart.addEventListener('click', () => startLevel(levelIndex, true));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !ui.modal.hidden && phase === 'ready') { ui.modal.hidden = true; return; }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (!ui.undo.disabled) { restoreLast(); ui.modal.hidden = true; }
  }
});

startLevel(0);
