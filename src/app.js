const MARKET_NAMES = { ios: 'App Store', google: 'Google Play', steam: 'Steam' };
const MARKET_ORDER = { ios: 0, google: 1, steam: 2 };
const state = { market: 'all', date: 'all', genre: 'all', query: '', catalog: null, compareIds: [], compareNotice: '' };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}
function arr(value) { return Array.isArray(value) ? value : []; }
function text(value, fallback = '') { return typeof value === 'string' && value.trim() ? value.trim() : fallback; }
function url(value) {
  try {
    const parsed = new URL(value, location.href);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : '';
  } catch { return ''; }
}
function dateLabel(value) {
  if (!value) return '日期未记录';
  const parsed = new Date(String(value).slice(0, 10) + 'T00:00:00Z');
  return Number.isNaN(parsed.valueOf()) ? String(value) : new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).format(parsed);
}
async function loadJson(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(path + ': HTTP ' + response.status);
  return response.json();
}

function renderTopline() {
  const games = arr(state.catalog.games);
  const markets = arr(state.catalog.markets);
  const genres = Array.from(new Set(games.map((game) => game.genre).filter(Boolean))).sort();
  $('#snapshot-date').textContent = dateLabel(state.catalog.snapshotDate);
  $('#snapshot-stamp').textContent = String(state.catalog.snapshotDate || '').replaceAll('-', '.');
  $('#scope-count').innerHTML = '';
  $('#scope-count').append(document.createTextNode(String(games.length) + ' '));
  const suffix = el('i', '', 'GAMES');
  $('#scope-count').append(suffix);
  $('#all-count').textContent = String(games.length);
  $('#genre-count').textContent = String(genres.length).padStart(2, '0');
  $('#edition-label').textContent = 'EDITION ' + String(arr(state.catalog.editions).length || 1).padStart(3, '0');
  const counts = Object.fromEntries(markets.map((market) => [market.id, games.filter((game) => game.market === market.id).length]));
  $$('.tab[data-market]').forEach((tab) => {
    const market = tab.dataset.market;
    const span = $('span', tab);
    if (span) span.textContent = String(market === 'all' ? games.length : counts[market] || 0).padStart(2, '0');
  });
  const dateSelect = $('#chart-date-filter');
  const dates = Array.from(new Set(games.map((game) => game.snapshotDate).filter(Boolean))).sort().reverse();
  dateSelect.replaceChildren(new Option('全部日期', 'all'));
  dates.forEach((date) => dateSelect.append(new Option(dateLabel(date), date)));
  const filters = $('#genre-filters');
  filters.replaceChildren();
  ['全部玩法', ...genres].forEach((genre, index) => {
    const button = el('button', 'genre-chip' + (index === 0 ? ' active' : ''), genre);
    button.type = 'button';
    button.dataset.genre = index === 0 ? 'all' : genre;
    button.addEventListener('click', () => {
      state.genre = button.dataset.genre;
      $$('.genre-chip', filters).forEach((item) => item.classList.toggle('active', item === button));
      renderGames();
    });
    filters.append(button);
  });
}

function visibleGames() {
  const query = state.query.toLocaleLowerCase();
  return arr(state.catalog.games).filter((game) => {
    if (state.market !== 'all' && game.market !== state.market) return false;
    if (state.date !== 'all' && game.snapshotDate !== state.date) return false;
    if (state.genre !== 'all' && game.genre !== state.genre) return false;
    if (!query) return true;
    return [game.title, game.developer, game.genre, game.subgenre, game.summary].some((part) => String(part || '').toLocaleLowerCase().includes(query));
  }).sort((a, b) => MARKET_ORDER[a.market] - MARKET_ORDER[b.market] || Number(a.rank) - Number(b.rank));
}

function cardImage(game) {
  const wrapper = el('div', 'card-image');
  const imageUrl = url(game.artwork?.url || game.artworkUrl || arr(game.images)[0]?.url);
  if (imageUrl) {
    const image = el('img');
    image.src = imageUrl;
    image.alt = text(game.artwork?.alt, game.title + ' 商店图片');
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.replaceWith(el('span', 'fallback', '✳')), { once: true });
    wrapper.append(image);
  } else wrapper.append(el('span', 'fallback', '✳'));
  wrapper.append(el('span', 'rank', '#' + String(game.rank).padStart(2, '0')));
  wrapper.append(el('span', 'market-badge', MARKET_NAMES[game.market] || game.market));
  return wrapper;
}

