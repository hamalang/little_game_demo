const $ = (selector) => document.querySelector(selector);
const SAVE_KEY = 'lighthouse-ledger-save-v2';
const tools = [
  { id: 'scope', name: '🔍 放大镜' }, { id: 'driver', name: '🪛 螺丝刀' },
  { id: 'brush', name: '🧹 软毛刷' }, { id: 'iron', name: '⚡ 焊接笔' },
  { id: 'wrench', name: '🔧 扳手' }, { id: 'meter', name: '📟 测试仪' },
];
const devices = [
  { name: '海风收音机', icon: '📻', customer: '灯塔守望员', part: '保险丝', replaceTool: 'iron', reward: 18 },
  { name: '口袋游戏机', icon: '🎮', customer: '码头邮差', part: '屏幕排线', replaceTool: 'driver', reward: 22 },
  { name: '露营手电筒', icon: '🔦', customer: '夜航船长', part: '电池弹簧', replaceTool: 'wrench', reward: 16 },
  { name: '唱片播放器', icon: '📀', customer: '旧书店老板', part: '传动皮带', replaceTool: 'driver', reward: 24 },
];
const themes = [
  { id: 'sea', name: '海玻璃', color: 'linear-gradient(145deg,#c7dfdb,#eff6e8)' },
  { id: 'sun', name: '日落木', color: 'linear-gradient(145deg,#d9ad82,#f6d5ac)' },
  { id: 'night', name: '夜航蓝', color: 'linear-gradient(145deg,#879eb2,#d5e0e8)' },
];
const defaultState = () => ({ coins: 26, parts: 3, jobs: 0, day: 1, level: 1, theme: 'sea', themeUnlocked: false, serial: 0, orders: [] });
let state = load();
let activeId = null;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved && Number.isFinite(saved.coins) && Array.isArray(saved.orders)) return { ...defaultState(), ...saved };
  } catch { /* Start a clean studio if saved data is unavailable. */ }
  return defaultState();
}
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
function newOrder() {
  const device = devices[Math.floor(Math.random() * devices.length)];
  state.serial += 1;
  return {
    id: 'job-' + state.serial, device: device.name, icon: device.icon, customer: device.customer, part: device.part,
    replaceTool: device.replaceTool, reward: device.reward + (state.day - 1) * 3, progress: 0, mistakes: 0, toolSelected: false, actionProgress: 0,
    steps: [
      { name: '检查故障', tool: 'scope', prompt: '先听一听并检查' + device.name + '的外观。', actions: ['定位故障接点'] },
      { name: '拆开外壳', tool: 'driver', prompt: '沿着螺丝槽慢慢拆开后盖。', actions: ['卸下左侧螺丝', '卸下右侧螺丝'] },
      { name: '清理灰尘', tool: 'brush', prompt: '清除积尘，露出内部零件。', actions: ['刷去表面灰尘', '清理接点缝隙'] },
      { name: '更换' + device.part, tool: device.replaceTool, prompt: '找到损坏位置，换上新的' + device.part + '。', actions: ['取出损坏部件', '装入新的' + device.part], replace: true },
      { name: '通电测试', tool: 'meter', prompt: '连接测试仪，确认设备恢复工作。', actions: ['接通电源', '运行安全测试'] },
    ],
  };
}
function replenish() { while (state.orders.length < 3) state.orders.push(newOrder()); }
function currentOrder() { return state.orders.find((order) => order.id === activeId) || null; }
function toolName(id) { return tools.find((tool) => tool.id === id)?.name || '工具'; }

