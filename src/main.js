// Digital Monty — interactive desktop pet frontend
// Works in Tauri v2 (macOS/Linux) and degrades gracefully to localStorage in a plain browser.

const hasTauri = () => typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);

async function tauriInvoke(cmd, args = {}) {
  if (!hasTauri()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke(cmd, args);
}

async function closeWindow() {
  if (hasTauri()) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().close();
  }
}

// Measured right hip edge (px inside 336x304 body canvas) for sizes 1..10
const BODY_HIP_RIGHT_X = [235, 247, 263, 271, 287, 283, 303, 307, 315, 323];

const IDLE_FACES = [
  '/sprites/head/head_blink.png',
  '/sprites/head/head_ear_twitch.png',
  '/sprites/head/head_tilt.png',
  '/sprites/head/head_pant.png',
];
const PET_FACES = ['/sprites/head/head_pet_1.png', '/sprites/head/head_pet_2.png'];
const CHEW_FACES = [
  '/sprites/head/head_chew_1.png',
  '/sprites/head/head_chew_2.png',
  '/sprites/head/head_chew_3.png',
];
const TAIL_FRAMES = [
  '/sprites/tail/tail_wag_1.png',
  '/sprites/tail/tail_wag_2.png',
  '/sprites/tail/tail_wag_3.png',
  '/sprites/tail/tail_wag_4.png',
];
const WALK_FRAMES = [
  '/sprites/walk/walk_1_contact.png',
  '/sprites/walk/walk_2_down.png',
  '/sprites/walk/walk_3_pass.png',
  '/sprites/walk/walk_4_up.png',
];
const WALK_PANT_FRAMES = [
  '/sprites/walk/walk_1_contact_pant.png',
  '/sprites/walk/walk_2_down_pant.png',
  '/sprites/walk/walk_3_pass_pant.png',
  '/sprites/walk/walk_4_up_pant.png',
];

const UI_STATES = {
  feed: {
    idle: '/sprites/ui/btn_feed_idle.png',
    hover: '/sprites/ui/btn_feed_hover.png',
    pressed: '/sprites/ui/btn_feed_pressed.png',
  },
  stats: {
    idle: '/sprites/ui/btn_stats_idle.png',
    hover: '/sprites/ui/btn_stats_hover.png',
    pressed: '/sprites/ui/btn_stats_pressed.png',
  },
  play: {
    idle: '/sprites/ui/btn_play_idle.png',
    hover: '/sprites/ui/btn_play_hover.png',
    pressed: '/sprites/ui/btn_play_pressed.png',
  },
};

// DOM refs
const stageEl = document.getElementById('stage');
const montyEl = document.getElementById('monty');
const headLayer = document.getElementById('head-layer');
const bodyLayer = document.getElementById('body-layer');
const tailLayer = document.getElementById('tail-layer');
const walkLayer = document.getElementById('walk-layer');
const jumpLayer = document.getElementById('jump-layer');
const headHitbox = document.getElementById('head-hitbox');
const actionRing = document.getElementById('action-ring');
const btnFeed = document.getElementById('btn-feed');
const btnStats = document.getElementById('btn-stats');
const btnPlay = document.getElementById('btn-play');
const treatEl = document.getElementById('treat');
const playLayer = document.getElementById('play-layer');
const aimReticle = document.getElementById('aim-reticle');
const aimDotsEl = document.getElementById('aim-dots');
const ballEl = document.getElementById('tennis-ball');
const fxLayer = document.getElementById('fx-layer');
const toastEl = document.getElementById('toast');
const sizeBadge = document.getElementById('size-badge');
const btnWalkToggle = document.getElementById('btn-walk-toggle');
const btnPlayDone = document.getElementById('btn-play-done');
const btnClose = document.getElementById('btn-close');

