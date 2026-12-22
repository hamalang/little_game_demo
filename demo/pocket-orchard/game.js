const SAVE_KEY = 'pocket-orchard-save-v2';
const MAX_ENERGY = 8;
const DAYS_PER_SEASON = 5;
const PLOT_COUNT = 12;
const seasons = [
  { name: '春季', note: '柔和的日光适合萝卜与麦苗生长。' },
  { name: '夏季', note: '夏日番茄成熟快，留意今日的订单。' },
  { name: '秋季', note: '南瓜和浆果为换季前的农场添点颜色。' },
  { name: '冬季', note: '冬麦耐寒，提前为下一个春天备货。' }
];
const crops = {
  turnip: { name: '脆甜萝卜', icon: '🥕', product: 'turnip', days: 1, seedCost: 3, season: 0, unlock: 1, yield: 2 },
  wheat: { name: '金穗麦', icon: '🌾', product: 'wheat', days: 1, seedCost: 2, season: -1, unlock: 1, yield: 2 },
  berry: { name: '晨露莓', icon: '🍓', product: 'berry', days: 2, seedCost: 5, season: 0, unlock: 2, yield: 2 },
  tomato: { name: '暖阳番茄', icon: '🍅', product: 'tomato', days: 2, seedCost: 5, season: 1, unlock: 2, yield: 2 },
  pumpkin: { name: '秋灯南瓜', icon: '🎃', product: 'pumpkin', days: 3, seedCost: 7, season: 2, unlock: 2, yield: 2 },
  cranberry: { name: '红宝浆果', icon: '🫐', product: 'cranberry', days: 2, seedCost: 6, season: 2, unlock: 3, yield: 2 },
  winterWheat: { name: '雪地麦', icon: '🌱', product: 'winterWheat', days: 2, seedCost: 4, season: 3, unlock: 2, yield: 2 }
};
const seasonCrop = ['berry', 'tomato', 'pumpkin', 'winterWheat'];
const productNames = { turnip: '脆甜萝卜', wheat: '金穗麦', berry: '晨露莓', tomato: '暖阳番茄', pumpkin: '秋灯南瓜', cranberry: '红宝浆果', winterWheat: '雪地麦', flour: '细磨面粉' };
const $ = (selector) => document.querySelector(selector);
const freshState = () => ({
  day: 1, season: 0, year: 1, energy: MAX_ENERGY, coins: 40, xp: 0, deliveries: 0,
  unlockedPlots: 6, selectedCrop: 'turnip', selectedPlot: null, expanded: false,
  seeds: { turnip: 4, wheat: 4, berry: 0, tomato: 0, pumpkin: 0, cranberry: 0, winterWheat: 0 },
  inventory: { turnip: 0, wheat: 0, berry: 0, tomato: 0, pumpkin: 0, cranberry: 0, winterWheat: 0, flour: 0 },
  plots: Array(PLOT_COUNT).fill(null), millJob: 0, bestDeliveries: 0
});
function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!stored || !Array.isArray(stored.plots) || stored.plots.length !== PLOT_COUNT) return freshState();
    const base = freshState();
    return { ...base, ...stored, seeds: { ...base.seeds, ...stored.seeds }, inventory: { ...base.inventory, ...stored.inventory }, plots: stored.plots };
  } catch { return freshState(); }
}
let state = loadState();
let noticeTimer;
function level() { return 1 + Math.floor(state.xp / 45); }
function currentSeasonCrop() { return seasonCrop[state.season]; }
function setNotice(message, kind = '') {
  const node = $('#notice');
  node.textContent = message;
  node.dataset.kind = kind;
  clearTimeout(noticeTimer);
  if (kind) noticeTimer = setTimeout(() => { node.dataset.kind = ''; }, 2400);
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
  catch { setNotice('浏览器未允许本地保存；当前页面关闭后进度可能丢失。', 'warn'); }
}
function orderFor() {
  if (state.deliveries === 0) return { title: '邻居家的第一篮', requirements: { turnip: 2, wheat: 1 }, coins: 34, xp: 25 };
  if (state.deliveries === 1) return { title: '面包师的麦穗单', requirements: { wheat: 3 }, coins: 32, xp: 25 };
  if (state.deliveries === 2) {
    const key = currentSeasonCrop();
    return { title: productNames[key] + '季节礼篮', requirements: { [key]: 2, wheat: 1 }, coins: 48, xp: 34 };
  }
  if (state.deliveries === 3) return { title: '镇上面包房补货', requirements: { flour: 1 }, coins: 58, xp: 38 };
  const key = currentSeasonCrop();
  const bonus = state.deliveries >= 5 ? state.deliveries % 3 : 0;
  return { title: productNames[key] + '丰收礼篮', requirements: { [key]: 2 + bonus }, coins: 48 + bonus * 12, xp: 34 + bonus * 8 };
}
function canPlant(key) {
  const crop = crops[key];
  return crop && level() >= crop.unlock && (crop.season === -1 || crop.season === state.season);
}
function cropRows() {
  const rows = $('#crop-list');
  rows.replaceChildren();
  Object.entries(crops).forEach(([key, crop]) => {
    if (crop.unlock > level() && crop.season !== state.season) return;
    const available = canPlant(key);
    const wrapper = document.createElement('div');
    wrapper.className = 'crop-row';
    wrapper.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;';
    const choose = document.createElement('button');
    choose.className = 'crop-choice';
    choose.type = 'button';
    choose.setAttribute('aria-pressed', String(state.selectedCrop === key));
    choose.disabled = !available;
    choose.innerHTML = '<span class="crop-name"><b aria-hidden="true">' + crop.icon + '</b><span>' + crop.name + '</span></span><span class="crop-meta">' + state.seeds[key] + ' 包<br>' + crop.days + ' 天 · ' + crop.yield + ' 份</span>';
    choose.addEventListener('click', () => { state.selectedCrop = key; state.selectedPlot = null; setNotice('已选' + crop.name + '。点击一块空地播种。'); render(); });
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'secondary';
    buy.style.cssText = 'padding:7px 9px;font-size:.75rem;box-shadow:2px 2px 0 #889874;';
    buy.textContent = '买种子 ' + (crop.seedCost * 3) + '¤';
    buy.disabled = !available || state.coins < crop.seedCost * 3;
    buy.setAttribute('aria-label', '购买三包' + crop.name + '种子，花费' + (crop.seedCost * 3) + '金币');
    buy.addEventListener('click', () => {
      if (!available || state.coins < crop.seedCost * 3) return;
      state.coins -= crop.seedCost * 3;
      state.seeds[key] += 3;
      state.selectedCrop = key;
      setNotice('买下三包' + crop.name + '种子。', 'good');
      render();
    });
    wrapper.append(choose, buy);
    rows.append(wrapper);
  });
}
function renderPlots() {
  const root = $('#plot-grid');
  root.replaceChildren();
  state.plots.forEach((plot, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'plot';
    button.dataset.selected = String(state.selectedPlot === index);
    button.setAttribute('aria-label', '田块 ' + (index + 1));
    if (index >= state.unlockedPlots) {
      button.classList.add('locked');
      button.disabled = true;
      button.innerHTML = '<span class="plot-id">' + (index + 1) + '</span><span class="crop-icon" aria-hidden="true">🔒</span><small>待扩建</small>';
    } else if (!plot) {
      button.innerHTML = '<span class="plot-id">' + (index + 1) + '</span><span class="crop-icon" aria-hidden="true">＋</span><small>空地</small>';
      button.addEventListener('click', () => plant(index));
    } else {
      const crop = crops[plot.crop];
      button.innerHTML = '<span class="plot-id">' + (index + 1) + '</span><span class="crop-icon" aria-hidden="true">' + (plot.daysLeft <= 0 ? '✨' : crop.icon) + '</span><small>' + (plot.daysLeft <= 0 ? '可以收获' : crop.name + ' · ' + plot.daysLeft + ' 天') + '</small>';
      if (plot.daysLeft <= 0) button.classList.add('ready');
      button.addEventListener('click', () => {
        state.selectedPlot = index;
        if (plot.daysLeft <= 0) harvest(index);
        else { setNotice(crop.name + '还需 ' + plot.daysLeft + ' 天；可以浇水加速。'); render(); }
      });
    }
    root.append(button);
  });
}
function renderOrder() {
  const order = orderFor();
  $('#order-title').innerHTML = '<strong>' + order.title + '</strong> · 镇上居民正在等候';
  const root = $('#order-rows');
  root.replaceChildren();
  Object.entries(order.requirements).forEach(([key, amount]) => {
    const item = document.createElement('span');
    item.textContent = productNames[key] + ' ' + (state.inventory[key] || 0) + ' / ' + amount;
    item.style.color = (state.inventory[key] || 0) >= amount ? '#2e7439' : '#a54e30';
    root.append(item);
  });
  $('#order-reward').textContent = '报酬：' + order.coins + ' 金币 · ' + order.xp + ' 声望';
  const ready = Object.entries(order.requirements).every(([key, amount]) => (state.inventory[key] || 0) >= amount);
  $('#deliver').disabled = !ready;
  $('#mill').disabled = level() < 2 || state.millJob > 0 || state.inventory.wheat < 2;
  $('#mill').textContent = state.millJob > 0 ? '磨坊加工中 · ' + state.millJob + ' 天' : '磨坊加工 · 2 麦穗';
  $('#mill-note').textContent = level() < 2 ? '完成两份订单后升级声望，磨坊就会开放。' : state.millJob > 0 ? '结束今天，面粉就会送到仓库。' : '磨坊把两份麦穗磨成一份面粉，面粉订单需要它。';
}
function renderInventory() {
  const root = $('#inventory');
  root.replaceChildren();
  Object.entries(productNames).forEach(([key, name]) => {
    const row = document.createElement('span');
    row.innerHTML = '<span>' + name + '</span><b>' + (state.inventory[key] || 0) + '</b>';
    root.append(row);
  });
}
function render() {
  const season = seasons[state.season];
  $('#coins').textContent = state.coins;
  $('#energy').textContent = state.energy + ' / ' + MAX_ENERGY;
  $('#level').textContent = level() + ' · ' + state.xp + ' 声望';
  $('#deliveries').textContent = state.deliveries;
  $('#season-name').textContent = season.name + ' · 第 ' + state.day + ' 天';
  $('#season-note').textContent = '第 ' + state.year + ' 年 · ' + season.note;
  $('#season-progress-label').textContent = '本季 ' + state.day + ' / ' + DAYS_PER_SEASON + ' 天';
  $('#season-progress').style.width = (state.day / DAYS_PER_SEASON * 100) + '%';
  $('#water').disabled = state.selectedPlot === null || state.energy < 2 || !state.plots[state.selectedPlot] || state.plots[state.selectedPlot].daysLeft <= 0 || state.plots[state.selectedPlot].watered;
  $('#expand-field').disabled = state.expanded || state.coins < 75;
  $('#expand-field').textContent = state.expanded ? '田地已扩建 · 12 块' : '扩建田地 · 75 金币';
  $('#field-note').textContent = state.expanded ? '农场共有 12 块可用田地。' : '已开放 ' + state.unlockedPlots + ' / ' + PLOT_COUNT + ' 块；扩建后可同时安排更多作物。';
  $('#goal').textContent = state.deliveries < 5 ? '农场目标：交付 ' + state.deliveries + ' / 5 份订单，恢复果园小镇。最高纪录 ' + state.bestDeliveries + ' 份。' : '果园小镇已恢复！继续接单、换季种植并扩建农田。最高纪录 ' + state.bestDeliveries + ' 份。';
  if (state.deliveries >= 5) { $('#win-banner').textContent = '果园小镇恢复完成！订单会继续更新，农场仍然开放。'; $('#win-banner').classList.add('show'); }
  else $('#win-banner').classList.remove('show');
  cropRows();
  renderPlots();
  renderOrder();
  renderInventory();
  save();
}
function plant(index) {
  const key = state.selectedCrop;
  const crop = crops[key];
  if (index >= state.unlockedPlots || state.plots[index]) return;
  if (!canPlant(key)) { setNotice('这类作物暂时不能在本季种植。', 'warn'); return; }
  if (state.energy < 1) { setNotice('今天的精力用完了，结束今天后就能休息恢复。', 'warn'); return; }
  if (state.seeds[key] < 1) { setNotice('没有' + crop.name + '种子了，可以在种子栏购买。', 'warn'); return; }
  state.seeds[key]--;
  state.energy--;
  state.plots[index] = { crop: key, daysLeft: crop.days, watered: false };
  state.selectedPlot = index;
  setNotice('播下' + crop.name + '。它需要 ' + crop.days + ' 天，结束今天后会继续生长。', 'good');
  render();
}
function harvest(index) {
  const plot = state.plots[index];
  if (!plot || plot.daysLeft > 0) return;
  if (state.energy < 1) { setNotice('今天的精力用完了，睡一觉后再收获。', 'warn'); return; }
  const crop = crops[plot.crop];
  state.inventory[crop.product] += crop.yield;
  state.energy--;
  state.plots[index] = null;
  state.selectedPlot = null;
  setNotice('收获 ' + crop.yield + ' 份' + crop.name + '，已经放进仓库。', 'good');
  render();
}
function waterSelected() {
  const index = state.selectedPlot;
  const plot = index === null ? null : state.plots[index];
  if (index === null || !plot || plot.daysLeft <= 0 || plot.watered) return;
  if (state.energy < 2) { setNotice('浇水需要 2 点精力。', 'warn'); return; }
  plot.daysLeft = Math.max(0, plot.daysLeft - 1);
  plot.watered = true;
  state.energy -= 2;
  setNotice(plot.daysLeft === 0 ? crops[plot.crop].name + '已经成熟，可以现在收获。' : '浇水完成，' + crops[plot.crop].name + '的生长时间减少一天。', 'good');
  render();
}
function deliverOrder() {
  const order = orderFor();
  if (!Object.entries(order.requirements).every(([key, amount]) => (state.inventory[key] || 0) >= amount)) return;
  Object.entries(order.requirements).forEach(([key, amount]) => { state.inventory[key] -= amount; });
  const wasLevel = level();
  state.coins += order.coins;
  state.xp += order.xp;
  state.deliveries++;
  state.bestDeliveries = Math.max(state.bestDeliveries, state.deliveries);
  if (level() > wasLevel) setNotice('订单已交付！声望升到 ' + level() + ' 级，季节作物与磨坊现已开放。', 'good');
  else setNotice('订单已交付，获得 ' + order.coins + ' 金币和 ' + order.xp + ' 声望。', 'good');
  render();
}
function startMill() {
  if (level() < 2 || state.millJob > 0 || state.inventory.wheat < 2) return;
  if (state.energy < 2) { setNotice('磨坊工作需要 2 点精力。', 'warn'); return; }
  state.inventory.wheat -= 2;
  state.millJob = 1;
  state.energy -= 2;
  setNotice('磨坊开始加工。结束今天后，面粉会放进仓库。', 'good');
  render();
}
function endDay() {
  state.plots.forEach((plot) => {
    if (!plot) return;
    plot.daysLeft = Math.max(0, plot.daysLeft - 1);
    plot.watered = false;
  });
  let milled = false;
  if (state.millJob > 0) { state.millJob--; if (state.millJob === 0) { state.inventory.flour++; milled = true; } }
  const previousSeason = state.season;
  if (state.day === DAYS_PER_SEASON) {
    state.day = 1;
    state.season++;
    if (state.season >= seasons.length) { state.season = 0; state.year++; }
  } else state.day++;
  state.energy = MAX_ENERGY;
  state.selectedPlot = null;
  if (milled) setNotice('夜间磨坊完工，仓库增加一袋细磨面粉。', 'good');
  else if (state.season !== previousSeason) setNotice(seasons[state.season].name + '到了，看看本季适合种什么。');
  else setNotice('新的一天开始，精力已恢复；田里的作物又长大一天。');
  render();
}
function expandField() {
  if (state.expanded || state.coins < 75) return;
  state.coins -= 75;
  state.expanded = true;
  state.unlockedPlots = PLOT_COUNT;
  setNotice('田地扩建完成！现在可以同时照料 12 块田。', 'good');
  render();
}
function resetGame() {
  if (!window.confirm('重新开始会清除本地保存的果园进度，确定吗？')) return;
  state = freshState();
  try { localStorage.removeItem(SAVE_KEY); } catch { /* private browsing may restrict storage */ }
  setNotice('新的果园开始啦。选择作物，再点空地播种。');
  render();
}
$('#water').addEventListener('click', waterSelected);
$('#deliver').addEventListener('click', deliverOrder);
$('#mill').addEventListener('click', startMill);
$('#sleep').addEventListener('click', endDay);
$('#expand-field').addEventListener('click', expandField);
$('#reset').addEventListener('click', resetGame);
document.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.key === 'Enter') { event.preventDefault(); endDay(); }
  if (event.key === 'Escape') { state.selectedPlot = null; setNotice('已取消田块选择。'); render(); }
  if (event.key === '1') { state.selectedCrop = 'wheat'; render(); setNotice('快捷键已选择金穗麦。'); }
  if (event.key === '2') { state.selectedCrop = 'turnip'; render(); setNotice('快捷键已选择脆甜萝卜。'); }
  if (event.key === '3' && level() >= 2) { state.selectedCrop = currentSeasonCrop(); render(); setNotice('快捷键已选择' + productNames[currentSeasonCrop()] + '。'); }
});
render();
