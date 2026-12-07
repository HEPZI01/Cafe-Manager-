'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
canvas.width = W * DPR;
canvas.height = H * DPR;
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

const STEP = 1 / 60;
const FLOOR = 470;
const SPEED = 255;
const PLAYER_W = 28;
const PLAYER_H = 62;
const HATCH_X = 780;
const REACH = 48;

const COLORS = {
  wall: '#2f281f',
  wallLight: '#3a3227',
  wallLine: '#463b2e',
  floor: '#6f4a2f',
  floorTop: '#8b603c',
  ink: '#171310',
  cream: '#efe6d5',
  ticket: '#f2e8d6',
  ticketDim: '#d8c9b1',
  mutedDark: '#887a66',
  muted: '#a2937e',
  accent: '#c96a45',
  accentDark: '#8f4429',
  signal: '#7fb09b',
  brass: '#d9a441',
  hazard: '#d4573f',
  steel: '#4a4a44',
  steelDark: '#33332f'
};

const STATIONS = [
  { id: 'beans', label: 'BEANS', x: 140, color: '#8a5a35' },
  { id: 'milk', label: 'MILK', x: 312, color: '#e7dfcf' },
  { id: 'water', label: 'WATER', x: 484, color: '#7fa8b8' },
  { id: 'cocoa', label: 'COCOA', x: 656, color: '#5a3a28' }
];

const RECIPES = {
  espresso: { label: 'Espresso', items: ['beans', 'water'] },
  latte: { label: 'Latte', items: ['beans', 'milk'] },
  mocha: { label: 'Mocha', items: ['cocoa', 'milk'] },
  cacao: { label: 'Cacao Tea', items: ['water', 'cocoa'] }
};

const LEVELS = [
  {
    name: 'Training Shift',
    hint: 'Walk to a station, press Space to add an ingredient, then serve at the hatch on the right.',
    duration: 180,
    orders: ['espresso', 'latte', 'mocha', 'cacao'],
    patience: 0,
    blockers: []
  },
  {
    name: 'Rush Hour',
    hint: 'Orders now expire. Trolleys cross the aisle and spill your cup. Serve before patience runs out.',
    duration: 120,
    orders: ['espresso', 'latte', 'mocha', 'cacao', 'latte', 'mocha'],
    patience: 16,
    blockers: [
      { x: 240, min: 110, max: 700, speed: 118, dir: 1, w: 58, h: 38 },
      { x: 640, min: 170, max: 740, speed: 92, dir: -1, w: 58, h: 38 }
    ]
  }
];

const input = { left: false, right: false };
const dom = {
  level: document.getElementById('level'),
  orders: document.getElementById('orders'),
  time: document.getElementById('time'),
  timeBar: document.getElementById('time-bar'),
  score: document.getElementById('score'),
  scoreDelta: document.getElementById('score-delta'),
  best: document.getElementById('best'),
  satisfaction: document.getElementById('satisfaction'),
  satisfactionLabel: document.getElementById('satisfaction-label'),
  objective: document.getElementById('objective'),
  patience: document.getElementById('patience'),
  message: document.getElementById('message'),
  restart: document.getElementById('restart'),
  startScreen: document.getElementById('start-screen'),
  startBtn: document.getElementById('start-btn')
};

let levelIndex = 0;
let level = null;
let orders = [];
let orderIndex = 0;
let cup = [];
let satisfaction = 3;
let timeLeft = 0;
let patience = 0;
let score = 0;
let bestScore = 0;
let lastDisplayedScore = 0;
let scoreGainText = '';
let scoreGainTimer = 0;
let isNewBest = false;
let elapsed = 0;
let runState = 'play';
let banner = { text: '', timer: 0 };
let particles = [];
let floatingTexts = [];
let collectArcs = [];
let impactRings = [];
let stationPulses = {};
let hatchFlash = 0;
let hatchFlashColor = COLORS.signal;
let hatchBell = 0;
let screenShake = 0;
let hazardPulse = 0;
let hurryWarned = false;
let blockerGrace = 0;
let player = null;
let lastTime = 0;
let accumulator = 0;
let paused = false;
let audio = null;
const hasStartScreen = Boolean(dom.startScreen && dom.startScreen.dataset && dom.startScreen.dataset.screen === 'welcome');
let startScreenActive = hasStartScreen;

if (startScreenActive && document.body && document.body.classList && typeof document.body.classList.add === 'function') {
  document.body.classList.add('welcome-open');
}

try {
  bestScore = Number(localStorage.getItem('cafeManagerBest') || 0) || 0;
} catch (error) {
  bestScore = 0;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function formatTime(seconds) {
  const whole = Math.max(0, seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole - minutes * 60;
  return String(minutes).padStart(2, '0') + ':' + rest.toFixed(1).padStart(4, '0');
}

function padScore(value) {
  return String(Math.max(0, Math.floor(value))).padStart(4, '0');
}

function stationById(id) {
  return STATIONS.find((station) => station.id === id) || STATIONS[0];
}

function currentRecipe() {
  return RECIPES[orders[orderIndex]];
}

function cupMatchesCurrent() {
  const recipe = currentRecipe();
  if (!recipe || cup.length !== recipe.items.length) return false;
  return recipe.items.slice().sort().join(',') === cup.slice().sort().join(',');
}

function playerCenter() {
  return player.x + PLAYER_W / 2;
}

function loadLevel(index) {
  levelIndex = index;
  const config = LEVELS[index];
  level = {
    ...config,
    blockers: config.blockers.map((blocker) => ({ ...blocker }))
  };
  orders = level.orders.slice();
  orderIndex = 0;
  cup = [];
  satisfaction = 3;
  timeLeft = level.duration;
  patience = level.patience;
  elapsed = 0;
  runState = 'play';
  banner = { text: level.name, timer: 2 };
  particles = [];
  floatingTexts = [];
  collectArcs = [];
  impactRings = [];
  stationPulses = {};
  hatchFlash = 0;
  hatchFlashColor = COLORS.signal;
  hatchBell = 0;
  screenShake = 0;
  hazardPulse = 0;
  hurryWarned = false;
  blockerGrace = index === 1 ? 2 : 0;
  player = { x: 70, vx: 0, facing: 1, invuln: 0 };

  dom.objective.textContent = index === 0
    ? 'Deliver four orders before the shift ends. There is no order timer.'
    : 'Deliver six orders before the shift ends. Trolleys and patience both cost you.';
  setMessage(level.hint);
  syncHud();
}

function restartLevel() {
  loadLevel(levelIndex);
}

function startRun() {
  score = 0;
  lastDisplayedScore = 0;
  scoreGainText = '';
  scoreGainTimer = 0;
  isNewBest = false;
  loadLevel(0);
}

function dismissStartScreen() {
  if (!startScreenActive) return;
  startScreenActive = false;
  input.left = false;
  input.right = false;
  ensureAudio();
  if (dom.startScreen) {
    if (dom.startScreen.classList && typeof dom.startScreen.classList.add === 'function') {
      dom.startScreen.classList.add('is-hidden');
    }
    if (typeof dom.startScreen.setAttribute === 'function') {
      dom.startScreen.setAttribute('aria-hidden', 'true');
    }
  }
  if (document.body && document.body.classList && typeof document.body.classList.remove === 'function') {
    document.body.classList.remove('welcome-open');
  }
  lastTime = 0;
  accumulator = 0;
  startRun();
}

function syncHud() {
  dom.level.textContent = (levelIndex + 1) + ' / 2';
  dom.orders.textContent = Math.min(orderIndex, orders.length) + ' / ' + orders.length;
  dom.time.textContent = formatTime(timeLeft);
  const timeRatio = level && level.duration > 0 ? clamp(timeLeft / level.duration, 0, 1) : 1;
  const isTimeWarn = runState === 'play' && timeLeft <= 45 && timeLeft > 15;
  const isTimeLow = runState === 'play' && timeLeft <= 15;
  dom.time.classList.toggle('warn', isTimeWarn);
  dom.time.classList.toggle('low', isTimeLow);
  if (dom.timeBar) {
    if (dom.timeBar.style) dom.timeBar.style.width = (timeRatio * 100).toFixed(1) + '%';
    if (dom.timeBar.classList) {
      dom.timeBar.classList.toggle('warn', isTimeWarn);
      dom.timeBar.classList.toggle('low', isTimeLow);
    }
  }
  const currentFloorScore = Math.floor(score);
  if (currentFloorScore > lastDisplayedScore) {
    scoreGainText = '+' + (currentFloorScore - lastDisplayedScore);
    scoreGainTimer = 1.4;
    lastDisplayedScore = currentFloorScore;
  } else if (currentFloorScore < lastDisplayedScore) {
    lastDisplayedScore = currentFloorScore;
    scoreGainText = '';
    scoreGainTimer = 0;
  }
  dom.score.textContent = padScore(score);
  dom.score.classList.toggle('score-pop', scoreGainTimer > 1.0);
  if (dom.scoreDelta) dom.scoreDelta.textContent = scoreGainTimer > 0 ? scoreGainText : '';
  dom.best.textContent = (isNewBest ? 'NEW BEST ' : 'BEST ') + padScore(bestScore);
  dom.best.classList.toggle('new-best', isNewBest);

  let hearts = '';
  const heartSvg = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 14s-5.5-3.4-5.5-7.4A3.3 3.3 0 0 1 8 4.4a3.3 3.3 0 0 1 5.5 2.2C13.5 10.6 8 14 8 14Z"/></svg>';
  for (let i = 0; i < 3; i++) {
    hearts += '<span class="sat-pip' + (i >= satisfaction ? ' empty' : '') + '">' + heartSvg + '</span>';
  }
  dom.satisfaction.innerHTML = hearts;
  dom.satisfaction.classList.toggle('mid', satisfaction === 2);
  dom.satisfaction.classList.toggle('low', satisfaction <= 1);
  if (dom.satisfactionLabel) {
    const moodText = satisfaction === 3
      ? '3 / 3 \u2022 Room Happy'
      : satisfaction === 2
        ? '2 / 3 \u2022 Room Tense'
        : satisfaction === 1
          ? '1 / 3 \u2022 Critical!'
          : '0 / 3 \u2022 Room Empty';
    dom.satisfactionLabel.textContent = moodText;
    dom.satisfactionLabel.classList.toggle('mid', satisfaction === 2);
    dom.satisfactionLabel.classList.toggle('low', satisfaction <= 1);
  }

  if (runState !== 'play') {
    dom.patience.textContent = 'Shift closed.';
    if (dom.patience.classList) dom.patience.classList.toggle('urgent', false);
  } else if (level.patience > 0) {
    dom.patience.textContent = 'Current order: ' + currentRecipe().label + ' — ' + Math.max(0, patience).toFixed(1) + 's patience';
    if (dom.patience.classList) dom.patience.classList.toggle('urgent', patience / level.patience < 0.3);
  } else {
    dom.patience.textContent = 'Training shift: no order timer.';
    if (dom.patience.classList) dom.patience.classList.toggle('urgent', false);
  }
}

function setMessage(text) {
  dom.message.textContent = text;
  dom.message.classList.toggle('alert', /spill|wrong|expired|struck|failed|over|walked|short/i.test(text));
}

function saveBest() {
  const total = Math.floor(score);
  if (total > bestScore) {
    bestScore = total;
    isNewBest = true;
    try { localStorage.setItem('cafeManagerBest', String(bestScore)); } catch (error) { /* storage may be unavailable */ }
  }
}

function spawnParticles(x, y, color, count) {
  if (REDUCE_MOTION) return;
  for (let i = 0; i < count; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 90,
      vy: -40 - Math.random() * 70,
      life: 0.5 + Math.random() * 0.3,
      color
    });
  }
}

