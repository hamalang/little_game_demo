const $ = (selector) => document.querySelector(selector);
const canvas = $('#arena');
const ctx = canvas.getContext('2d');
const arena = $('.arena-wrap');
const BEST_KEY = 'orbit-pop-best-v2';
const ROUND_SECONDS = 45;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const random = (min, max) => min + Math.random() * (max - min);
let width = 0;
let height = 0;
let pixelRatio = 1;
let mode = 'ready';
let score = 0;
let timeLeft = ROUND_SECONDS;
let shields = 2;
let combo = 0;
let growth = 0;
let elapsed = 0;
let boostTime = 0;
let boostCooldown = 0;
let invulnerable = 0;
let hitFlash = 0;
let spawnClock = 0;
let noticeClock = 0;
let lastFrame = 0;
let drag = null;
let keys = new Set();
let touchDirections = new Set();
let particles = [];
let floaters = [];
let loot = [];
let comets = [];
let best = readBest();
let player = { x: 0, y: 0, r: 13, angle: 0, vx: 0, vy: 0 };

function readBest() {
  try { return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0); } catch { return 0; }
}
function resize() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const oldWidth = width || rect.width;
  const oldHeight = height || rect.height;
  width = rect.width;
  height = rect.height;
  pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  if (player.x) {
    const scaleX = width / oldWidth;
    const scaleY = height / oldHeight;
    player.x *= scaleX; player.y *= scaleY;
    loot.forEach((item) => { item.x *= scaleX; item.y *= scaleY; });
    comets.forEach((item) => { item.x *= scaleX; item.y *= scaleY; });
  } else { player.x = width / 2; player.y = height / 2; }
}
function tierName() {
  if (growth >= 22) return '行星';
  if (growth >= 10) return '卫星';
  if (growth >= 4) return '彗核';
  return '新月';
}
function playerRadius() { return Math.min(34, 13 + growth * .56); }
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function randomPoint(margin = 28, awayFromPlayer = 0) {
  let point = { x: random(margin, Math.max(margin + 1, width - margin)), y: random(margin, Math.max(margin + 1, height - margin)) };
  for (let attempt = 0; attempt < 28 && distance(point, player) < awayFromPlayer; attempt += 1) {
    point = { x: random(margin, Math.max(margin + 1, width - margin)), y: random(margin, Math.max(margin + 1, height - margin)) };
  }
  return point;
}
function makeLoot() {
  const roll = Math.random();
  const type = roll < .57 ? 'dust' : roll < .88 ? 'pebble' : 'moon';
  const data = {
    dust: { r: 4, need: 0, growth: .7, points: 5, color: '#f8d478', mark: '✦' },
    pebble: { r: 8, need: 4, growth: 1.25, points: 12, color: '#71d5d1', mark: '◆' },
    moon: { r: 12, need: 10, growth: 2.4, points: 28, color: '#d6c5ff', mark: '☾' }
  }[type];
  const point = randomPoint(28, 75);
  return { ...point, ...data, type, spin: random(0, Math.PI * 2), pulse: random(0, 6) };
}
function makeComet() {
  const edge = Math.floor(random(0, 4));
  const x = edge < 2 ? (edge === 0 ? 4 : width - 4) : random(4, width - 4);
  const y = edge >= 2 ? (edge === 2 ? 4 : height - 4) : random(4, height - 4);
  const angle = random(0, Math.PI * 2);
  const speed = random(42, 76) + elapsed * .5;
  return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: random(8, 11), phase: random(0, 6) };
}
function resetRound() {
  resize();
  score = 0; timeLeft = ROUND_SECONDS; shields = 2; combo = 0; growth = 0; elapsed = 0;
  boostTime = 0; boostCooldown = 0; invulnerable = 0; hitFlash = 0; spawnClock = 0;
  particles = []; floaters = []; loot = []; comets = [];
  player = { x: width / 2, y: height / 2, r: 13, angle: -Math.PI / 2, vx: 0, vy: 0 };
  for (let i = 0; i < 34; i += 1) loot.push(makeLoot());
  for (let i = 0; i < 3; i += 1) comets.push(makeComet());
  keys.clear(); touchDirections.clear(); drag = null;
  mode = 'playing';
  $('#overlay').hidden = true;
  $('#notice').textContent = '收集碎星成长；更大的星体只能在体积达标后吞下。';
  $('#arena-hint').textContent = '← → ↑ ↓ / WASD 移动　·　空格翻滚加速';
  updateHud();
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}
function setOverlay(kind) {
  mode = kind;
  const success = kind === 'won';
  const bestText = score > best ? '新纪录！' : '个人最佳：' + best;
  $('#overlay').hidden = false;
  $('#overlay-mark').textContent = success ? '✦' : '↻';
  $('#overlay-kicker').textContent = success ? '星环探索 · 完成' : '星环探索 · 提前返航';
  $('#overlay-title').textContent = success ? '整整 45 秒，星环已扩张' : '护盾耗尽，漂流结束';
  $('#overlay-copy').textContent = success
    ? '本轮收集 ' + score + ' 分，最终成长到「' + tierName() + '」级。你把碎星、岩块和卫星连成了自己的小星系。'
    : '本轮收集 ' + score + ' 分，存活 ' + Math.max(0, Math.ceil(ROUND_SECONDS - timeLeft)) + ' 秒。重新出发，先绕开彗星，再追逐更大的星体。';
  $('#primary').textContent = '再来一局 →';
  $('#overlay-foot').textContent = bestText + '　·　每次重开都会重新排列星环';
  updateHud();
}
function endRound(success) {
  if (mode !== 'playing') return;
  mode = success ? 'won' : 'lost';
  if (score > best) {
    best = score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* Progress storage is optional. */ }
  }
  $('#notice').textContent = success ? '星环探索完成！你的最佳分数已经保存。' : '护盾耗尽。你的最佳分数仍然保存在此设备。';
  setOverlay(mode);
}
function updateHud() {
  $('#score').textContent = String(score);
  $('#tier').textContent = tierName();
  $('#time').textContent = String(Math.max(0, Math.ceil(timeLeft)));
  $('#time').classList.toggle('urgent', mode === 'playing' && timeLeft <= 10);
  $('#shield').textContent = shields > 0 ? '◆ '.repeat(shields).trim() : '—';
  $('#best').textContent = String(best);
  $('#flip').disabled = mode !== 'playing' || boostCooldown > 0;
  $('#flip').textContent = boostCooldown > 0 ? '翻滚 ' + Math.ceil(boostCooldown) + 's' : '✧ 翻滚';
}
function addBurst(x, y, color, count = 8) {
  for (let i = 0; i < count; i += 1) {
    const angle = random(0, Math.PI * 2);
    const speed = random(25, 120);
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: random(1.5, 3.5), life: random(.3, .7), maxLife: .7, color });
  }
}
function addFloater(x, y, text, color) { floaters.push({ x, y, text, color, life: .9, maxLife: .9 }); }
function collect(item, index) {
  loot.splice(index, 1);
  const chain = combo >= 3 ? 1 + Math.min(.8, Math.floor(combo / 3) * .15) : 1;
  const bonus = boostTime > 0 ? 8 : 0;
  const earned = Math.round(item.points * chain) + bonus;
  score += earned; combo += 1; growth += item.growth;
  player.r = playerRadius();
  addBurst(item.x, item.y, item.color, item.type === 'moon' ? 17 : 9);
  addFloater(item.x, item.y, '+' + earned + (bonus ? ' 翻滚!' : ''), item.color);
  $('#notice').textContent = item.type === 'moon' ? '卫星被吞下！体积和分数都大幅增长。' : item.type === 'pebble' ? '岩块收集成功，继续寻找可吞下的目标。' : combo >= 3 ? '连收 ' + combo + ' 次，连击加分正在生效。' : '碎星吸收完成，星体正在长大。';
  noticeClock = 2.2;
  updateHud();
}
function hitComet(comet) {
  if (invulnerable > 0) return;
  shields -= 1; combo = 0; invulnerable = 1.55; hitFlash = .4;
  const away = Math.atan2(player.y - comet.y, player.x - comet.x);
  player.x += Math.cos(away) * 38; player.y += Math.sin(away) * 38;
  addBurst(player.x, player.y, '#ff8d79', 13);
  $('#notice').textContent = shields > 0 ? '彗星撞击！护盾挡下一次，短暂无敌中。' : '第二次彗星撞击击碎了护盾。';
  updateHud();
  if (shields <= 0) endRound(false);
}
function flip() {
  if (mode !== 'playing' || boostCooldown > 0) return;
  boostTime = .72; boostCooldown = 3.2;
  addBurst(player.x, player.y, '#f8d478', 12);
  $('#notice').textContent = '翻滚加速！这段时间收集会额外加分。';
  noticeClock = 1.6;
  updateHud();
}
function movement(dt) {
  let x = (keys.has('ArrowRight') || keys.has('d') || touchDirections.has('right') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') || touchDirections.has('left') ? 1 : 0);
  let y = (keys.has('ArrowDown') || keys.has('s') || touchDirections.has('down') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') || touchDirections.has('up') ? 1 : 0);
  if (x || y) { const magnitude = Math.hypot(x, y); x /= magnitude; y /= magnitude; }
  else if (drag) {
    const dx = drag.x - player.x; const dy = drag.y - player.y; const d = Math.hypot(dx, dy);
    if (d > 7) { x = dx / d; y = dy / d; }
  }
  const speed = (150 + Math.min(45, growth * 1.1)) * (boostTime > 0 ? 1.65 : 1);
  player.vx = x * speed; player.vy = y * speed;
  if (x || y) player.angle = Math.atan2(y, x);
  player.x = clamp(player.x + player.vx * dt, player.r + 9, width - player.r - 9);
  player.y = clamp(player.y + player.vy * dt, player.r + 9, height - player.r - 9);
}
function update(dt) {
  timeLeft -= dt; elapsed += dt;
  boostTime = Math.max(0, boostTime - dt); boostCooldown = Math.max(0, boostCooldown - dt);
  invulnerable = Math.max(0, invulnerable - dt); hitFlash = Math.max(0, hitFlash - dt);
  if (noticeClock > 0) noticeClock -= dt;
  movement(dt);
  const pressure = Math.floor(elapsed / 11);
  const desiredComets = Math.min(7, 3 + pressure);
  while (comets.length < desiredComets) comets.push(makeComet());
  for (const comet of comets) {
    comet.x += comet.vx * dt; comet.y += comet.vy * dt; comet.phase += dt * 2;
    if (comet.x < 9 || comet.x > width - 9) { comet.vx *= -1; comet.x = clamp(comet.x, 9, width - 9); }
    if (comet.y < 9 || comet.y > height - 9) { comet.vy *= -1; comet.y = clamp(comet.y, 9, height - 9); }
    if (distance(player, comet) < player.r * .65 + comet.r && invulnerable <= 0) { hitComet(comet); if (mode !== 'playing') return; }
  }
  for (let i = loot.length - 1; i >= 0; i -= 1) {
    const item = loot[i]; item.spin += dt * .6; item.pulse += dt * 2;
    if (growth >= item.need && distance(player, item) < player.r + item.r * .68) collect(item, i);
  }
  spawnClock += dt;
  if (spawnClock > 1.05 && loot.length < 39) { spawnClock = 0; loot.push(makeLoot()); }
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const item = particles[i]; item.life -= dt; item.x += item.vx * dt; item.y += item.vy * dt; item.vx *= .985; item.vy *= .985;
    if (item.life <= 0) particles.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    const item = floaters[i]; item.life -= dt; item.y -= 25 * dt;
    if (item.life <= 0) floaters.splice(i, 1);
  }
  if (noticeClock <= 0) $('#notice').textContent = boostCooldown > 0 ? '翻滚冷却中。绕开彗星，寻找下一颗可吸收的星体。' : '收集碎星成长；体积达标后，青色岩块与紫色卫星才可被吞下。';
  if (timeLeft <= 0) { timeLeft = 0; updateHud(); endRound(true); return; }
  updateHud();
}
function drawBackground() {
  ctx.clearRect(0, 0, width, height);
  const gradient = ctx.createRadialGradient(width * .48, height * .45, 10, width * .5, height * .5, Math.max(width, height) * .75);
  gradient.addColorStop(0, '#1a2a4b'); gradient.addColorStop(.57, '#131f3a'); gradient.addColorStop(1, '#0d162b');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  ctx.save(); ctx.strokeStyle = '#92a9dc0c'; ctx.lineWidth = 1;
  const spacing = 46;
  for (let x = 0; x < width; x += spacing) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
  for (let y = 0; y < height; y += spacing) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
  ctx.strokeStyle = '#9eb6ed12'; ctx.setLineDash([3, 9]);
  for (const scale of [.24, .42, .62]) { ctx.beginPath(); ctx.ellipse(width * .5, height * .53, width * scale, height * scale * .58, -.19, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  for (let i = 0; i < 34; i += 1) {
    const x = (i * 137 + 31) % width; const y = (i * 83 + 19) % height;
    ctx.globalAlpha = .18 + ((i * 7) % 6) / 20; ctx.fillStyle = '#d8e5ff'; ctx.beginPath(); ctx.arc(x, y, i % 5 === 0 ? 1.4 : .8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawLoot(item) {
  const halo = item.r + 8 + Math.sin(item.pulse) * 1.5;
  ctx.save(); ctx.translate(item.x, item.y); ctx.rotate(item.spin);
  ctx.shadowColor = item.color; ctx.shadowBlur = 14; ctx.fillStyle = item.color;
  ctx.globalAlpha = .15; ctx.beginPath(); ctx.arc(0, 0, halo, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  if (item.type === 'dust') {
    ctx.beginPath(); ctx.moveTo(0, -item.r); ctx.lineTo(item.r * .34, -item.r * .34); ctx.lineTo(item.r, 0); ctx.lineTo(item.r * .34, item.r * .34); ctx.lineTo(0, item.r); ctx.lineTo(-item.r * .34, item.r * .34); ctx.lineTo(-item.r, 0); ctx.lineTo(-item.r * .34, -item.r * .34); ctx.closePath(); ctx.fill();
  } else if (item.type === 'pebble') {
    ctx.beginPath(); ctx.moveTo(0, -item.r); ctx.lineTo(item.r * .85, -item.r * .3); ctx.lineTo(item.r * .65, item.r * .8); ctx.lineTo(-item.r * .65, item.r * .8); ctx.lineTo(-item.r * .85, -item.r * .3); ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(0, 0, item.r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#8c80c7'; ctx.globalAlpha = .55; ctx.beginPath(); ctx.arc(-item.r * .35, -item.r * .15, item.r * .2, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(item.r * .35, item.r * .3, item.r * .13, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawComet(item) {
  const angle = Math.atan2(item.vy, item.vx);
  ctx.save(); ctx.translate(item.x, item.y); ctx.rotate(angle);
  const tail = ctx.createLinearGradient(-42, 0, 3, 0); tail.addColorStop(0, '#ff927500'); tail.addColorStop(1, '#ff927577');
  ctx.fillStyle = tail; ctx.beginPath(); ctx.moveTo(-46, -item.r * .65); ctx.lineTo(4, -item.r * .36); ctx.lineTo(4, item.r * .36); ctx.lineTo(-46, item.r * .65); ctx.closePath(); ctx.fill();
  ctx.shadowColor = '#ff917c'; ctx.shadowBlur = 18; ctx.fillStyle = '#ff977f'; ctx.beginPath(); ctx.arc(0, 0, item.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe0af'; ctx.beginPath(); ctx.arc(-item.r * .24, -item.r * .23, item.r * .34, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawPlayer(now) {
  const r = playerRadius(); player.r = r;
  ctx.save(); ctx.translate(player.x, player.y);
  ctx.strokeStyle = boostTime > 0 ? '#f9cd73aa' : '#9bb5ed72'; ctx.lineWidth = 1.3; ctx.setLineDash([4, 5]);
  ctx.beginPath(); ctx.ellipse(0, 0, r + 10, (r + 10) * .52, -.48, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  const flicker = invulnerable > 0 && Math.floor(now / 85) % 2 === 0;
  if (flicker) ctx.globalAlpha = .3;
  ctx.shadowColor = boostTime > 0 ? '#f9cd73' : '#7ce8d0'; ctx.shadowBlur = boostTime > 0 ? 27 : 18;
  const fill = ctx.createRadialGradient(-r * .32, -r * .38, 1, 0, 0, r * 1.5);
  fill.addColorStop(0, hitFlash > 0 ? '#fff5e7' : '#d9fff3'); fill.addColorStop(.42, hitFlash > 0 ? '#ffb3a0' : '#79e1d0'); fill.addColorStop(1, hitFlash > 0 ? '#ff776b' : '#497fc1');
  ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = '#e8fff8cc'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.rotate(player.angle); ctx.fillStyle = '#23395a'; ctx.beginPath(); ctx.moveTo(r * .55, 0); ctx.lineTo(-r * .3, -r * .29); ctx.lineTo(-r * .3, r * .29); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f8d478'; ctx.beginPath(); ctx.arc(r * .13, 0, Math.max(1.8, r * .11), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawEffects() {
  particles.forEach((item) => { ctx.globalAlpha = clamp(item.life / item.maxLife, 0, 1); ctx.fillStyle = item.color; ctx.beginPath(); ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2); ctx.fill(); });
  floaters.forEach((item) => { ctx.globalAlpha = clamp(item.life / item.maxLife, 0, 1); ctx.fillStyle = item.color; ctx.font = '700 12px Manrope, system-ui'; ctx.textAlign = 'center'; ctx.fillText(item.text, item.x, item.y); });
  ctx.globalAlpha = 1;
}
function draw(now) {
  drawBackground();
  loot.forEach(drawLoot);
  comets.forEach(drawComet);
  drawPlayer(now);
  drawEffects();
}
function frame(now) {
  if (mode !== 'playing') return;
  const dt = Math.min(.035, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  update(dt);
  draw(now);
  if (mode === 'playing') requestAnimationFrame(frame);
}
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: clamp(event.clientX - rect.left, 8, width - 8), y: clamp(event.clientY - rect.top, 8, height - 8) };
}
canvas.addEventListener('pointerdown', (event) => {
  if (mode !== 'playing') return;
  event.preventDefault(); drag = canvasPoint(event); canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => { if (drag && mode === 'playing') drag = canvasPoint(event); });
canvas.addEventListener('pointerup', (event) => { drag = null; if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); });
canvas.addEventListener('pointercancel', () => { drag = null; });
document.addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'Enter' && mode !== 'playing') { resetRound(); return; }
  if (key === ' ' && mode === 'playing') { event.preventDefault(); if (!event.repeat) flip(); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(key)) { event.preventDefault(); keys.add(key); }
});
document.addEventListener('keyup', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.delete(key);
});
window.addEventListener('blur', () => { keys.clear(); touchDirections.clear(); drag = null; });
$('#primary').addEventListener('click', resetRound);
$('#restart').addEventListener('click', () => { if (mode === 'playing') { mode = 'ready'; } resetRound(); });
$('#flip').addEventListener('click', flip);
document.querySelectorAll('.touch-pad [data-dir]').forEach((button) => {
  const direction = button.dataset.dir;
  const release = () => { touchDirections.delete(direction); button.classList.remove('is-held'); };
  button.addEventListener('pointerdown', (event) => { if (mode !== 'playing') return; event.preventDefault(); touchDirections.add(direction); button.classList.add('is-held'); button.setPointerCapture(event.pointerId); });
  button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
});
window.addEventListener('resize', resize);
resize();
draw(performance.now());
updateHud();