function renderGames() {
  const games = visibleGames();
  const grid = $('#game-grid');
  $('#result-count').textContent = String(games.length).padStart(2, '0') + ' TITLES';
  $('#empty-state').classList.toggle('hidden', games.length > 0);
  grid.replaceChildren();
  games.forEach((game) => {
    const card = el('article', 'game-card');
    card.tabIndex = 0;
    card.setAttribute('aria-label', '查看 ' + game.title + ' 的深度分析');
    card.append(cardImage(game));
    const body = el('div', 'card-body');
    const top = el('div', 'card-top');
    top.append(el('span', 'genre-label', game.genre || '待分类'));
    top.append(el('span', 'rating-label', game.rating ? '★ ' + game.rating : 'DEEP DIVE'));
    body.append(top, el('h3', '', game.title), el('p', 'developer', game.developer || '开发者信息待核'));
    body.append(el('p', 'summary', game.summary || '打开详情，查看玩法循环、成长机制与玩家反馈。'));
    const foot = el('div', 'card-foot');
    foot.append(el('span', '', game.rankNote || '榜单快照'));
    const compare = el('button', 'compare-toggle', state.compareIds.includes(game.id) ? '已选比较' : '＋ 比较');
    compare.type = 'button';
    compare.setAttribute('aria-pressed', String(state.compareIds.includes(game.id)));
    compare.disabled = state.compareIds.length >= 2 && !state.compareIds.includes(game.id);
    compare.addEventListener('click', (event) => { event.stopPropagation(); toggleCompare(game.id); });
    foot.append(compare, el('b', '', '↗'));
    body.append(foot);
    card.append(body);
    card.addEventListener('click', () => openGame(game.id));
    card.addEventListener('keydown', (event) => {
      if (event.target !== card) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openGame(game.id); }
    });
    grid.append(card);
  });
  renderCompareBar();
}

function renderCompareBar() {
  const bar = $('#compare-bar');
  const names = state.compareIds.map((id) => state.catalog.games.find((game) => game.id === id)?.title).filter(Boolean);
  bar.classList.toggle('hidden', names.length === 0);
  $('#compare-status').textContent = state.compareNotice || (names.length === 0 ? '选择两款游戏进行比较。' : names.join('  ×  ') + (names.length === 1 ? ' · 再选一款' : ''));
  $('#compare-open').disabled = names.length !== 2;
}

function toggleCompare(id) {
  state.compareNotice = '';
  if (state.compareIds.includes(id)) state.compareIds = state.compareIds.filter((item) => item !== id);
  else if (state.compareIds.length < 2) state.compareIds.push(id);
  else state.compareNotice = '每次最多比较两款；先取消一款再选择。';
  renderGames();
}

function openCompare() {
  if (state.compareIds.length !== 2) return;
  const games = state.compareIds.map((id) => state.catalog.games.find((game) => game.id === id)).filter(Boolean);
  if (games.length !== 2) return;
  const content = $('#compare-content');
  content.replaceChildren();
  const heading = el('header', 'compare-heading');
  const compareTitle = el('h2', '', '放在一起看，差异更清楚。');
  compareTitle.id = 'compare-title';
  heading.append(el('p', 'eyebrow', 'SIDE BY SIDE'), compareTitle);
  content.append(heading);
  const rows = [
    ['市场与榜位', (game) => (MARKET_NAMES[game.market] || game.market) + ' · #' + game.rank + ' · ' + dateLabel(game.snapshotDate)],
    ['玩法类型', (game) => [game.genre, game.subgenre].filter(Boolean).join(' / ') || '未分类'],
    ['核心循环', (game) => game.analysis?.coreLoop || ''],
    ['首局体验', (game) => game.analysis?.onboarding || ''],
    ['成长结构', (game) => game.analysis?.progression || ''],
    ['商业化', (game) => game.analysis?.monetization || ''],
    ['回访理由', (game) => game.analysis?.retention || ''],
    ['玩家反馈', (game) => game.feedback?.summary || ''],
    ['值得借鉴', (game) => arr(game.analysis?.strengths).map((item) => typeof item === 'string' ? item : item.text || item.label || '').filter(Boolean).join('；')],
    ['风险与摩擦', (game) => arr(game.analysis?.risks).map((item) => typeof item === 'string' ? item : item.text || item.label || '').filter(Boolean).join('；')],
  ];
  const table = el('table', 'compare-table');
  const head = el('thead');
  const top = el('tr');
  top.append(el('th', '', '观察维度'));
  games.forEach((game) => top.append(el('th', '', game.title)));
  head.append(top);
  table.append(head);
  const body = el('tbody');
  rows.forEach(([label, getter]) => {
    const row = el('tr');
    row.append(el('th', '', label));
    games.forEach((game) => row.append(el('td', '', getter(game) || '暂无记录')));
    body.append(row);
  });
  table.append(body);
  content.append(table);
  const dialog = $('#compare-dialog');
  if (!dialog.open) dialog.showModal();
}