function addFloatingText(x, y, text, color) {
  floatingTexts.push({
    x,
    y,
    vy: REDUCE_MOTION ? 0 : -38,
    life: 0.9,
    maxLife: 0.9,
    text,
    color
  });
}

function addIngredient(station) {
  if (cup.length >= 2) {
    setMessage('The cup is full. Serve it at the hatch, or press Q to dump it.');
    return;
  }
  cup.push(station.id);
  stationPulses[station.id] = 0.3;
  if (!REDUCE_MOTION) {
    collectArcs.push({
      sx: station.x,
      sy: 396,
      tx: playerCenter(),
      ty: FLOOR - PLAYER_H - 10,
      progress: 0,
      duration: 0.24,
      color: station.color
    });
  }
  spawnParticles(station.x, FLOOR - 70, station.color, 8);
  addFloatingText(station.x, FLOOR - 84, '+ ' + station.label, station.color === '#5a3a28' ? COLORS.cream : station.color);
  playTone('pick');
  const names = cup.map((id) => stationById(id).label);
  setMessage(station.label + ' added — ' + names.join(' + ') + '.');
}

function act() {
  if (runState !== 'play') return;
  if (playerCenter() >= HATCH_X + 8) {
    serve();
    return;
  }
  const station = STATIONS.find((item) => Math.abs(playerCenter() - item.x) <= REACH);
  if (!station) {
    setMessage('Stand at a labelled station, or at the hatch on the far right.');
    return;
  }
  addIngredient(station);
}

function trashCup() {
  if (runState !== 'play') return;
  if (cup.length === 0) {
    setMessage('The cup is already empty.');
    return;
  }
  for (const id of cup) {
    spawnParticles(playerCenter(), FLOOR - PLAYER_H - 12, stationById(id).color, 4);
  }
  addFloatingText(playerCenter(), FLOOR - PLAYER_H - 36, 'DUMPED', COLORS.muted);
  cup = [];
  playTone('pick');
  setMessage('Cup dumped. Start the ticket again.');
}

function serve() {
  if (cup.length === 0) {
    setMessage('The cup is empty. Take two ingredients first.');
    return;
  }
  const wanted = currentRecipe().items.slice().sort().join(',');
  const held = cup.slice().sort().join(',');

  if (wanted === held) {
    const tip = level.patience > 0 ? Math.round(40 * clamp(patience / level.patience, 0, 1)) : 0;
    const gained = 120 + tip;
    score += gained;
    orderIndex += 1;
    cup = [];
    patience = level.patience;
    hurryWarned = false;
    hatchFlash = 0.5;
    hatchFlashColor = COLORS.signal;
    hatchBell = 0.55;
    spawnParticles(HATCH_X + 46, FLOOR - 60, COLORS.signal, 10);
    spawnParticles(HATCH_X + 46, FLOOR - 72, COLORS.brass, 6);
    addFloatingText(
      HATCH_X + 48,
      FLOOR - 88,
      tip > 0 ? '+' + gained + ' (+' + tip + ' TIP)' : '+' + gained + ' SERVED!',
      COLORS.signal
    );
    playTone('serve');
    if (orderIndex >= orders.length) {
      completeLevel();
    } else {
      setMessage('Order delivered (+' + gained + '). Next: ' + currentRecipe().label + '.');
      syncHud();
    }
  } else {
    const expected = currentRecipe();
    const given = cup.map((id) => stationById(id).label).join(' + ');
    cup = [];
    hatchFlash = 0.5;
    hatchFlashColor = COLORS.hazard;
    screenShake = 0.24;
    hazardPulse = 0.45;
    addFloatingText(HATCH_X + 48, FLOOR - 88, 'WRONG ORDER! -1', COLORS.hazard);
    damageSatisfaction('Wrong drink — ' + given + ' is not ' + expected.label + ' (' + expected.items.map((id) => stationById(id).label).join(' + ') + ').');
    playTone('bad');
    spawnParticles(HATCH_X + 46, FLOOR - 60, COLORS.hazard, 12);
  }
}

function damageSatisfaction(reason) {
  if (runState !== 'play') return;
  satisfaction -= 1;
  if (satisfaction <= 0) {
    satisfaction = 0;
    failShift('The room emptied out. ' + reason);
    return;
  }
  patience = level.patience;
  hurryWarned = false;
  setMessage(reason + ' -1 satisfaction.');
  syncHud();
}