function render() {
  replenish();
  $('#coins').textContent = state.coins;
  $('#parts').textContent = state.parts;
  $('#jobs').textContent = state.jobs + ' / 6 · 第 ' + state.day + ' 天';
  $('#upgrade').textContent = state.level >= 3 ? '工作台已满级' : '升级工作台 · ' + (state.level * 40);
  $('#upgrade').disabled = state.level >= 3 || state.coins < state.level * 40;
  const order = currentOrder();
  renderOrders();
  renderThemes();
  const device = $('#device');
  const theme = themes.find((item) => item.id === state.theme) || themes[0];
  device.style.background = theme.color;
  if (!order) {
    $('#device-label').textContent = '等待订单';
    device.dataset.stage = '0';
    device.firstChild.textContent = '🧰';
    $('#task-title').textContent = '从右侧挑选一张委托';
    $('#task-hint').textContent = '每一步都有对应工具。选错工具不会消耗材料。';
    $('#progress').style.width = '0%';
    $('#steps').replaceChildren();
    renderTools(null);
    renderActions(null, false);
    return;
  }
  const complete = order.progress >= order.steps.length;
  const step = order.steps[order.progress];
  device.dataset.stage = String(Math.min(order.progress, 4));
  device.firstChild.textContent = complete ? '✨' : order.icon;
  $('#device-label').textContent = complete ? '修复完成' : order.customer;
  $('#task-title').textContent = complete ? '这台设备已经修好' : '步骤 ' + (order.progress + 1) + '：' + step.name;
  $('#task-hint').textContent = complete ? '点击顾客委托结算这份工作。' : step.prompt + (order.mistakes ? '（失误 ' + order.mistakes + '/3）' : '');
  $('#progress').style.width = Math.round((order.progress / order.steps.length) * 100) + '%';
  $('#steps').replaceChildren(...order.steps.map((item, index) => {
    const el = document.createElement('div');
    el.className = 'step' + (index < order.progress ? ' done' : '') + (index === order.progress && !complete ? ' current' : '');
    el.textContent = (index < order.progress ? '✓ ' : '') + item.name;
    return el;
  }));
  renderTools(order);
  renderActions(order, complete);
  if (complete) $('#notice').textContent = order.customer + '等着取走修好的' + order.device + '，再次点击这张委托即可结算。';
}