// App state
const state = {
  size: 4,
  mode: 'bust', // 'bust' | 'sit' | 'feed' | 'play' | 'walk'
  petting: false,
  chewing: false,
  tailIdx: 0,
  tailTimer: null,
  idleTimer: null,
  toastTimer: null,
  petFrameIdx: 0,
  petFlipTimer: null,
  petHeartCooldown: 0,
  walkRaf: null,
  walkX: 310,
  walkDir: 1,
  walkFrameIdx: 0,
  walkFrameAcc: 0,
  walkPant: false,
  walkPantTimer: null,
  lastTime: 0,
  // Feed state
  treat: {
    active: false,
    dragging: false,
    falling: false,
    x: 310,
    y: 120,
    vy: 0,
    raf: null,
    holdTimer: null,
  },
  // Play state (Angry Birds-style slingshot)
  play: {
    active: false,
    aiming: false,
    inFlight: false,
    caught: false,
    anchorX: 118,
    anchorY: 360,
    ballX: 118,
    ballY: 360,
    vx: 0,
    vy: 0,
    gravity: 760,
    montyX: 460,
    montyBaseBottom: 46,
    montyJumpY: 0, // px upward
    montyTargetY: 0,
    facing: 'left',
    raf: null,
    resetTimer: null,
    lastTime: 0,
  },
};