function completeLevel() {
  score += Math.floor(timeLeft) * 8;
  if (levelIndex === 0) {
    score += 600;
    saveBest();
    loadLevel(1);
    setMessage('Training shift cleared. Rush hour begins — orders now expire.');
    banner = { text: 'Rush Hour', timer: 2.2 };
  } else {
    score += 1000 + satisfaction * 150;
    saveBest();
    runState = 'win';
    setMessage('Shift complete. Six orders out, room happy. Press R to run it again.');
    playTone('win');
    syncHud();
  }
}

function failShift(reason) {
  if (runState !== 'play') return;
  runState = 'fail';
  saveBest();
  setMessage(reason + ' Press R to retry the shift.');
  playTone('bad');
  syncHud();
}

function updateMovement(dt) {
  const direction = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (direction !== 0) player.facing = direction;
  player.x = clamp(player.x + direction * SPEED * dt, 18, W - PLAYER_W - 18);
}

function blocked(playerRect, blocker) {
  return playerRect.x < blocker.x + blocker.w &&
    playerRect.x + playerRect.w > blocker.x &&
    playerRect.y < FLOOR - 10 &&
    playerRect.y + playerRect.h > FLOOR - blocker.h;
}

function updateBlockers(dt) {
  if (blockerGrace > 0) return;
  for (const blocker of level.blockers) {
    blocker.x += blocker.dir * blocker.speed * dt;
    if (blocker.x <= blocker.min) {
      blocker.x = blocker.min;
      blocker.dir = 1;
    }
    if (blocker.x >= blocker.max) {
      blocker.x = blocker.max;
      blocker.dir = -1;
    }
    if (player.invuln > 0) continue;
    const rect = { x: player.x, y: FLOOR - PLAYER_H, w: PLAYER_W, h: PLAYER_H };
    if (blocked(rect, blocker)) {
      const impactX = playerCenter();
      const spilled = cup.length > 0;
      player.invuln = 1.4;
      player.x = clamp(player.x - player.facing * 46, 18, W - PLAYER_W - 18);
      if (spilled) cup.pop();
      screenShake = 0.22;
      hazardPulse = 0.42;
      if (!REDUCE_MOTION) {
        impactRings.push({ x: impactX, y: FLOOR - 24, life: 0.38, maxLife: 0.38 });
      }
      spawnParticles(impactX, FLOOR - 30, COLORS.hazard, 10);
      spawnParticles(impactX, FLOOR - 12, COLORS.cream, 5);
      addFloatingText(impactX, FLOOR - PLAYER_H - 22, spilled ? 'SPILL! -1' : 'STRUCK! -1', COLORS.hazard);
      playTone('bad');
      damageSatisfaction('A trolley struck the counter and spilled your cup.');
    }
  }
}

function updatePatience(dt) {
  if (level.patience <= 0) return;
  patience -= dt;
  if (!hurryWarned && patience > 0 && patience / level.patience <= 0.28) {
    hurryWarned = true;
    playTone('pick');
  }
  if (patience <= 0) {
    patience = level.patience;
    hurryWarned = false;
    cup = [];
    screenShake = 0.18;
    hazardPulse = 0.4;
    addFloatingText(246, 168, 'ORDER EXPIRED! -1', COLORS.hazard);
    playTone('bad');
    damageSatisfaction('An order expired before it reached the hatch.');
  }
}

function updateParticles(dt) {
  for (const particle of particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 260 * dt;
  }
  particles = particles.filter((particle) => particle.life > 0);
}

function updateEffects(dt) {
  for (const id of Object.keys(stationPulses)) {
    stationPulses[id] = Math.max(0, stationPulses[id] - dt);
    if (stationPulses[id] <= 0) delete stationPulses[id];
  }
  for (const arc of collectArcs) {
    arc.progress += dt / arc.duration;
    arc.tx = playerCenter();
  }
  collectArcs = collectArcs.filter((arc) => arc.progress < 1);

  for (const item of floatingTexts) {
    item.life -= dt;
    item.y += item.vy * dt;
  }
  floatingTexts = floatingTexts.filter((item) => item.life > 0);

  for (const ring of impactRings) {
    ring.life -= dt;
  }
  impactRings = impactRings.filter((ring) => ring.life > 0);
}

function update(dt) {
  banner.timer = Math.max(0, banner.timer - dt);
  hatchFlash = Math.max(0, hatchFlash - dt);
  hatchBell = Math.max(0, hatchBell - dt);
  screenShake = Math.max(0, screenShake - dt);
  hazardPulse = Math.max(0, hazardPulse - dt);
  scoreGainTimer = Math.max(0, scoreGainTimer - dt);
  blockerGrace = Math.max(0, blockerGrace - dt);

  if (runState === 'play') {
    elapsed += dt;
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      failShift('The shift ran out of time with orders still on the rail.');
    } else {
      updateMovement(dt);
      player.invuln = Math.max(0, player.invuln - dt);
      updateBlockers(dt);
      updatePatience(dt);
    }
  }

  updateParticles(dt);
  updateEffects(dt);
  syncHud();
}

function drawBackground() {
  ctx.fillStyle = COLORS.wall;
  ctx.fillRect(0, 0, W, FLOOR);

  // Subtle tile grid above the dado rail and vertical wood slats below
  ctx.strokeStyle = COLORS.wallLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < W; x += 64) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, FLOOR);
  }
  for (let y = 188; y < 356; y += 36) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
  }
  ctx.stroke();

  // Warm wainscot paneling behind the stations
  ctx.fillStyle = '#262018';
  ctx.fillRect(0, 356, W, FLOOR - 356);
  ctx.fillStyle = '#4f4132';
  ctx.fillRect(0, 354, W, 4);
  ctx.fillStyle = 'rgba(23, 19, 16, 0.25)';
  ctx.fillRect(0, 358, W, 6);
  for (let x = 16; x < W; x += 32) {
    ctx.fillStyle = 'rgba(239, 230, 213, 0.03)';
    ctx.fillRect(x, 364, 1, FLOOR - 368);
  }

  // Ticket rail shadow band
  ctx.fillStyle = COLORS.wallLight;
  ctx.fillRect(0, 168, W, 2);
  ctx.fillStyle = 'rgba(23, 19, 16, 0.16)';
  ctx.fillRect(0, 172, W, 10);

  // Warm oak floor planks
  ctx.fillStyle = COLORS.floor;
  ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.fillStyle = COLORS.floorTop;
  ctx.fillRect(0, FLOOR, W, 5);
  ctx.fillStyle = 'rgba(23, 19, 16, 0.28)';
  ctx.fillRect(0, FLOOR + 5, W, 3);
  ctx.fillStyle = 'rgba(23, 19, 16, 0.2)';
  for (let x = 24; x < W; x += 96) {
    ctx.fillRect(x, FLOOR + 12, 2, H - FLOOR - 12);
    ctx.fillRect(x + 48, FLOOR + 34, 2, H - FLOOR - 34);
  }
  ctx.fillRect(0, FLOOR + 34, W, 2);
}