function renderMarketSources() {
  const container = $('#market-source-list');
  container.replaceChildren();
  arr(state.catalog.markets).forEach((market) => {
    const card = el('article', 'market-source-card');
    card.append(el('p', 'market-source-date', (market.snapshotDate || '日期未记录') + ' · ' + (market.chartName || market.name)));
    card.append(el('h3', '', market.name || market.id));
    card.append(el('p', '', market.methodology || '按来源公开榜单顺序记录并筛选休闲游戏。'));
    const link = url(market.chartUrl);
    if (link) {
      const anchor = el('a', '', '打开榜单来源 ↗');
      anchor.href = link; anchor.target = '_blank'; anchor.rel = 'noreferrer'; card.append(anchor);
    }
    container.append(card);
  });
}

function addSourceLinks(container, sources) {
  const list = el('div', 'source-list');
  arr(sources).forEach((source) => {
    const href = url(source.url);
    if (!href) return;
    const link = el('a', 'source-link');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noreferrer';
    const label = text(source.label || source.name, '来源');
    const date = source.accessedAt || source.date;
    link.textContent = label + (date ? ' · ' + date : '') + ' ↗';
    list.append(link);
  });
  if (list.childElementCount) container.append(list);
  else container.append(el('p', '', '来源链接正在补充。'));
}

function addList(parent, items) {
  const list = el('ul');
  arr(items).forEach((item) => {
    const value = typeof item === 'string' ? item : item.text || item.label || '';
    if (value) list.append(el('li', '', value));
  });
  if (list.childElementCount) parent.append(list);
}

function addSection(parent, heading, paragraph, items) {
  const value = text(paragraph);
  const validItems = arr(items).filter((item) => typeof item === 'string' ? item : item && (item.text || item.label));
  if (!value && !validItems.length) return;
  const section = el('section', 'dialog-section');
  section.append(el('h3', '', heading));
  if (value) section.append(el('p', '', value));
  addList(section, validItems);
  parent.append(section);
}

function addJudgment(parent, label, items) {
  const box = el('div', 'judgment');
  box.append(el('h4', '', label));
  addList(box, items);
  return box;
}