function clampSize(n) {
  const num = Number.isFinite(Number(n)) ? Math.round(Number(n)) : 4;
  return Math.min(10, Math.max(1, num));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function showToast(msg, duration = 2000) {
  clearTimeout(state.toastTimer);
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  state.toastTimer = setTimeout(() => toastEl.classList.add('hidden'), duration);
}

function spawnParticle(x, y, symbol = '♥', color = '#e06470') {
  const el = document.createElement('span');
  el.className = 'fx-particle';
  el.textContent = symbol;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = color;
  el.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 46)}px`);
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

function spawnBurst(x, y, symbol, color, count = 5) {
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      spawnParticle(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 20, symbol, color);
    }, i * 55);
  }
}

// ==================== STATS PERSISTENCE ====================
async function loadStats() {
  try {
    const res = await tauriInvoke('load_stats');
    if (res && typeof res.size === 'number') {
      state.size = clampSize(res.size);
    } else {
      const saved = localStorage.getItem('digital_monty_size');
      if (saved) state.size = clampSize(saved);
    }
  } catch {
    const saved = localStorage.getItem('digital_monty_size');
    if (saved) state.size = clampSize(saved);
  }
  applyBodySize();
}

async function saveStats(newSize) {
  state.size = clampSize(newSize);
  applyBodySize();
  try {
    await tauriInvoke('save_stats', { size: state.size });
  } catch {
    // Fallback below
  }
  try {
    localStorage.setItem('digital_monty_size', String(state.size));
  } catch {
    // Ignore storage errors
  }
}

function applyBodySize() {
  const idx = state.size - 1;
  bodyLayer.src = `/sprites/body/body_size_${pad2(state.size)}.png`;
  const hipRightX = BODY_HIP_RIGHT_X[idx] ?? 271;
  tailLayer.style.left = `${hipRightX - 66}px`;
  sizeBadge.textContent = `${state.size}/10`;
}

// ==================== ANIMATION LOOPS ====================
function startTailWag(intervalMs = 190) {
  stopTailWag();
  state.tailTimer = setInterval(() => {
    state.tailIdx = (state.tailIdx + 1) % TAIL_FRAMES.length;
    tailLayer.src = TAIL_FRAMES[state.tailIdx];
  }, intervalMs);
}

function stopTailWag() {
  if (state.tailTimer) {
    clearInterval(state.tailTimer);
    state.tailTimer = null;
  }
}

function scheduleIdleFace() {
  clearTimeout(state.idleTimer);
  const delay = 2200 + Math.random() * 3400;
  state.idleTimer = setTimeout(() => {
    if (!state.petting && !state.chewing && state.mode !== 'feed' && state.mode !== 'play' && state.mode !== 'walk') {
      const face = IDLE_FACES[Math.floor(Math.random() * IDLE_FACES.length)];
      headLayer.src = face;
      const hold = face.includes('blink')
        ? 170
        : face.includes('pant')
          ? 1100 + Math.random() * 900
          : 750;
      setTimeout(() => {
        if (!state.petting && !state.chewing && state.mode !== 'feed') {
          headLayer.src = '/sprites/head/head_idle.png';
        }
      }, hold);
    }
    scheduleIdleFace();
  }, delay);
}

function setMode(nextMode) {
  stopWalk();
  if (nextMode !== 'feed') cancelFeed();
  if (nextMode !== 'play') exitPlayCleanup();

  state.mode = nextMode;
  montyEl.className = '';
  walkLayer.classList.add('hidden');
  jumpLayer.classList.add('hidden');
  btnPlayDone.classList.add('hidden');
  stageEl.classList.remove('force-bar');

  if (nextMode === 'bust') {
    montyEl.classList.add('mode-bust');
    actionRing.classList.remove('open');
    montyEl.style.left = '50%';
    montyEl.style.bottom = '42px';
    headLayer.src = '/sprites/head/head_idle.png';
    stopTailWag();
    btnWalkToggle.textContent = 'Walk';
  } else if (nextMode === 'sit') {
    montyEl.classList.add('mode-sit');
    actionRing.classList.add('open');
    montyEl.style.left = '50%';
    montyEl.style.bottom = '42px';
    headLayer.src = '/sprites/head/head_idle.png';
    startTailWag(190);
    btnWalkToggle.textContent = 'Walk';
  } else if (nextMode === 'feed') {
    montyEl.classList.add('mode-sit');
    actionRing.classList.add('open');
    montyEl.style.left = '50%';
    montyEl.style.bottom = '42px';
    headLayer.src = '/sprites/head/head_mouth_open.png';
    startTailWag(130);
    beginFeed();
  } else if (nextMode === 'play') {
    montyEl.classList.add('mode-play');
    actionRing.classList.remove('open');
    jumpLayer.classList.remove('hidden');
    btnPlayDone.classList.remove('hidden');
    stageEl.classList.add('force-bar');
    stopTailWag();
    beginPlay();
  } else if (nextMode === 'walk') {
    montyEl.classList.add('mode-walk');
    actionRing.classList.remove('open');
    walkLayer.classList.remove('hidden');
    stopTailWag();
    btnWalkToggle.textContent = 'Sit';
    startWalk();
  }
}

// ==================== ACTION BUTTON SPRITES ====================
function wireActionButton(btn, key, onClick) {
  const img = btn.querySelector('img');
  const setSprite = (s) => {
    img.src = UI_STATES[key][s];
  };
  btn.addEventListener('pointerenter', () => setSprite('hover'));
  btn.addEventListener('pointerleave', () => setSprite('idle'));
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    setSprite('pressed');
  });
  btn.addEventListener('pointerup', () => setSprite('hover'));
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
}

wireActionButton(btnFeed, 'feed', () => {
  if (state.mode === 'feed') setMode('sit');
  else setMode('feed');
});

wireActionButton(btnStats, 'stats', async () => {
  try {
    await tauriInvoke('open_stats_file');
    showToast(`Size: ${state.size}/10 · Opened stats.json`, 2400);
  } catch {
    showToast(`Size: ${state.size}/10`, 2000);
  }
});

wireActionButton(btnPlay, 'play', () => {
  setMode('play');
});

// ==================== HEAD INTERACTION: CLICK vs RUB TO PET ====================
let ptrDown = false;
let ptrMoved = 0;
let ptrLastX = 0;
let ptrLastY = 0;
let ptrDownTime = 0;
let didPetThisPress = false;

function startPetting() {
  if (state.petting || state.chewing) return;
  state.petting = true;
  headLayer.classList.add('petting');
  if (state.mode === 'sit') startTailWag(105);
  state.petFrameIdx = 0;
  headLayer.src = PET_FACES[0];
  state.petFlipTimer = setInterval(() => {
    state.petFrameIdx = (state.petFrameIdx + 1) % PET_FACES.length;
    headLayer.src = PET_FACES[state.petFrameIdx];
  }, 220);
}

function stopPetting() {
  if (!state.petting) return;
  state.petting = false;
  headLayer.classList.remove('petting');
  clearInterval(state.petFlipTimer);
  state.petFlipTimer = null;
  if (state.mode === 'feed' && !state.chewing) {
    headLayer.src = '/sprites/head/head_mouth_open.png';
  } else if (!state.chewing) {
    headLayer.src = '/sprites/head/head_idle.png';
  }
  if (state.mode === 'sit') startTailWag(190);
}

headHitbox.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  ptrDown = true;
  ptrMoved = 0;
  ptrLastX = e.clientX;
  ptrLastY = e.clientY;
  ptrDownTime = performance.now();
  didPetThisPress = false;
  headHitbox.setPointerCapture(e.pointerId);
});

headHitbox.addEventListener('pointermove', (e) => {
  if (!ptrDown) return;
  const dx = e.clientX - ptrLastX;
  const dy = e.clientY - ptrLastY;
  ptrMoved += Math.hypot(dx, dy);
  ptrLastX = e.clientX;
  ptrLastY = e.clientY;

  if (ptrMoved > 14 && !state.chewing) {
    didPetThisPress = true;
    startPetting();
    const now = performance.now();
    if (now > state.petHeartCooldown) {
      state.petHeartCooldown = now + 260;
      const rect = stageEl.getBoundingClientRect();
      spawnParticle(e.clientX - rect.left, e.clientY - rect.top - 14, '♥', '#e26a75');
    }
  }
});

function endHeadPointer(e) {
  if (!ptrDown) return;
  ptrDown = false;
  try {
    headHitbox.releasePointerCapture(e.pointerId);
  } catch {
    // ignore
  }
  const elapsed = performance.now() - ptrDownTime;
  stopPetting();

  // Single click toggles between resting bust and full-body + 3 action buttons behind Monty
  if (!didPetThisPress && ptrMoved < 10 && elapsed < 380) {
    if (state.mode === 'bust') setMode('sit');
    else if (state.mode === 'sit') setMode('bust');
    else if (state.mode === 'feed') setMode('sit');
  }
}

headHitbox.addEventListener('pointerup', endHeadPointer);
headHitbox.addEventListener('pointercancel', endHeadPointer);

// ==================== FEED MECHANIC ====================
function positionTreat() {
  treatEl.style.left = `${state.treat.x}px`;
  treatEl.style.top = `${state.treat.y}px`;
}

function beginFeed() {
  const stageW = stageEl.clientWidth || 620;
  state.treat.active = true;
  state.treat.dragging = false;
  state.treat.falling = false;
  state.treat.x = stageW / 2;
  state.treat.y = 86;
  state.treat.vy = 0;
  treatEl.classList.remove('hidden');
  treatEl.classList.add('bobbing');
  positionTreat();
  showToast('Click or drag the treat to Monty!', 2200);
}

function cancelFeed() {
  state.treat.active = false;
  state.treat.dragging = false;
  state.treat.falling = false;
  cancelAnimationFrame(state.treat.raf);
  clearTimeout(state.treat.holdTimer);
  treatEl.classList.add('hidden');
  treatEl.classList.remove('bobbing');
}

function getMouthCenter() {
  const headRect = headLayer.getBoundingClientRect();
  const stageRect = stageEl.getBoundingClientRect();
  return {
    x: headRect.left - stageRect.left + headRect.width * 0.5,
    y: headRect.top - stageRect.top + headRect.height * 0.72,
    w: headRect.width * 0.9,
    h: headRect.height * 0.85,
  };
}

function isTreatOverMonty() {
  const m = getMouthCenter();
  return (
    Math.abs(state.treat.x - m.x) < m.w * 0.58 &&
    Math.abs(state.treat.y - m.y) < m.h * 0.65
  );
}

function eatTreat() {
  if (!state.treat.active) return;
  cancelFeed();
  state.chewing = true;
  headLayer.classList.add('chomping');
  startTailWag(95);

  const mouth = getMouthCenter();
  spawnBurst(mouth.x, mouth.y - 18, '✦', '#e6a83c', 5);

  let chewFrame = 0;
  headLayer.src = CHEW_FACES[0];
  const chewInterval = setInterval(() => {
    chewFrame++;
    headLayer.src = CHEW_FACES[chewFrame % CHEW_FACES.length];
  }, 160);

  setTimeout(async () => {
    clearInterval(chewInterval);
    headLayer.classList.remove('chomping');
    state.chewing = false;
    const prev = state.size;
    await saveStats(state.size + 1);
    const label = state.size === prev ? `Max chonk! (${state.size}/10)` : `Yum! Size ${state.size}/10`;
    showToast(label, 2200);
    if (state.mode === 'feed') setMode('sit');
  }, 1050);
}

function dropTreatIntoMouth() {
  if (state.treat.falling) return;
  state.treat.falling = true;
  treatEl.classList.remove('bobbing');
  state.treat.vy = 0;
  let last = performance.now();

  const step = (now) => {
    if (!state.treat.active || !state.treat.falling) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const mouth = getMouthCenter();
    state.treat.x += (mouth.x - state.treat.x) * Math.min(1, dt * 10);
    state.treat.vy += 1200 * dt;
    state.treat.y += state.treat.vy * dt;
    positionTreat();
    if (state.treat.y >= mouth.y - 6) {
      eatTreat();
      return;
    }
    state.treat.raf = requestAnimationFrame(step);
  };
  state.treat.raf = requestAnimationFrame(step);
}

let treatDownPos = null;
let treatDragged = false;

treatEl.addEventListener('pointerdown', (e) => {
  if (!state.treat.active || state.treat.falling) return;
  e.stopPropagation();
  state.treat.dragging = true;
  treatDragged = false;
  treatDownPos = { x: e.clientX, y: e.clientY };
  treatEl.classList.remove('bobbing');
  treatEl.setPointerCapture(e.pointerId);
});

treatEl.addEventListener('pointermove', (e) => {
  if (!state.treat.dragging) return;
  const dist = Math.hypot(e.clientX - treatDownPos.x, e.clientY - treatDownPos.y);
  if (dist > 6) treatDragged = true;
  const rect = stageEl.getBoundingClientRect();
  state.treat.x = Math.max(36, Math.min(rect.width - 36, e.clientX - rect.left));
  state.treat.y = Math.max(24, Math.min(rect.height - 24, e.clientY - rect.top));
  positionTreat();

  // If held steadily in one spot over Monty, he eats it automatically
  clearTimeout(state.treat.holdTimer);
  if (isTreatOverMonty()) {
    state.treat.holdTimer = setTimeout(() => {
      if (state.treat.active && isTreatOverMonty()) eatTreat();
    }, 320);
  }
});

function releaseTreat(e) {
  if (!state.treat.dragging) return;
  state.treat.dragging = false;
  clearTimeout(state.treat.holdTimer);
  try {
    treatEl.releasePointerCapture(e.pointerId);
  } catch {
    // ignore
  }
  if (!treatDragged) {
    // Simple click drops it straight into his mouth
    dropTreatIntoMouth();
  } else if (isTreatOverMonty()) {
    eatTreat();
  } else {
    treatEl.classList.add('bobbing');
  }
}

treatEl.addEventListener('pointerup', releaseTreat);
treatEl.addEventListener('pointercancel', releaseTreat);

// ==================== WALK MODE ====================
function currentWalkSprite() {
  return state.walkPant
    ? WALK_PANT_FRAMES[state.walkFrameIdx]
    : WALK_FRAMES[state.walkFrameIdx];
}

function scheduleWalkPant() {
  clearTimeout(state.walkPantTimer);
  const waitMs = 3000 + Math.random() * 4500;
  state.walkPantTimer = setTimeout(() => {
    if (state.mode !== 'walk') return;
    state.walkPant = true;
    walkLayer.src = currentWalkSprite();
    const holdMs = 1000 + Math.random() * 1400;
    state.walkPantTimer = setTimeout(() => {
      if (state.mode !== 'walk') return;
      state.walkPant = false;
      walkLayer.src = currentWalkSprite();
      scheduleWalkPant();
    }, holdMs);
  }, waitMs);
}

function startWalk() {
  const stageW = stageEl.clientWidth || 620;
  state.walkX = stageW / 2;
  state.walkDir = 1;
  state.walkFrameIdx = 0;
  state.walkFrameAcc = 0;
  state.walkPant = false;
  state.lastTime = performance.now();
  montyEl.style.left = `${state.walkX}px`;
  // Walk sprites naturally face left; flip horizontally when moving right
  walkLayer.classList.toggle('face-right', state.walkDir > 0);
  walkLayer.src = currentWalkSprite();
  scheduleWalkPant();

  const tick = (now) => {
    if (state.mode !== 'walk') return;
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;

    const minX = 165;
    const maxX = (stageEl.clientWidth || 620) - 165;
    state.walkX += state.walkDir * 72 * dt;
    if (state.walkX >= maxX) {
      state.walkX = maxX;
      state.walkDir = -1;
      walkLayer.classList.remove('face-right');
    } else if (state.walkX <= minX) {
      state.walkX = minX;
      state.walkDir = 1;
      walkLayer.classList.add('face-right');
    }
    montyEl.style.left = `${state.walkX}px`;

    state.walkFrameAcc += dt;
    if (state.walkFrameAcc >= 0.16) {
      state.walkFrameAcc = 0;
      state.walkFrameIdx = (state.walkFrameIdx + 1) % WALK_FRAMES.length;
      walkLayer.src = currentWalkSprite();
    }
    state.walkRaf = requestAnimationFrame(tick);
  };
  state.walkRaf = requestAnimationFrame(tick);
}

function stopWalk() {
  if (state.walkRaf) {
    cancelAnimationFrame(state.walkRaf);
    state.walkRaf = null;
  }
  clearTimeout(state.walkPantTimer);
  state.walkPantTimer = null;
  state.walkPant = false;
}

btnWalkToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  if (state.mode === 'walk') setMode('sit');
  else setMode('walk');
});

// ==================== PLAY MODE: ANGRY BIRDS SLINGSHOT CATCH ====================
function beginPlay() {
  const p = state.play;
  p.active = true;
  p.inFlight = false;
  p.aiming = false;
  p.caught = false;
  p.montyX = (stageEl.clientWidth || 620) - 155;
  p.montyJumpY = 0;
  p.anchorX = 122;
  p.anchorY = (stageEl.clientHeight || 540) - 168;
  montyEl.style.left = `${p.montyX}px`;
  montyEl.style.bottom = `${p.montyBaseBottom}px`;
  jumpLayer.src = '/sprites/jump/jump_air_left.png';

  playLayer.classList.remove('hidden');
  aimReticle.style.left = `${p.anchorX}px`;
  aimReticle.style.top = `${p.anchorY}px`;
  resetBallToAnchor();
  showToast('Pull back & release the tennis ball!', 2600);
}

function exitPlayCleanup() {
  const p = state.play;
  p.active = false;
  p.aiming = false;
  p.inFlight = false;
  cancelAnimationFrame(p.raf);
  clearTimeout(p.resetTimer);
  playLayer.classList.add('hidden');
  aimDotsEl.innerHTML = '';
}

function resetBallToAnchor() {
  const p = state.play;
  p.inFlight = false;
  p.caught = false;
  p.ballX = p.anchorX;
  p.ballY = p.anchorY;
  p.vx = 0;
  p.vy = 0;
  p.montyJumpY = 0;
  montyEl.style.bottom = `${p.montyBaseBottom}px`;
  jumpLayer.src = '/sprites/jump/jump_air_left.png';
  ballEl.classList.remove('hidden');
  ballEl.style.left = `${p.ballX}px`;
  ballEl.style.top = `${p.ballY}px`;
  aimDotsEl.innerHTML = '';
}

function computeLaunchVelocity(dx, dy) {
  // Slingshot pulls back opposite launch direction
  return {
    vx: -dx * 7.2,
    vy: -dy * 7.2,
  };
}

function renderTrajectoryDots(vx, vy) {
  const p = state.play;
  aimDotsEl.innerHTML = '';
  for (let i = 1; i <= 10; i++) {
    const t = i * 0.085;
    const x = p.ballX + vx * t;
    const y = p.ballY + vy * t + 0.5 * p.gravity * t * t;
    if (x < 0 || x > (stageEl.clientWidth || 620) || y > (stageEl.clientHeight || 540)) break;
    const dot = document.createElement('img');
    dot.src = '/sprites/items/aim_dot.png';
    dot.className = 'aim-dot';
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.opacity = String(Math.max(0.2, 0.95 - i * 0.075));
    aimDotsEl.appendChild(dot);
  }
}

ballEl.addEventListener('pointerdown', (e) => {
  const p = state.play;
  if (!p.active || p.inFlight) return;
  e.stopPropagation();
  p.aiming = true;
  ballEl.setPointerCapture(e.pointerId);
});

ballEl.addEventListener('pointermove', (e) => {
  const p = state.play;
  if (!p.aiming) return;
  const rect = stageEl.getBoundingClientRect();
  let dx = e.clientX - rect.left - p.anchorX;
  let dy = e.clientY - rect.top - p.anchorY;
  const maxPull = 95;
  const dist = Math.hypot(dx, dy);
  if (dist > maxPull) {
    dx = (dx / dist) * maxPull;
    dy = (dy / dist) * maxPull;
  }
  p.ballX = p.anchorX + dx;
  p.ballY = p.anchorY + dy;
  ballEl.style.left = `${p.ballX}px`;
  ballEl.style.top = `${p.ballY}px`;
  const { vx, vy } = computeLaunchVelocity(dx, dy);
  renderTrajectoryDots(vx, vy);
});

function releaseBall(e) {
  const p = state.play;
  if (!p.aiming) return;
  p.aiming = false;
  try {
    ballEl.releasePointerCapture(e.pointerId);
  } catch {
    // ignore
  }
  const dx = p.ballX - p.anchorX;
  const dy = p.ballY - p.anchorY;
  if (Math.hypot(dx, dy) < 12) {
    resetBallToAnchor();
    return;
  }
  const vel = computeLaunchVelocity(dx, dy);
  p.vx = vel.vx;
  p.vy = vel.vy;
  aimDotsEl.innerHTML = '';
  launchBall();
}

ballEl.addEventListener('pointerup', releaseBall);
ballEl.addEventListener('pointercancel', releaseBall);

function launchBall() {
  const p = state.play;
  p.inFlight = true;
  p.caught = false;
  p.lastTime = performance.now();

  // Predict ball Y when it crosses Monty's X so Monty jumps vertically to meet it!
  let targetJumpY = 0;
  if (p.vx > 20) {
    const tCross = (p.montyX - p.ballX) / p.vx;
    if (tCross > 0 && tCross < 3.0) {
      const yCross = p.ballY + p.vy * tCross + 0.5 * p.gravity * tCross * tCross;
      const stageH = stageEl.clientHeight || 540;
      const montyHeadRestY = stageH - p.montyBaseBottom - 205;
      targetJumpY = Math.max(0, Math.min(200, montyHeadRestY - yCross));
    }
  }
  p.montyTargetY = targetJumpY;

  const step = (now) => {
    if (!p.active || !p.inFlight) return;
    const dt = Math.min(0.04, (now - p.lastTime) / 1000);
    p.lastTime = now;

    const stageW = stageEl.clientWidth || 620;
    const stageH = stageEl.clientHeight || 540;

    p.vy += p.gravity * dt;
    p.ballX += p.vx * dt;
    p.ballY += p.vy * dt;

    ballEl.style.left = `${p.ballX}px`;
    ballEl.style.top = `${p.ballY}px`;

    // Monty moves strictly vertically to track/jump for the ball
    const desiredJump = p.ballX < p.montyX + 40 ? p.montyTargetY : 0;
    p.montyJumpY += (desiredJump - p.montyJumpY) * Math.min(1, dt * 8.5);
    montyEl.style.bottom = `${p.montyBaseBottom + p.montyJumpY}px`;

    // Check catch collision with Monty's upper body/mouth region
    const montyCatchX = p.montyX;
    const montyCatchY = stageH - p.montyBaseBottom - p.montyJumpY - 190;
    const dist = Math.hypot(p.ballX - montyCatchX, p.ballY - montyCatchY);
    if (dist < 62) {
      p.inFlight = false;
      p.caught = true;
      ballEl.classList.add('hidden');
      jumpLayer.src = '/sprites/jump/jump_catch_left.png';
      spawnBurst(montyCatchX, montyCatchY, '★', '#f2be42', 6);
      finishCatch();
      return;
    }

    // Missed / exited bounds
    if (p.ballX > stageW + 60 || p.ballY > stageH + 60 || p.ballX < -60) {
      p.inFlight = false;
      showToast('Missed! Try another toss', 1400);
      p.resetTimer = setTimeout(resetBallToAnchor, 550);
      return;
    }

    p.raf = requestAnimationFrame(step);
  };
  p.raf = requestAnimationFrame(step);
}

async function finishCatch() {
  const p = state.play;
  const prev = state.size;
  await saveStats(state.size - 1);
  const msg = state.size === prev ? `Great catch! (Min size ${state.size}/10)` : `Great catch! -1 size → ${state.size}/10`;
  showToast(msg, 2100);

  // Smooth landing then return ready for another toss
  const landStart = performance.now();
  const startY = p.montyJumpY;
  const landStep = (now) => {
    if (!p.active) return;
    const t = Math.min(1, (now - landStart) / 380);
    p.montyJumpY = startY * (1 - t);
    montyEl.style.bottom = `${p.montyBaseBottom + p.montyJumpY}px`;
    if (t < 1) {
      p.raf = requestAnimationFrame(landStep);
    } else {
      p.resetTimer = setTimeout(() => {
        if (p.active) resetBallToAnchor();
      }, 650);
    }
  };
  p.raf = requestAnimationFrame(landStep);
}

btnPlayDone.addEventListener('click', (e) => {
  e.stopPropagation();
  setMode('sit');
});

btnClose.addEventListener('click', (e) => {
  e.stopPropagation();
  closeWindow();
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.mode === 'feed' || state.mode === 'play' || state.mode === 'walk') {
      setMode('sit');
    } else if (state.mode === 'sit') {
      setMode('bust');
    }
  }
});

// Reload stats.json when window regains focus (e.g., after editing in Stats)
window.addEventListener('focus', () => {
  loadStats();
});

// Boot
(async () => {
  await loadStats();
  setMode('bust');
  scheduleIdleFace();
})();
