const $ = (selector) => document.querySelector(selector);
const SAVE_KEY = 'cloud-counter-save-v2';
const buildings = [
  { id: 'gauge', icon: '🌧️', name: '雨量罐', description: '收集轻柔的细雨', baseCost: 15, rate: 0.2 },
  { id: 'mill', icon: '🌬️', name: '云风车', description: '把风能转成稳定水汽', baseCost: 80, rate: 1.5 },
  { id: 'lens', icon: '🔭', name: '风暴透镜', description: '聚拢远处的云层', baseCost: 450, rate: 10 },
  { id: 'harbor', icon: '🏝️', name: '云港浮岛', description: '让整片天空加入循环', baseCost: 2400, rate: 55 },
];
const milestones = [
  { at: 50, reward: 8, text: '第一朵云已经饱满' },
  { at: 250, reward: 22, text: '雨量记录刷新' },
  { at: 1000, reward: 60, text: '建立云层观测站' },
  { at: 5000, reward: 180, text: '发现高空水汽带' },
];
const createState = () => ({ drops: 0, cycleEarned: 0, lifetime: 0, sparks: 0, clickLevel: 0, productionLevel: 0, owned: { gauge: 0, mill: 0, lens: 0, harbor: 0 }, claimed: [], lastSeen: Date.now() });
let state = load();
let toastTimer = 0;

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createState();
    const saved = JSON.parse(raw);
    if (!saved || !Number.isFinite(saved.drops)) return createState();
    const next = { ...createState(), ...saved, owned: { ...createState().owned, ...saved.owned }, claimed: Array.isArray(saved.claimed) ? saved.claimed : [] };
    const awaySeconds = Math.min(8 * 60 * 60, Math.max(0, (Date.now() - Number(next.lastSeen || Date.now())) / 1000));
    const offline = Math.floor(getBaseRate(next) * 1.12 * awaySeconds);
    if (offline > 0) {
      next.drops += offline;
      next.cycleEarned += offline;
      next.lifetime += offline;
      setTimeout(() => showToast('离开期间，设备收集了 ' + format(offline) + ' 滴水。'), 300);
    }
    next.lastSeen = Date.now();
    return next;
  } catch {
    return createState();
  }
}
function save() {
  state.lastSeen = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { $('#notice').textContent = '浏览器无法保存进度；请检查存储空间设置。'; }
}
function format(number) {
  if (number >= 1e9) return (number / 1e9).toFixed(2) + 'B';
  if (number >= 1e6) return (number / 1e6).toFixed(2) + 'M';
  if (number >= 1e3) return (number / 1e3).toFixed(number >= 1e5 ? 0 : 1) + 'K';
  return Number(number).toFixed(number < 10 && number % 1 ? 1 : 0);
}
function getBaseRate(target) {
  return buildings.reduce((sum, item) => sum + item.rate * (target.owned[item.id] || 0), 0) * (1 + target.productionLevel * 0.5);
}
function getWeather() {
  const phase = Math.floor(Date.now() / 30000) % 4;
  return [
    { name: '晴朗', icon: '☀️', multiplier: 1 },
    { name: '海风', icon: '🌬️', multiplier: 1.25 },
    { name: '细雨', icon: '🌧️', multiplier: 1.5 },
    { name: '云隙光', icon: '🌤️', multiplier: 1.1 },
  ][phase];
}
function rate() { return getBaseRate(state) * getWeather().multiplier * (1 + state.sparks * 0.15); }
function addDrops(amount) {
  if (!(amount > 0)) return;
  state.drops += amount;
  state.cycleEarned += amount;
  state.lifetime += amount;
  milestones.forEach((milestone) => {
    if (state.cycleEarned >= milestone.at && !state.claimed.includes(milestone.at)) {
      state.claimed.push(milestone.at);
      state.drops += milestone.reward;
      state.cycleEarned += milestone.reward;
      state.lifetime += milestone.reward;
      $('#notice').textContent = milestone.text + '！奖励 ' + milestone.reward + ' 滴水。';
    }
  });
}
function render() {
  const weather = getWeather();
  $('#drops').textContent = format(state.drops);
  $('#rate').textContent = format(rate());
  $('#sparks').textContent = state.sparks;
  $('#lifetime').textContent = format(state.lifetime);
  $('#weather').textContent = weather.icon + ' ' + weather.name + ' · x' + weather.multiplier.toFixed(2).replace(/\.?0+$/, '');
  $('#cloud-label').textContent = '+' + format((1 + state.clickLevel) * (1 + state.sparks * 0.1)) + ' / 点击';
  const goal = Math.min(100, (state.cycleEarned / 250) * 100);
  $('#goal-bar').style.width = goal + '%';
  const nextMilestone = milestones.find((item) => !state.claimed.includes(item.at));
  $('#goal-text').textContent = format(state.cycleEarned) + ' / 250 · ' + (nextMilestone ? '下一里程碑 ' + nextMilestone.at.toLocaleString() : '本轮里程碑已完成');
  $('#click-upgrade').textContent = '升级云朵 · ' + format(30 * Math.pow(2, state.clickLevel));
  $('#click-upgrade').disabled = state.drops < 30 * Math.pow(2, state.clickLevel);
  renderBuildings();
  renderUpgrades();
}
function renderBuildings() {
  const root = $('#buildings');
  root.replaceChildren();
  buildings.forEach((item) => {
    const count = state.owned[item.id] || 0;
    const cost = Math.ceil(item.baseCost * Math.pow(1.17, count));
    const button = document.createElement('button');
    button.className = 'building';
    button.type = 'button';
    button.disabled = state.drops < cost;
    const left = document.createElement('span');
    const title = document.createElement('strong');
    const detail = document.createElement('small');
    const owned = document.createElement('small');
    title.textContent = item.icon + ' ' + item.name;
    detail.textContent = item.description + ' · +' + item.rate + ' / 秒';
    owned.className = 'owned';
    owned.textContent = '已建 ' + count + ' · 购买后约 ' + format(rate() + item.rate * getWeather().multiplier * (1 + state.sparks * 0.15)) + ' / 秒';
    left.append(title, detail);
    const price = document.createElement('b');
    price.textContent = format(cost) + ' 💧';
    button.append(left, price, owned);
    button.setAttribute('aria-label', item.name + '，价格 ' + cost + ' 水滴，当前拥有 ' + count);
    button.addEventListener('click', () => buyBuilding(item, cost));
    root.append(button);
  });
}
function renderUpgrades() {
  const root = $('#upgrades');
  root.replaceChildren();
  const clickCost = 30 * Math.pow(2, state.clickLevel);
  const click = makeUpgrade('☁️ 云朵蓄力 · +' + (1 + state.clickLevel) + ' 点击水滴', '点击产量升级 · ' + format(clickCost) + ' 滴', state.drops >= clickCost, () => {
    state.drops -= clickCost; state.clickLevel += 1;
    $('#notice').textContent = '云朵蓄力升级，下一次点击会多收水滴。';
  });
  const productionCost = 200 * Math.pow(2.7, state.productionLevel);
  const production = makeUpgrade('📡 湿度校准 · 全部设备 +50%', '永久提高自动产量 · ' + format(productionCost) + ' 滴', state.drops >= productionCost, () => {
    state.drops -= productionCost; state.productionLevel += 1;
    $('#notice').textContent = '湿度校准完成，所有设备的基础产量提高 50%。';
  });
  root.append(click, production);
}
function makeUpgrade(titleText, noteText, canBuy, action) {
  const button = document.createElement('button');
  button.className = 'upgrade';
  button.type = 'button';
  const title = document.createElement('strong');
  title.textContent = titleText;
  const detail = document.createElement('small');
  detail.textContent = noteText;
  detail.style.display = 'block';
  button.append(title, detail);
  button.disabled = !canBuy;
  button.addEventListener('click', () => { action(); save(); render(); });
  return button;
}
function buyBuilding(item, cost) {
  if (state.drops < cost) return;
  state.drops -= cost;
  state.owned[item.id] = (state.owned[item.id] || 0) + 1;
  $('#notice').textContent = item.name + '已经建好，预计产量增加 ' + item.rate + ' 滴 / 秒。';
  save(); render();
}
function showToast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 5000);
}
$('#cloud').addEventListener('click', () => {
  addDrops((1 + state.clickLevel) * (1 + state.sparks * 0.1));
  $('#notice').textContent = '一滴清凉的水落进收集罐。设备会继续自动工作。';
  save(); render();
});
$('#click-upgrade').addEventListener('click', () => {
  const cost = 30 * Math.pow(2, state.clickLevel);
  if (state.drops < cost) return;
  state.drops -= cost; state.clickLevel += 1;
  $('#notice').textContent = '云朵蓄力升级！现在每次点击会多收一滴。';
  save(); render();
});
$('#reset').addEventListener('click', () => {
  if (state.drops < 500) {
    $('#notice').textContent = '本轮需要先收集 500 滴水，才能把多余能量凝成永久星尘。';
    return;
  }
  const reward = Math.max(1, Math.floor(Math.sqrt(state.drops / 500)));
  if (!window.confirm('重新校准会清空本轮水滴、设备和研究等级。将获得 ' + reward + ' 颗永久星尘，继续吗？')) return;
  const lifetime = state.lifetime;
  const sparks = state.sparks + reward;
  state = createState();
  state.lifetime = lifetime;
  state.sparks = sparks;
  save(); render();
  $('#notice').textContent = '天空完成校准！永久星尘让点击和自动产量变得更高。';
});
let previous = Date.now();
setInterval(() => {
  const now = Date.now();
  const seconds = Math.min(2, (now - previous) / 1000);
  previous = now;
  const amount = rate() * seconds;
  addDrops(amount);
  save();
  render();
}, 1000);
save();
render();