function openGame(id) {
  const game = state.catalog.games.find((item) => item.id === id);
  if (!game) return;
  const analysis = game.analysis || {};
  const feedback = game.feedback || {};
  const content = $('#dialog-content');
  content.replaceChildren();
  const hero = el('header', 'dialog-hero');
  const artwork = url(game.artwork?.url || game.artworkUrl || arr(game.images)[0]?.url);
  if (artwork) {
    const image = el('img'); image.src = artwork; image.alt = text(game.artwork?.alt, game.title + ' 商店图片'); image.referrerPolicy = 'no-referrer'; hero.append(image);
  }
  hero.append(el('div', 'dialog-overline', (MARKET_NAMES[game.market] || game.market) + ' · RANK #' + String(game.rank).padStart(2, '0') + ' · ' + (game.genre || 'CASUAL')));
  hero.append(el('h2', '', game.title));
  content.append(hero);
  const main = el('div', 'dialog-main');
  main.append(el('p', 'dialog-summary', game.summary || ''));
  const facts = el('div', 'dialog-facts');
  facts.append(el('span', '', '开发者：' + (game.developer || '未核实')));
  facts.append(el('span', '', '榜单日期：' + dateLabel(game.snapshotDate || state.catalog.snapshotDate)));
  if (game.rating) facts.append(el('span', '', '评分：★ ' + game.rating + (game.ratingCount ? ' (' + game.ratingCount + ')' : '')));
  if (game.artwork?.credit) facts.append(el('span', '', '封面来源：' + game.artwork.credit));
  const storeUrl = url(game.storeUrl);
  if (storeUrl) { const store = el('a', '', '打开商店页面 ↗'); store.href = storeUrl; store.target = '_blank'; store.rel = 'noreferrer'; facts.append(store); }
  main.append(facts);
  addSection(main, '01 / 核心循环', analysis.coreLoop);
  addSection(main, '02 / 首局与上手', analysis.onboarding);
  addSection(main, '03 / 成长与内容结构', analysis.progression);
  addSection(main, '04 / 商业化设计', analysis.monetization);
  addSection(main, '05 / 留存与回访理由', analysis.retention);
  addSection(main, '06 / 视觉与声音', analysis.presentation);
  addSection(main, '07 / 目标玩家', analysis.audience);
  addSection(main, '研究口径与证据边界', analysis.evidenceBasis);
  const feedbackSection = el('section', 'dialog-section');
  feedbackSection.append(el('h3', '', '08 / 玩家反馈'));
  if (feedback.sample?.method) feedbackSection.append(el('p', 'feedback-sampling', feedback.sample.method));
  if (feedback.summary) feedbackSection.append(el('p', '', feedback.summary));
  const split = el('div', 'dialog-split');
  split.append(addJudgment(null, '常见好评', feedback.positiveThemes));
  split.append(addJudgment(null, '常见批评', feedback.negativeThemes));
  feedbackSection.append(split);
  if (feedback.quote && feedback.quote.text) {
    const quote = el('blockquote', 'feedback-quote', feedback.quote.text + (feedback.quote.source ? ' — ' + feedback.quote.source : ''));
    feedbackSection.append(quote);
  }
  addSourceLinks(feedbackSection, feedback.sources);
  main.append(feedbackSection);
  const design = el('section', 'dialog-section');
  design.append(el('h3', '', '09 / 设计判断'));
  const designSplit = el('div', 'dialog-split');
  designSplit.append(addJudgment(null, '值得借鉴', analysis.strengths));
  designSplit.append(addJudgment(null, '风险与摩擦', analysis.risks));
  design.append(designSplit);
  main.append(design);
  const images = arr(game.images).map((item) => ({ ...item, safeUrl: url(item.url) })).filter((item) => item.safeUrl).slice(0, 6);
  if (images.length) {
    const section = el('section', 'dialog-section');
    section.append(el('h3', '', '商店与游戏画面'));
    const grid = el('div', 'image-grid');
    images.forEach((item) => {
      const href = url(item.sourceUrl || game.storeUrl || item.url);
      const figure = el('figure', 'image-credit');
      const image = el('img'); image.src = item.safeUrl; image.alt = item.caption || game.title; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
      if (href) { const link = el('a'); link.href = href; link.target = '_blank'; link.rel = 'noreferrer'; link.append(image); figure.append(link); }
      else figure.append(image);
      const caption = el('figcaption');
      caption.append(el('span', '', item.caption || '商店展示画面'));
      if (item.credit) caption.append(el('small', '', item.credit));
      figure.append(caption);
      grid.append(figure);
    });
    section.append(grid, el('p', '', '图片来自商店或开发者页面；点击图片可打开对应来源。'));
    main.append(section);
  }
  const sources = el('section', 'dialog-section');
  sources.append(el('h3', '', '研究来源'));
  addSourceLinks(sources, game.sources);
  main.append(sources);
  content.append(main);
  const dialog = $('#game-dialog');
  if (!dialog.open) dialog.showModal();
}

async function renderReport(file) {
  if (!file) return;
  try {
    const report = await loadJson('../data/reports/' + file);
    $('#daily-date').textContent = dateLabel(report.date);
    $('#daily-title').textContent = text(report.title, '每日榜单观察');
    $('#daily-summary').textContent = text(report.summary, '查看当天榜单快照与变化信号。');
    $('#daily-captured').textContent = report.generatedAt ? '更新于 ' + report.generatedAt : '已归档';
    const signals = $('#daily-signals');
    signals.replaceChildren();
    arr(report.signals).slice(0, 4).forEach((signal) => {
      const badge = el('span', 'signal');
      badge.append(el('b', '', signal.label || 'SIGNAL'), document.createTextNode(signal.text || ''));
      signals.append(badge);
    });
    const changelog = $('#daily-changelog');
    changelog.replaceChildren();
    arr(report.changelog).slice(0, 8).forEach((item) => {
      const line = el('p', 'change-line');
      line.append(el('b', '', item.title || item.market || 'MARKET'), document.createTextNode(item.text || ''));
      changelog.append(line);
    });
  } catch (error) { $('#daily-summary').textContent = '报告读取失败：' + error.message; }
}