function renderOrders() {
  const root = $('#orders');
  root.replaceChildren();
  state.orders.forEach((order) => {
    const button = document.createElement('button');
    button.className = 'order';
    button.type = 'button';
    button.setAttribute('aria-current', String(order.id === activeId));
    const label = order.progress >= order.steps.length ? '待结算' : order.progress + '/' + order.steps.length + ' 步';
    const description = document.createElement('span');
    const title = document.createElement('strong');
    const detail = document.createElement('small');
    title.textContent = order.icon + ' ' + order.device;
    detail.textContent = order.customer + ' · ' + label;
    description.append(title, detail);
    const reward = document.createElement('b');
    reward.textContent = '+' + order.reward + '🪙';
    button.append(description, reward);
    button.addEventListener('click', () => selectOrder(order.id));
    root.append(button);
  });
}
function renderTools(order) {
  const root = $('#tools');
  root.replaceChildren();
  tools.forEach((tool) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tool.name;
    button.disabled = !order || order.progress >= order.steps.length || order.toolSelected;
    button.setAttribute('data-selected', String(Boolean(order && order.toolSelected && order.steps[order.progress]?.tool === tool.id)));
    button.addEventListener('click', () => useTool(tool.id));
    root.append(button);
  });
  const restock = document.createElement('button');
  restock.className = 'small-btn';
  restock.type = 'button';
  restock.textContent = '📦 进零件（10🪙）';
  restock.disabled = state.coins < 10;
  restock.addEventListener('click', () => {
    if (state.coins < 10) return;
    state.coins -= 10; state.parts += 2;
    $('#notice').textContent = '新零件到了：库存增加 2 件。';
    save(); render();
  });
  root.append(restock);
}
function renderActions(order, complete) {
  const root = $('#repair-actions');
  root.replaceChildren();
  const hint = $('#action-hint');
  if (!order || complete) {
    hint.textContent = order ? '动作全部完成，点击右侧订单交付。' : '接单后在这里操作工具和设备。';
    return;
  }
  const step = order.steps[order.progress];
  if (!order.toolSelected) {
    hint.textContent = '先选工具：' + toolName(step.tool) + '。';
    return;
  }
  hint.textContent = '台面动作 ' + (order.actionProgress + 1) + ' / ' + step.actions.length + '：完成每个动作后才进入下一步。';
  step.actions.forEach((label, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = (index < order.actionProgress ? '✓ ' : '') + label;
    button.disabled = index !== order.actionProgress;
    button.setAttribute('data-done', String(index < order.actionProgress));
    button.addEventListener('click', () => performAction(index));
    root.append(button);
  });
}
function renderThemes() {
  const root = $('#themes');
  root.replaceChildren();
  if (!state.themeUnlocked) { root.textContent = '先完成两份委托'; return; }
  themes.forEach((theme) => {
    const button = document.createElement('button');
    button.className = 'theme-swatch';
    button.type = 'button';
    button.style.background = theme.color;
    button.title = '布置：' + theme.name;
    button.setAttribute('aria-label', '布置：' + theme.name);
    button.setAttribute('aria-pressed', String(theme.id === state.theme));
    button.addEventListener('click', () => { state.theme = theme.id; save(); render(); });
    root.append(button);
  });
}
function selectOrder(id) {
  const order = state.orders.find((item) => item.id === id);
  if (!order) return;
  if (order.progress >= order.steps.length) { finishOrder(order); return; }
  activeId = id;
  $('#notice').textContent = order.customer + '把' + order.device + '交到台上。请选择匹配的工具完成每一步。';
  save(); render();
}
function useTool(toolId) {
  const order = currentOrder();
  if (!order || order.progress >= order.steps.length) return;
  const step = order.steps[order.progress];
  if (toolId !== step.tool) {
    order.mistakes += 1;
    if (order.mistakes >= 3) {
      order.progress = 0; order.mistakes = 0; order.toolSelected = false; order.actionProgress = 0;
      $('#result-emoji').textContent = '🧩';
      $('#result-title').textContent = '这单需要重新检查';
      $('#result-copy').textContent = '工具顺序弄乱了。设备没有损坏，整理一下思路后可以从第一步再试。';
      $('#notice').textContent = '维修步骤已重置，再试一次吧。';
      showResult();
    } else {
      $('#notice').textContent = '这一步用不上' + toolName(toolId) + '。看一下当前提示，再选合适的工具（失误 ' + order.mistakes + '/3）。';
    }
    save(); render(); return;
  }
  if (step.replace && state.parts < 1) {
    $('#notice').textContent = '缺少' + order.part + '。先花 10 枚零钱进两件零件。';
    return;
  }
  order.toolSelected = true;
  order.actionProgress = 0;
  $('#notice').textContent = toolName(toolId) + '已选好。接着按顺序操作维修台。';
  save(); render();
}
function performAction(index) {
  const order = currentOrder();
  if (!order || !order.toolSelected) return;
  const step = order.steps[order.progress];
  if (index !== order.actionProgress) return;
  if (step.replace && index === 1 && state.parts < 1) {
    $('#notice').textContent = '缺少' + order.part + '。先花 10 枚零钱进两件零件。';
    return;
  }
  if (step.replace && index === 1) state.parts -= 1;
  order.actionProgress += 1;
  if (order.actionProgress >= step.actions.length) {
    order.progress += 1;
    order.actionProgress = 0;
    order.toolSelected = false;
  }
  const next = order.steps[order.progress];
  $('#notice').textContent = next ? step.actions[index] + '完成。' + (order.toolSelected ? '继续完成本步骤剩余动作。' : next.prompt) : '设备恢复正常，通知顾客来取件。';
  order.mistakes = 0;
  save(); render();
}
function finishOrder(order) {
  state.orders = state.orders.filter((item) => item.id !== order.id);
  state.coins += order.reward + (state.level - 1) * 5;
  state.parts += 1;
  state.jobs += 1;
  if (state.jobs >= 2) state.themeUnlocked = true;
  const dayComplete = state.jobs >= 6;
  if (dayComplete) { state.jobs = 0; state.day += 1; }
  activeId = null;
  $('#result-emoji').textContent = '✨';
  $('#result-title').textContent = dayComplete ? '今日营业目标完成！' : '委托完成';
  $('#result-copy').textContent = '修好了' + order.device + '，获得 ' + (order.reward + (state.level - 1) * 5) + ' 枚零钱和 1 件备用零件。' + (dayComplete ? '新的一天开始了，顾客队列已经更新。' : '今天的工作室目标：' + state.jobs + ' / 6。');
  $('#notice').textContent = dayComplete ? '工作室今日营业结束，明天会有新顾客。' : '完成 ' + state.jobs + ' / 6 份今日委托，工作室正在慢慢恢复人气。';
  save(); render(); showResult();
}
function showResult() { $('#result').hidden = false; $('#result-close').focus(); }
function hideResult() { $('#result').hidden = true; $('#upgrade').focus(); }
$('#result-close').addEventListener('click', hideResult);
$('#result').addEventListener('click', (event) => { if (event.target === $('#result')) hideResult(); });
$('#upgrade').addEventListener('click', () => {
  const cost = state.level * 40;
  if (state.level >= 3 || state.coins < cost) return;
  state.coins -= cost; state.level += 1;
  $('#notice').textContent = '工作台升级到 ' + state.level + ' 级，每份委托额外奖励 5 枚零钱。';
  save(); render();
});
$('#reset').addEventListener('click', () => {
  if (!window.confirm('清空工作室进度并重新开始吗？')) return;
  state = defaultState(); activeId = null; save(); render();
  $('#notice').textContent = '工作室已整理好。接下第一份委托开始营业吧。';
});
render();