function drawWallDecor() {
  // Pendant lamps casting soft warm light cones
  for (const lx of [226, 484, 780]) {
    ctx.fillStyle = 'rgba(217, 164, 65, 0.045)';
    ctx.beginPath();
    ctx.moveTo(lx - 14, 24);
    ctx.lineTo(lx + 14, 24);
    ctx.lineTo(lx + 86, 354);
    ctx.lineTo(lx - 86, 354);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.wallLine;
    ctx.fillRect(lx - 1, 0, 2, 16);
    ctx.fillStyle = COLORS.brass;
    ctx.beginPath();
    ctx.moveTo(lx - 16, 26);
    ctx.lineTo(lx + 16, 26);
    ctx.lineTo(lx + 8, 15);
    ctx.lineTo(lx - 8, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 242, 200, 0.65)';
    ctx.fillRect(lx - 6, 26, 12, 3);
  }

  // Framed cafe chalkboard menu
  const bx = 352;
  const by = 210;
  const bw = 256;
  const bh = 114;
  ctx.fillStyle = '#534332';
  ctx.fillRect(bx - 5, by - 5, bw + 10, bh + 10);
  ctx.fillStyle = '#1d2420';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = 'rgba(239, 230, 213, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 6.5, by + 6.5, bw - 13, bh - 13);

  ctx.fillStyle = COLORS.brass;
  ctx.font = '600 10px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HOUSE ROAST & POUR MENU', bx + bw / 2, by + 24);
  ctx.fillStyle = 'rgba(239, 230, 213, 0.2)';
  ctx.fillRect(bx + 24, by + 31, bw - 48, 1);

  const menuItems = [
    ['Espresso', 'Beans + Water'],
    ['Latte', 'Beans + Milk'],
    ['Mocha', 'Cocoa + Milk'],
    ['Cacao Tea', 'Water + Cocoa']
  ];
  ctx.font = '10px Consolas, monospace';
  for (let i = 0; i < menuItems.length; i++) {
    const rowY = by + 48 + i * 17;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.cream;
    ctx.fillText(menuItems[i][0], bx + 22, rowY);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(menuItems[i][1], bx + bw - 22, rowY);
  }
  ctx.textAlign = 'left';

  // Brass wall clock
  const cx = 858;
  const cy = 258;
  ctx.fillStyle = COLORS.brass;
  ctx.beginPath();
  ctx.arc(cx, cy, 35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.wallLine;
  ctx.beginPath();
  ctx.arc(cx, cy, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.ticketDim;
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = COLORS.mutedDark;
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? 20 : 24;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * 26, cy + Math.sin(angle) * 26);
    ctx.stroke();
  }
  const minuteAngle = (elapsed / 3600) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = COLORS.mutedDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(minuteAngle) * 13, cy + Math.sin(minuteAngle) * 13);
  ctx.stroke();

  const seconds = (elapsed % 60) / 60 * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(seconds) * 18, cy + Math.sin(seconds) * 18);
  ctx.stroke();
  ctx.fillStyle = COLORS.accent;
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Shelves with mugs, brackets, and a small potted cafe plant
  for (const shelf of [{ x: 58, w: 190 }, { x: 690, w: 160 }]) {
    ctx.fillStyle = '#5a4937';
    ctx.fillRect(shelf.x, 333, shelf.w, 6);
    ctx.fillStyle = COLORS.wallLine;
    ctx.fillRect(shelf.x + 14, 339, 5, 10);
    ctx.fillRect(shelf.x + shelf.w - 19, 339, 5, 10);

    for (let i = 0; i < 3; i++) {
      const mx = shelf.x + 24 + i * 52;
      if (shelf.x < 100 && i === 0) {
        // Potted plant on left shelf
        ctx.fillStyle = COLORS.accentDark;
        ctx.fillRect(mx, 314, 22, 19);
        ctx.fillStyle = COLORS.accent;
        ctx.fillRect(mx - 2, 311, 26, 4);
        ctx.fillStyle = COLORS.signal;
        ctx.beginPath();
        ctx.arc(mx + 6, 305, 6, 0, Math.PI * 2);
        ctx.arc(mx + 15, 303, 7, 0, Math.PI * 2);
        ctx.arc(mx + 11, 297, 5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.fillStyle = i % 2 === 0 ? COLORS.wallLight : '#4d4133';
      ctx.fillRect(mx, 307, 20, 26);
      ctx.fillStyle = COLORS.mutedDark;
      ctx.fillRect(mx, 307, 20, 4);
      ctx.strokeStyle = COLORS.mutedDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx + 22, 319, 5, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    }
  }
}

function drawTickets() {
  // Overhead brass & steel ticket rail
  ctx.fillStyle = '#3c342b';
  ctx.fillRect(118, 34, 724, 9);
  ctx.fillStyle = COLORS.brass;
  ctx.fillRect(118, 34, 724, 2);

  for (let i = 0; i < 3; i++) {
    const key = orders[orderIndex + i];
    if (!key) continue;
    const recipe = RECIPES[key];
    const x = 148 + i * 210;
    const y = 46;
    const w = 196;
    const h = 104;
    const isCurrent = i === 0;

    // Rail clip holding the ticket
    ctx.fillStyle = COLORS.steel;
    ctx.fillRect(x + w / 2 - 14, 30, 28, 18);
    ctx.fillStyle = COLORS.brass;
    ctx.fillRect(x + w / 2 - 10, 32, 20, 4);

    // Card drop shadow & paper body
    ctx.fillStyle = 'rgba(15, 12, 10, 0.42)';
    ctx.fillRect(x + 4, y + 5, w, h);
    ctx.fillStyle = isCurrent ? COLORS.ticket : COLORS.ticketDim;
    ctx.fillRect(x, y, w, h);

    // Left priority strip + active outline
    ctx.fillStyle = isCurrent ? COLORS.accent : COLORS.wallLine;
    ctx.fillRect(x, y, 6, h);
    if (isCurrent) {
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    }

    // Status pill & ticket number
    ctx.fillStyle = isCurrent ? COLORS.accentDark : '#b8a991';
    ctx.fillRect(x + 14, y + 10, isCurrent ? 78 : 56, 15);
    ctx.fillStyle = isCurrent ? COLORS.cream : COLORS.ink;
    ctx.font = '600 9px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(isCurrent ? 'NOW SERVING' : 'QUEUED', x + 19, y + 20);

    ctx.fillStyle = COLORS.mutedDark;
    ctx.textAlign = 'right';
    ctx.fillText('#' + String(orderIndex + i + 1).padStart(2, '0'), x + w - 12, y + 20);
    ctx.textAlign = 'left';

    // Drink title
    ctx.fillStyle = COLORS.ink;
    ctx.font = '700 17px "Segoe UI", Arial, sans-serif';
    ctx.fillText(recipe.label, x + 14, y + 44);

    // Mini cup preview on the active ticket
    if (isCurrent) {
      const mx = x + w - 34;
      const my = y + 30;
      ctx.fillStyle = '#e4d6bf';
      ctx.fillRect(mx, my, 20, 18);
      ctx.strokeStyle = COLORS.mutedDark;
      ctx.lineWidth = 1;
      ctx.strokeRect(mx + 0.5, my + 0.5, 19, 17);
      ctx.fillStyle = stationById(recipe.items[0]).color;
      ctx.fillRect(mx + 2, my + 9, 16, 7);
      ctx.fillStyle = stationById(recipe.items[1]).color;
      ctx.fillRect(mx + 2, my + 2, 16, 7);
    }

    // Ingredient pills (highlighting matched ingredients in the held cup for current order)
    const remainingHeld = isCurrent ? cup.slice() : [];
    for (let j = 0; j < recipe.items.length; j++) {
      const itemId = recipe.items[j];
      const station = stationById(itemId);
      const matchIdx = remainingHeld.indexOf(itemId);
      const matched = isCurrent && matchIdx !== -1;
      if (matched) remainingHeld.splice(matchIdx, 1);

      const dx = x + 14 + j * 88;
      const dy = y + 54;
      ctx.fillStyle = matched ? 'rgba(127, 176, 155, 0.25)' : 'rgba(23, 19, 16, 0.06)';
      ctx.fillRect(dx, dy, 82, 20);
      ctx.strokeStyle = matched ? COLORS.signal : 'rgba(136, 122, 102, 0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(dx + 0.5, dy + 0.5, 81, 19);

      ctx.fillStyle = station.color;
      ctx.fillRect(dx + 5, dy + 4, 11, 11);
      ctx.strokeStyle = COLORS.mutedDark;
      ctx.strokeRect(dx + 5.5, dy + 4.5, 10, 10);

      ctx.fillStyle = COLORS.ink;
      ctx.font = '600 9px Consolas, monospace';
      ctx.fillText(station.label, dx + 20, dy + 13);
    }

    if (isCurrent && level.patience > 0) {
      const ratio = clamp(patience / level.patience, 0, 1);
      ctx.fillStyle = '#c8b89f';
      ctx.fillRect(x + 14, y + 83, w - 28, 8);
      ctx.fillStyle = ratio < 0.3 ? COLORS.hazard : COLORS.signal;
      ctx.fillRect(x + 14, y + 83, (w - 28) * ratio, 8);
      ctx.strokeStyle = 'rgba(23, 19, 16, 0.2)';
      ctx.strokeRect(x + 14.5, y + 83.5, w - 29, 7);
      if (ratio < 0.28) {
        const blink = REDUCE_MOTION || Math.floor(elapsed * 5) % 2 === 0;
        ctx.fillStyle = blink ? COLORS.hazard : COLORS.accentDark;
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'right';
        ctx.fillText('HURRY!', x + w - 42, y + 20);
        ctx.textAlign = 'left';
      }
    } else if (isCurrent) {
      ctx.fillStyle = COLORS.mutedDark;
      ctx.font = '9px Consolas, monospace';
      ctx.fillText('TRAINING PACE — NO TIMER', x + 14, y + 91);
    }
  }
}

function drawStations() {
  for (const station of STATIONS) {
    const inRange = runState === 'play' && Math.abs(playerCenter() - station.x) <= REACH;
    const pulse = stationPulses[station.id] || 0;
    const lift = !REDUCE_MOTION && pulse > 0 ? Math.sin((pulse / 0.3) * Math.PI) * 6 : 0;
    const x = station.x;

    // Floor reach pad
    ctx.fillStyle = inRange ? 'rgba(201, 106, 69, 0.22)' : 'rgba(239, 230, 213, 0.06)';
    ctx.fillRect(x - REACH, FLOOR + 6, REACH * 2, 6);
    ctx.fillStyle = inRange ? COLORS.accent : 'rgba(239, 230, 213, 0.2)';
    ctx.fillRect(x - REACH, FLOOR + 9, REACH * 2, 2);

    ctx.save();
    if (lift > 0) ctx.translate(0, -lift);

    // Canister pedestal & shadow
    ctx.fillStyle = 'rgba(23, 19, 16, 0.45)';
    ctx.fillRect(x - 42, 466, 84, 4);
    ctx.fillStyle = '#332b22';
    ctx.fillRect(x - 38, 400, 76, 70);
    ctx.fillStyle = '#473c2f';
    ctx.fillRect(x - 38, 400, 76, 3);

    // Colored canister body with specular highlight
    ctx.fillStyle = station.color;
    ctx.fillRect(x - 30, 408, 60, 42);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x - 27, 410, 8, 38);
    ctx.fillStyle = 'rgba(23, 19, 16, 0.22)';
    ctx.fillRect(x - 30, 408, 60, 5);
    ctx.fillRect(x + 22, 408, 8, 42);

    // Station-specific canister top & fixture details
    ctx.fillStyle = '#5c4c3a';
    ctx.fillRect(x - 36, 394, 72, 8);
    ctx.fillStyle = COLORS.brass;
    ctx.fillRect(x - 34, 394, 68, 2);

    if (station.id === 'beans') {
      // Hopper cone + coffee bean specks
      ctx.fillStyle = '#4d3a29';
      ctx.beginPath();
      ctx.moveTo(x - 24, 394);
      ctx.lineTo(x - 16, 376);
      ctx.lineTo(x + 16, 376);
      ctx.lineTo(x + 24, 394);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2d1c12';
      ctx.fillRect(x - 18, 373, 36, 4);
      ctx.fillStyle = '#3f2618';
      ctx.beginPath();
      ctx.arc(x - 7, 425, 4, 0, Math.PI * 2);
      ctx.arc(x + 4, 429, 4, 0, Math.PI * 2);
      ctx.arc(x + 9, 421, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (station.id === 'milk') {
      // Chilled dispenser cap & pouring spout
      ctx.fillStyle = '#d7d1c5';
      ctx.fillRect(x - 14, 381, 28, 13);
      ctx.fillStyle = COLORS.signal;
      ctx.fillRect(x - 10, 385, 20, 4);
      ctx.fillStyle = '#cfc7b8';
      ctx.fillRect(x + 14, 387, 10, 4);
      ctx.fillRect(x + 21, 387, 4, 8);
    } else if (station.id === 'water') {
      // Brass boiler dome & sight glass gauge
      ctx.fillStyle = '#5b7985';
      ctx.beginPath();
      ctx.arc(x, 394, 17, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.brass;
      ctx.fillRect(x - 4, 373, 8, 5);
      ctx.fillStyle = '#223138';
      ctx.fillRect(x + 10, 414, 7, 28);
      ctx.fillStyle = '#a7d2e0';
      ctx.fillRect(x + 12, 418, 3, 20);
    } else if (station.id === 'cocoa') {
      // Shaker tin lid & cocoa emblem stripe
      ctx.fillStyle = '#7b553d';
      ctx.fillRect(x - 18, 382, 36, 12);
      ctx.fillStyle = COLORS.brass;
      ctx.fillRect(x - 18, 382, 36, 3);
      ctx.fillStyle = '#8b5e42';
      ctx.fillRect(x - 24, 423, 48, 6);
    }

    // Label nameplate
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(x - 38, 450, 76, 20);
    ctx.strokeStyle = inRange ? COLORS.accent : '#4e4234';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 37.5, 450.5, 75, 19);
    ctx.fillStyle = inRange ? COLORS.accent : COLORS.cream;
    ctx.font = '600 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(station.label, x, 464);

    if (inRange) {
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(x - 38, 391, 76, 3);
      if (cup.length < 2) {
        ctx.fillStyle = COLORS.ink;
        ctx.fillRect(x - 28, 354, 56, 16);
        ctx.strokeStyle = COLORS.accent;
        ctx.strokeRect(x - 27.5, 354.5, 55, 15);
        ctx.fillStyle = COLORS.cream;
        ctx.font = '600 9px Consolas, monospace';
        ctx.fillText('SPACE', x, 365);
      }
    }
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

function drawHatch() {
  const inRange = runState === 'play' && playerCenter() >= HATCH_X + 8;
  const flashAlpha = clamp(hatchFlash / 0.5, 0, 1);

  // Hatch floor zone indicator
  ctx.fillStyle = inRange ? 'rgba(127, 176, 155, 0.22)' : 'rgba(239, 230, 213, 0.06)';
  ctx.fillRect(HATCH_X + 4, FLOOR + 6, 88, 6);

  ctx.fillStyle = '#3a3227';
  ctx.fillRect(HATCH_X, 392, 96, 78);
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(HATCH_X + 10, 404, 76, 66);

  // Warm illuminated pass-through glow when served or hazard glow on wrong drink
  if (hatchFlash > 0) {
    ctx.fillStyle = hatchFlashColor === COLORS.signal
      ? 'rgba(127, 176, 155, ' + (0.28 * flashAlpha).toFixed(3) + ')'
      : 'rgba(212, 87, 63, ' + (0.34 * flashAlpha).toFixed(3) + ')';
    ctx.fillRect(HATCH_X + 10, 404, 76, 66);
  }

  ctx.fillStyle = inRange ? COLORS.accent : COLORS.accentDark;
  ctx.fillRect(HATCH_X, 392, 96, 8);
  ctx.fillStyle = COLORS.brass;
  ctx.fillRect(HATCH_X, 392, 96, 2);
  ctx.fillStyle = COLORS.accentDark;
  ctx.fillRect(HATCH_X + 10, 462, 76, 4);

  // Service bell on the counter edge
  const bellLift = !REDUCE_MOTION && hatchBell > 0 ? Math.abs(Math.sin(hatchBell * 24)) * 3 : 0;
  const bellX = HATCH_X + 78;
  const bellY = 392 - bellLift;
  ctx.fillStyle = COLORS.steelDark;
  ctx.fillRect(bellX - 9, 390, 18, 2);
  ctx.fillStyle = COLORS.brass;
  ctx.beginPath();
  ctx.arc(bellX, bellY - 2, 7, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(bellX - 1, bellY - 11, 2, 3);

  if (hatchBell > 0 && !REDUCE_MOTION) {
    const ringProgress = 1 - hatchBell / 0.55;
    ctx.save();
    ctx.globalAlpha = clamp(1 - ringProgress, 0, 1);
    ctx.strokeStyle = COLORS.brass;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bellX, bellY - 5, 10 + ringProgress * 16, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();
  }

  if (hatchFlash > 0) {
    ctx.save();
    ctx.globalAlpha = flashAlpha;
    ctx.strokeStyle = hatchFlashColor;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(HATCH_X + 6, 398, 84, 68);
    ctx.restore();
  }

  ctx.fillStyle = inRange ? COLORS.signal : COLORS.muted;
  ctx.font = '600 10px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SERVE', HATCH_X + 40, 385);
  if (inRange && cup.length > 0) {
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(HATCH_X + 12, 354, 68, 16);
    ctx.strokeStyle = cupMatchesCurrent() ? COLORS.signal : COLORS.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(HATCH_X + 12.5, 354.5, 67, 15);
    ctx.fillStyle = COLORS.cream;
    ctx.font = '600 9px Consolas, monospace';
    ctx.fillText('SPACE', HATCH_X + 46, 365);
  }
  ctx.textAlign = 'left';
}

function drawPlayer() {
  if (!player) return;
  const top = FLOOR - PLAYER_H;
  const cx = playerCenter();
  const flicker = player.invuln > 0 && !REDUCE_MOTION && Math.floor(player.invuln * 14) % 2 === 0;

  ctx.save();
  if (flicker) ctx.globalAlpha = 0.45;
  if (player.invuln > 0) {
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, top + PLAYER_H / 2, 26, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = COLORS.steelDark;
  ctx.fillRect(cx - 10, FLOOR - 17, 7, 17);
  ctx.fillRect(cx + 3, FLOOR - 17, 7, 17);

  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(cx - 14, top + 22, 28, 29);

  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(cx - 10, top + 31, 20, 22);
  ctx.fillStyle = COLORS.accentDark;
  ctx.fillRect(cx - 10, top + 31, 2, 22);
  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(cx - 4, top + 31, 8, 5);

  ctx.fillStyle = '#c99a76';
  ctx.beginPath();
  ctx.arc(cx, top + 13, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2119';
  ctx.beginPath();
  ctx.arc(cx, top + 10, 10, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(cx + (player.facing > 0 ? 4 : -6), top + 12, 2, 2);

  if (cup.length > 0) {
    const matches = cupMatchesCurrent();
    const full = cup.length === 2;
    const cupX = cx - 15;
    const cupY = top - 23;

    // Saucer
    ctx.fillStyle = COLORS.cream;
    ctx.fillRect(cx - 19, cupY + 18, 38, 3);
    ctx.fillStyle = COLORS.mutedDark;
    ctx.fillRect(cx - 14, cupY + 21, 28, 1);

    // Porcelain cup body
    ctx.fillStyle = COLORS.ticket;
    ctx.fillRect(cupX, cupY, 30, 18);
    ctx.strokeStyle = full ? (matches ? COLORS.signal : COLORS.hazard) : COLORS.mutedDark;
    ctx.lineWidth = full ? 1.8 : 1;
    ctx.strokeRect(cupX + 0.5, cupY + 0.5, 29, 17);

    // Cup handle
    ctx.strokeStyle = COLORS.ticket;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cupX + 32, cupY + 9, 4.5, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    // Layered ingredient liquid fill
    if (cup[0]) {
      ctx.fillStyle = stationById(cup[0]).color;
      ctx.fillRect(cupX + 3, cupY + 10, 24, 6);
    }
    if (cup[1]) {
      ctx.fillStyle = stationById(cup[1]).color;
      ctx.fillRect(cupX + 3, cupY + 3, 24, 7);
    } else {
      ctx.fillStyle = 'rgba(23, 19, 16, 0.12)';
      ctx.fillRect(cupX + 3, cupY + 3, 24, 7);
    }

    // Gentle rising steam wisps
    if (!REDUCE_MOTION) {
      const wave = Math.sin(elapsed * 6) * 2;
      ctx.strokeStyle = 'rgba(239, 230, 213, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cupY - 2);
      ctx.lineTo(cx - 5 + wave, cupY - 9);
      ctx.moveTo(cx + 5, cupY - 3);
      ctx.lineTo(cx + 5 - wave, cupY - 10);
      ctx.stroke();
    }

    if (full) {
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(cx - 26, cupY - 22, 52, 14);
      ctx.strokeStyle = matches ? COLORS.signal : COLORS.hazard;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 25.5, cupY - 21.5, 51, 13);
      ctx.fillStyle = matches ? COLORS.signal : COLORS.hazard;
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(matches ? 'READY' : 'DUMP [Q]', cx, cupY - 12);
      ctx.textAlign = 'left';
    }
  }
  ctx.restore();
  if (player.invuln > 0) {
    const invRatio = clamp(player.invuln / 1.4, 0, 1);
    ctx.fillStyle = 'rgba(23, 19, 16, 0.65)';
    ctx.fillRect(cx - 16, FLOOR + 11, 32, 4);
    ctx.fillStyle = COLORS.brass;
    ctx.fillRect(cx - 16, FLOOR + 11, 32 * invRatio, 4);
  }
}

function drawCupTray() {
  const x = 18;
  const y = 46;
  const w = 112;
  const h = 104;
  ctx.fillStyle = 'rgba(23, 19, 16, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.wallLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.fillStyle = COLORS.brass;
  ctx.font = '600 9px Consolas, monospace';
  ctx.fillText('YOUR CUP', x + 10, y + 18);

  for (let i = 0; i < 2; i++) {
    const sy = y + 28 + i * 28;
    const ingId = cup[i];
    ctx.fillStyle = ingId ? 'rgba(239, 230, 213, 0.08)' : 'rgba(239, 230, 213, 0.03)';
    ctx.fillRect(x + 10, sy, w - 20, 22);
    ctx.strokeStyle = ingId ? COLORS.mutedDark : 'rgba(70, 59, 46, 0.6)';
    ctx.strokeRect(x + 10.5, sy + 0.5, w - 21, 21);
    if (ingId) {
      const station = stationById(ingId);
      ctx.fillStyle = station.color;
      ctx.fillRect(x + 15, sy + 5, 12, 12);
      ctx.fillStyle = COLORS.cream;
      ctx.font = '600 10px Consolas, monospace';
      ctx.fillText(station.label, x + 33, sy + 15);
    } else {
      ctx.fillStyle = COLORS.mutedDark;
      ctx.font = '9px Consolas, monospace';
      ctx.fillText('SLOT ' + (i + 1), x + 16, sy + 14);
    }
  }

  ctx.font = '600 9px Consolas, monospace';
  if (cup.length === 2) {
    const matches = cupMatchesCurrent();
    ctx.fillStyle = matches ? COLORS.signal : COLORS.hazard;
    ctx.fillText(matches ? 'SERVE AT HATCH' : 'PRESS Q TO DUMP', x + 10, y + 96);
  } else {
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(cup.length + ' / 2 ADDED', x + 10, y + 96);
  }
}

function drawBlockers() {
  if (level.blockers.length > 0) {
    // Draw trolley patrol lane track & turn-around markers along the floor
    ctx.fillStyle = 'rgba(212, 87, 63, 0.12)';
    ctx.fillRect(110, FLOOR + 15, 798 - 110, 4);
    for (const blocker of level.blockers) {
      ctx.fillStyle = 'rgba(217, 164, 65, 0.35)';
      ctx.fillRect(blocker.min, FLOOR + 13, 3, 8);
      ctx.fillRect(blocker.max + blocker.w - 3, FLOOR + 13, 3, 8);
    }
  }
  for (const blocker of level.blockers) {
    const moving = blockerGrace <= 0 && runState === 'play';
    const bob = moving && !REDUCE_MOTION ? Math.abs(Math.sin(blocker.x * 0.11)) * 1.6 : 0;
    const y = FLOOR - blocker.h - bob;

    // Ground shadow
    ctx.fillStyle = 'rgba(23, 19, 16, 0.42)';
    ctx.fillRect(blocker.x + 2, FLOOR - 2, blocker.w - 4, 4);

    // Trailing push handle
    const handleX = blocker.dir > 0 ? blocker.x - 6 : blocker.x + blocker.w;
    ctx.fillStyle = COLORS.muted;
    ctx.fillRect(handleX, y + 3, 6, 3);
    ctx.fillRect(blocker.dir > 0 ? handleX : handleX + 3, y + 3, 3, 12);

    // Stacked service ware on top tray (visual only)
    ctx.fillStyle = COLORS.cream;
    ctx.fillRect(blocker.x + 10, y - 7, 12, 7);
    ctx.fillStyle = COLORS.brass;
    ctx.fillRect(blocker.x + 28, y - 9, 14, 9);
    ctx.fillStyle = COLORS.mutedDark;
    ctx.fillRect(blocker.x + 30, y - 11, 10, 2);

    // Steel cart frame & hazard bumper
    ctx.fillStyle = COLORS.steel;
    ctx.fillRect(blocker.x, y, blocker.w, blocker.h - 8);
    ctx.fillStyle = COLORS.hazard;
    ctx.fillRect(blocker.x, y, blocker.w, 6);
    ctx.fillStyle = COLORS.steelDark;
    ctx.fillRect(blocker.x + 6, y + 10, blocker.w - 12, blocker.h - 24);

    // Directional chevron on side panel
    const midX = blocker.x + blocker.w / 2;
    const midY = y + 17;
    ctx.strokeStyle = moving ? COLORS.brass : COLORS.mutedDark;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(midX - 4 * blocker.dir, midY - 4);
    ctx.lineTo(midX + 4 * blocker.dir, midY);
    ctx.lineTo(midX - 4 * blocker.dir, midY + 4);
    ctx.stroke();

    // Rotating caster wheels
    const wheelAngle = blocker.x * 0.16;
    for (const wx of [blocker.x + 12, blocker.x + blocker.w - 12]) {
      const wy = FLOOR - 5;
      ctx.fillStyle = COLORS.muted;
      ctx.beginPath();
      ctx.arc(wx, wy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.steelDark;
      ctx.beginPath();
      ctx.arc(wx, wy, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(wheelAngle) * 4.5, wy + Math.sin(wheelAngle) * 4.5);
      ctx.lineTo(wx - Math.cos(wheelAngle) * 4.5, wy - Math.sin(wheelAngle) * 4.5);
      ctx.stroke();
    }
  }
  if (blockerGrace > 0 && runState === 'play') {
    ctx.fillStyle = COLORS.brass;
    ctx.font = '600 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TROLLEYS MOVING IN ' + blockerGrace.toFixed(1) + 's', W / 2, 364);
    ctx.textAlign = 'left';
  }
}

function drawParticles() {
  for (const particle of particles) {
    ctx.globalAlpha = clamp(particle.life * 2, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, 3, 3);
  }
  ctx.globalAlpha = 1;
}

function drawOverlay() {
  if (runState === 'play') return;
  ctx.fillStyle = 'rgba(23, 19, 16, 0.78)';
  ctx.fillRect(0, 0, W, H);

  const cw = 390;
  const ch = 196;
  const cx = W / 2 - cw / 2;
  const cy = H / 2 - ch / 2;
  ctx.fillStyle = '#262019';
  ctx.fillRect(cx, cy, cw, ch);
  ctx.fillStyle = runState === 'win' ? COLORS.signal : COLORS.hazard;
  ctx.fillRect(cx, cy, cw, 4);
  ctx.strokeStyle = COLORS.wallLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);

  ctx.textAlign = 'center';
  ctx.fillStyle = runState === 'win' ? COLORS.signal : COLORS.hazard;
  ctx.font = '700 32px "Segoe UI", Arial, sans-serif';
  ctx.fillText(runState === 'win' ? 'Shift Complete' : 'Shift Failed', W / 2, cy + 52);

  ctx.fillStyle = COLORS.cream;
  ctx.font = '600 14px Consolas, monospace';
  if (runState === 'win') {
    ctx.fillText('SCORE ' + padScore(score) + '   |   BEST ' + padScore(bestScore), W / 2, cy + 88);
    if (isNewBest) {
      ctx.fillStyle = COLORS.brass;
      ctx.font = '700 11px Consolas, monospace';
      ctx.fillText('NEW PERSONAL BEST!', W / 2, cy + 110);
    }
    ctx.fillStyle = COLORS.signal;
    ctx.font = '12px Consolas, monospace';
    ctx.fillText('Satisfaction kept: ' + satisfaction + ' / 3', W / 2, cy + 134);
  } else {
    ctx.fillText('Orders delivered: ' + orderIndex + '   |   Score: ' + padScore(score), W / 2, cy + 92);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '12px Consolas, monospace';
    ctx.fillText('Best score: ' + padScore(bestScore), W / 2, cy + 118);
  }

  ctx.fillStyle = COLORS.muted;
  ctx.font = '12px Consolas, monospace';
  ctx.fillText('Press R to restart', W / 2, cy + 168);
  ctx.textAlign = 'left';
}

function drawBanner() {
  if (banner.timer <= 0) return;
  const alpha = clamp(banner.timer, 0, 1);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(W / 2 - 190, 238, 380, 58);
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(W / 2 - 190, 238, 380, 3);
  ctx.fillStyle = COLORS.cream;
  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(banner.text, W / 2, 274);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

function drawEffects() {
  for (const ring of impactRings) {
    const progress = 1 - ring.life / ring.maxLife;
    ctx.save();
    ctx.globalAlpha = clamp(1 - progress, 0, 1);
    ctx.strokeStyle = COLORS.hazard;
    ctx.lineWidth = 2.5 - progress * 1.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 10 + progress * 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const arc of collectArcs) {
    const t = clamp(arc.progress, 0, 1);
    const x = arc.sx + (arc.tx - arc.sx) * t;
    const y = arc.sy + (arc.ty - arc.sy) * t - Math.sin(t * Math.PI) * 42;
    ctx.fillStyle = arc.color;
    ctx.beginPath();
    ctx.arc(x, y, 6 - t * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.cream;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (const item of floatingTexts) {
    ctx.save();
    ctx.globalAlpha = clamp(item.life / item.maxLife, 0, 1);
    ctx.font = '700 11px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(item.text, item.x + 1, item.y + 1);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, item.x, item.y);
    ctx.restore();
  }
  ctx.textAlign = 'left';
}

function drawSatisfactionHud() {
  const x = 852;
  const y = 46;
  const w = 90;
  const h = 44;
  ctx.fillStyle = 'rgba(23, 19, 16, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = satisfaction <= 1 ? COLORS.hazard : COLORS.wallLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 9px Consolas, monospace';
  ctx.fillText('ROOM MOOD', x + 10, y + 16);

  const pipColor = satisfaction === 3 ? COLORS.signal : satisfaction === 2 ? COLORS.brass : COLORS.hazard;
  for (let i = 0; i < 3; i++) {
    const px = x + 11 + i * 24;
    const py = y + 24;
    ctx.fillStyle = i < satisfaction ? pipColor : '#3a3126';
    ctx.fillRect(px, py, 19, 10);
    ctx.strokeStyle = 'rgba(239, 230, 213, 0.18)';
    ctx.strokeRect(px + 0.5, py + 0.5, 18, 9);
  }
}

function drawShiftClockHud() {
  const x = 852;
  const y = 98;
  const w = 90;
  const h = 52;
  const ratio = level && level.duration > 0 ? clamp(timeLeft / level.duration, 0, 1) : 1;
  const urgent = runState === 'play' && timeLeft <= 15;
  const warn = runState === 'play' && timeLeft <= 45 && !urgent;
  const barColor = urgent ? COLORS.hazard : warn ? COLORS.brass : COLORS.signal;

  ctx.fillStyle = 'rgba(23, 19, 16, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = urgent ? COLORS.hazard : COLORS.wallLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 9px Consolas, monospace';
  ctx.fillText('SHIFT TIME', x + 10, y + 16);

  ctx.fillStyle = urgent ? COLORS.hazard : COLORS.cream;
  ctx.font = '700 13px Consolas, monospace';
  ctx.fillText(formatTime(timeLeft), x + 10, y + 34);

  ctx.fillStyle = '#3a3126';
  ctx.fillRect(x + 10, y + 40, w - 20, 5);
  ctx.fillStyle = barColor;
  ctx.fillRect(x + 10, y + 40, (w - 20) * ratio, 5);
}

function getTrainingGuidance() {
  if (levelIndex !== 0 || runState !== 'play') return null;
  const recipe = currentRecipe();
  if (!recipe) return null;
  if (cupMatchesCurrent()) {
    return {
      targetX: HATCH_X + 48,
      targetY: 334,
      badge: 'SERVE',
      color: COLORS.signal,
      prompt: 'STEP 3: Deliver ' + recipe.label + ' at the SERVE hatch on the right'
    };
  }
  const remaining = recipe.items.slice();
  for (const id of cup) {
    const idx = remaining.indexOf(id);
    if (idx === -1) {
      return {
        targetX: null,
        targetY: 0,
        badge: null,
        color: COLORS.hazard,
        prompt: 'TIP: Cup does not match ' + recipe.label + ' — press Q to dump it'
      };
    }
    remaining.splice(idx, 1);
  }
  const nextStation = stationById(remaining[0]);
  return {
    targetX: nextStation.x,
    targetY: 334,
    badge: 'STEP ' + (cup.length + 1),
    color: COLORS.brass,
    prompt: 'STEP ' + (cup.length + 1) + ': Collect ' + nextStation.label + ' for ' + recipe.label + ' (' + recipe.items.map((id) => stationById(id).label).join(' + ') + ')'
  };
}

function drawTrainingGuide() {
  const guide = getTrainingGuidance();
  if (!guide) return;

  // Floating bobbing beacon above the next target station or hatch
  if (guide.targetX !== null) {
    const bob = REDUCE_MOTION ? 0 : Math.sin(elapsed * 5) * 4;
    const gy = guide.targetY + bob;
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(guide.targetX - 28, gy - 16, 56, 16);
    ctx.strokeStyle = guide.color;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(guide.targetX - 27.5, gy - 15.5, 55, 15);
    ctx.fillStyle = guide.color;
    ctx.font = '700 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(guide.badge, guide.targetX, gy - 5);

    ctx.beginPath();
    ctx.moveTo(guide.targetX - 5, gy + 2);
    ctx.lineTo(guide.targetX + 5, gy + 2);
    ctx.lineTo(guide.targetX, gy + 8);
    ctx.closePath();
    ctx.fill();
  }

  // Bottom counter guidance strip
  ctx.fillStyle = 'rgba(23, 19, 16, 0.78)';
  ctx.fillRect(18, H - 30, W - 36, 22);
  ctx.fillStyle = guide.color;
  ctx.fillRect(18, H - 30, 4, 22);
  ctx.fillStyle = COLORS.cream;
  ctx.font = '600 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TRAINING GUIDE  |  ' + guide.prompt, 30, H - 15);
}

function drawRushHourHud() {
  if (levelIndex !== 1 || runState !== 'play') return;
  const tipBonus = level.patience > 0 ? Math.round(40 * clamp(patience / level.patience, 0, 1)) : 0;
  const trolleyStatus = blockerGrace > 0
    ? 'TROLLEYS IN ' + blockerGrace.toFixed(1) + 's'
    : '2 TROLLEYS IN AISLE';
  ctx.fillStyle = 'rgba(23, 19, 16, 0.78)';
  ctx.fillRect(18, H - 30, W - 36, 22);
  ctx.fillStyle = blockerGrace > 0 ? COLORS.brass : COLORS.accent;
  ctx.fillRect(18, H - 30, 4, 22);
  ctx.fillStyle = COLORS.cream;
  ctx.font = '600 10px Consolas, monospace';
  ctx.fillText('RUSH HOUR  |  ' + trolleyStatus, 30, H - 15);
  ctx.textAlign = 'right';
  ctx.fillStyle = tipBonus >= 20 ? COLORS.signal : COLORS.brass;
  ctx.fillText('SPEED TIP BONUS: +' + tipBonus + ' PTS', W - 30, H - 15);
  ctx.textAlign = 'left';
}

function draw() {
  ctx.save();
  if (screenShake > 0 && !REDUCE_MOTION) {
    const mag = (screenShake / 0.24) * 5;
    const dx = Math.sin(elapsed * 95) * mag;
    const dy = Math.cos(elapsed * 80) * (mag * 0.6);
    ctx.translate(dx, dy);
  }
  drawBackground();
  drawWallDecor();
  drawCupTray();
  drawSatisfactionHud();
  drawShiftClockHud();
  drawTickets();
  drawStations();
  drawHatch();
  drawBlockers();
  drawPlayer();
  drawTrainingGuide();
  drawRushHourHud();
  drawParticles();
  drawEffects();
  ctx.restore();

  if (hazardPulse > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 87, 63, ' + clamp(hazardPulse * 1.4, 0, 0.7).toFixed(3) + ')';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.restore();
  }

  drawBanner();
  drawOverlay();
}

function ensureAudio() {
  if (!audio) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) audio = new AudioCtor();
  }
  if (audio && audio.state === 'suspended') audio.resume();
}

function playTone(kind) {
  if (!audio) return;
  const presets = {
    pick: [440, 0.06, 'sine', 0.03],
    serve: [620, 0.14, 'triangle', 0.04],
    bad: [150, 0.16, 'sawtooth', 0.04],
    win: [700, 0.22, 'triangle', 0.05]
  };
  const preset = presets[kind];
  if (!preset) return;
  const [frequency, duration, type, volume] = preset;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
  gain.gain.setValueAtTime(volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + duration);
}

function frame(now) {
  if (!lastTime) lastTime = now;
  let delta = (now - lastTime) / 1000;
  lastTime = now;
  if (delta > 0.1) delta = 0.1;
  if (paused || startScreenActive) accumulator = 0;
  else accumulator += delta;
  while (!paused && !startScreenActive && accumulator >= STEP) {
    update(STEP);
    accumulator -= STEP;
  }
  draw();
  requestAnimationFrame(frame);
}

const KEY_MAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right'
};

window.addEventListener('keydown', (event) => {
  if (startScreenActive) {
    if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) dismissStartScreen();
    }
    return;
  }
  ensureAudio();
  if (event.code === 'KeyR') {
    event.preventDefault();
    restartLevel();
    return;
  }
  if (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyF') {
    event.preventDefault();
    if (!event.repeat) act();
    return;
  }
  if (event.code === 'KeyQ' || event.code === 'Backspace') {
    event.preventDefault();
    if (!event.repeat) trashCup();
    return;
  }
  const action = KEY_MAP[event.code];
  if (action) {
    event.preventDefault();
    input[action] = true;
  }
});

window.addEventListener('keyup', (event) => {
  const action = KEY_MAP[event.code];
  if (action) {
    event.preventDefault();
    input[action] = false;
  }
});

function clearTouchInputs() {
  input.left = false;
  input.right = false;
  for (const button of document.querySelectorAll('[data-key]')) {
    if (button.classList && typeof button.classList.toggle === 'function') {
      button.classList.toggle('is-pressed', false);
    }
  }
}

window.addEventListener('blur', () => {
  clearTouchInputs();
  paused = true;
});

window.addEventListener('focus', () => {
  paused = false;
});

if (document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      paused = true;
      clearTouchInputs();
    } else {
      paused = false;
    }
  });
}