async function loadReports() {
  try {
    const archive = await loadJson('../data/reports/index.json');
    const reports = arr(archive.reports);
    const select = $('#report-select');
    select.replaceChildren();
    reports.forEach((report, index) => {
      const option = el('option', '', dateLabel(report.date));
      option.value = report.file;
      if (index === 0) option.selected = true;
      select.append(option);
    });
    if (reports.length) await renderReport(reports[0].file);
    else $('#daily-summary').textContent = '尚无已归档报告。每日自动任务将首次运行后生成一份。';
    select.addEventListener('change', () => renderReport(select.value));
  } catch (error) {
    $('#daily-summary').textContent = '每日快照会在自动更新流程首次运行后显示。';
    $('#daily-captured').textContent = '等待快照数据';
  }
}

async function loadPrototypes() {
  const grid = $('#prototype-grid');
  try {
    const manifest = await loadJson('../demo/index.json');
    grid.replaceChildren();
    arr(manifest.prototypes).forEach((prototype) => {
      const card = el('article', 'prototype-card');
      const art = el('div', 'prototype-art'); art.setAttribute('aria-hidden', 'true');
      const top = el('div', 'prototype-top');
      top.append(el('span', 'prototype-type', prototype.genre || 'PLAY STUDY'), el('span', 'prototype-status', prototype.status || 'PLAYABLE'));
      const body = el('div');
      body.append(art, top, el('h3', '', prototype.title), el('p', '', prototype.description || ''));
      if (prototype.controls) body.append(el('p', 'prototype-controls', '操作：' + prototype.controls));
      if (arr(prototype.references).length) body.append(el('p', 'prototype-reference', '参考：' + prototype.references.join(' · ')));
      const link = el('a', 'prototype-link', '开始体验');
      link.href = new URL('../' + prototype.path, import.meta.url).href;
      link.append(el('b', '', '↗'));
      card.append(body, link);
      grid.append(card);
    });
    if (!grid.childElementCount) grid.append(el('p', 'loading', '玩法分析完成后将在这里展示原型。每个主要类型两款，可直接在浏览器体验。'));
  } catch { grid.replaceChildren(el('p', 'loading', '原型目录将在玩法分析完成后生成。')); }
}

function bindControls() {
  $$('.tab').forEach((tab) => tab.addEventListener('click', () => {
    state.market = tab.dataset.market;
    $$('.tab').forEach((item) => { const active = item === tab; item.classList.toggle('active', active); item.setAttribute('aria-selected', String(active)); });
    renderGames();
  }));
  $('#game-search').addEventListener('input', (event) => { state.query = event.currentTarget.value.trim(); renderGames(); });
  $('#chart-date-filter').addEventListener('change', (event) => { state.date = event.currentTarget.value; renderGames(); });
  $('#clear-filters').addEventListener('click', () => {
    state.market = 'all'; state.date = 'all'; state.genre = 'all'; state.query = ''; $('#game-search').value = ''; $('#chart-date-filter').value = 'all';
    $$('.tab').forEach((tab) => { const active = tab.dataset.market === 'all'; tab.classList.toggle('active', active); tab.setAttribute('aria-selected', String(active)); });
    $$('.genre-chip').forEach((chip) => chip.classList.toggle('active', chip.dataset.genre === 'all'));
    renderGames();
  });
  $('#compare-open').addEventListener('click', openCompare);
  $('#compare-clear').addEventListener('click', () => { state.compareIds = []; state.compareNotice = ''; renderGames(); });
  $('#dialog-close').addEventListener('click', () => $('#game-dialog').close());
  $('#game-dialog').addEventListener('click', (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $('#compare-close').addEventListener('click', () => $('#compare-dialog').close());
  $('#compare-dialog').addEventListener('click', (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) { event.preventDefault(); $('#game-search').focus(); }
  });
}

async function boot() {
  bindControls();
  try {
    state.catalog = await loadJson('../data/catalog.json');
    renderTopline();
    renderGames();
    renderMarketSources();
  } catch (error) {
    $('#game-grid').replaceChildren(el('p', 'loading', '研究数据未能加载：' + error.message));
    console.error(error);
  }
  await Promise.all([loadReports(), loadPrototypes()]);
}

boot();