for (const button of document.querySelectorAll('[data-key]')) {
  const action = button.dataset.key;
  const setPressed = (pressed) => {
    if (button.classList && typeof button.classList.toggle === 'function') {
      button.classList.toggle('is-pressed', pressed);
    }
  };
  if (action === 'left' || action === 'right') {
    const release = () => {
      input[action] = false;
      setPressed(false);
    };
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (startScreenActive) return;
      ensureAudio();
      if (typeof button.setPointerCapture === 'function' && event.pointerId !== undefined) {
        try { button.setPointerCapture(event.pointerId); } catch (error) { /* ignore unsupported capture */ }
      }
      input[action] = true;
      setPressed(true);
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
  } else {
    const release = () => setPressed(false);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (startScreenActive) return;
      ensureAudio();
      setPressed(true);
      if (action === 'act') act();
      if (action === 'trash') trashCup();
      if (action === 'restart') restartLevel();
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
  }
}

canvas.addEventListener('pointerdown', () => {
  if (startScreenActive) return;
  ensureAudio();
  act();
});

dom.restart.addEventListener('click', restartLevel);
if (dom.startBtn && typeof dom.startBtn.addEventListener === 'function') {
  dom.startBtn.addEventListener('click', dismissStartScreen);
}

startRun();
requestAnimationFrame(frame);
