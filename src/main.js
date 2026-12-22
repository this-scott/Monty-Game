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
const BODY_HIP_RIGHT_X = [236, 240, 244, 252, 256, 264, 272, 280, 288, 296];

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
const JUMP_SPRITES = {
  idleLeft: '/sprites/jump/jump_idle_left.png',
  airLeft: '/sprites/jump/jump_air_left.png',
  catchLeft: '/sprites/jump/jump_catch_left.png',
};
Object.values(JUMP_SPRITES).forEach((src) => {
  const pre = new Image();
  pre.src = src;
});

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
    anchorX: 108,
    anchorY: 412,
    launchX: 108,
    launchY: 412,
    ballX: 108,
    ballY: 412,
    vx: 0,
    vy: 0,
    gravity: 540,
    power: 7.4,
    maxPull: 110,
    montyX: 472,
    montyBaseBottom: 30,
    mouthHeightPx: 151, // jump_catch_left.png (368px) * 0.56 * mouth center from bottom (268.8px)
    maxJumpY: 250,
    montyJumpY: 0, // px upward
    montyTargetY: 0,
    willCatch: false,
    tCross: 0,
    yCross: 0,
    tTakeoff: 0,
    jumpDuration: 0.35,
    launchStart: 0,
    raf: null,
    resetTimer: null,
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
  const hipRightX = BODY_HIP_RIGHT_X[idx] ?? 252;
  tailLayer.style.left = `${hipRightX - 64}px`;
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
function getPlayStageSize() {
  return {
    w: stageEl.clientWidth || 620,
    h: stageEl.clientHeight || 540,
  };
}

function getMouthRestY(stageH) {
  return stageH - state.play.montyBaseBottom - state.play.mouthHeightPx;
}

/**
 * Predicts whether and where the ball crosses Monty's vertical axis (x = montyX).
 * Uses exact analytic parabola matching both aim dots and flight simulation.
 */
function predictMontyIntercept(startX, startY, vx, vy) {
  const p = state.play;
  const { h: stageH } = getPlayStageSize();
  const mouthRestY = getMouthRestY(stageH);
  const dxToMonty = p.montyX - startX;

  if (vx <= 15 || dxToMonty <= 0) {
    return { crosses: false, inRange: false, tCross: 0, yCross: 0, targetJumpY: 0 };
  }

  const tCross = dxToMonty / vx;
  const yCross = startY + vy * tCross + 0.5 * p.gravity * tCross * tCross;
  const rawJumpY = mouthRestY - yCross;

  // Catchable if it crosses his vertical axis anywhere from ground mouth level up to maxJumpY above his head
  const inRange = yCross >= -10 && rawJumpY >= -48 && rawJumpY <= p.maxJumpY;
  const targetJumpY = Math.max(0, Math.min(p.maxJumpY, rawJumpY));

  return { crosses: true, inRange, tCross, yCross, targetJumpY };
}

function beginPlay() {
  const p = state.play;
  const { w: stageW, h: stageH } = getPlayStageSize();
  p.active = true;
  p.inFlight = false;
  p.aiming = false;
  p.caught = false;
  p.montyX = Math.max(360, stageW - 148);
  p.montyJumpY = 0;
  p.anchorX = 108;
  p.anchorY = stageH - 128;
  montyEl.style.left = `${p.montyX}px`;
  montyEl.style.bottom = `${p.montyBaseBottom}px`;
  jumpLayer.src = JUMP_SPRITES.idleLeft;

  playLayer.classList.remove('hidden');
  aimReticle.classList.remove('visible');
  resetBallToAnchor();
  showToast('Pull back & arc over Monty’s head!', 2600);
}

function exitPlayCleanup() {
  const p = state.play;
  p.active = false;
  p.aiming = false;
  p.inFlight = false;
  cancelAnimationFrame(p.raf);
  clearTimeout(p.resetTimer);
  playLayer.classList.add('hidden');
  aimReticle.classList.remove('visible');
  aimDotsEl.innerHTML = '';
}

function resetBallToAnchor() {
  const p = state.play;
  p.inFlight = false;
  p.caught = false;
  p.ballX = p.anchorX;
  p.ballY = p.anchorY;
  p.launchX = p.anchorX;
  p.launchY = p.anchorY;
  p.vx = 0;
  p.vy = 0;
  p.willCatch = false;
  p.montyJumpY = 0;
  montyEl.style.bottom = `${p.montyBaseBottom}px`;
  jumpLayer.src = JUMP_SPRITES.idleLeft;
  ballEl.classList.remove('hidden');
  ballEl.style.left = `${p.ballX}px`;
  ballEl.style.top = `${p.ballY}px`;
  aimReticle.classList.remove('visible');
  aimDotsEl.innerHTML = '';
}

function computeLaunchVelocity(dx, dy) {
  // Slingshot pulls back opposite launch direction
  return {
    vx: -dx * state.play.power,
    vy: -dy * state.play.power,
  };
}

function renderTrajectoryDots(vx, vy) {
  const p = state.play;
  const { w: stageW, h: stageH } = getPlayStageSize();
  const intercept = predictMontyIntercept(p.ballX, p.ballY, vx, vy);

  if (intercept.inRange) {
    aimReticle.style.left = `${p.montyX}px`;
    aimReticle.style.top = `${intercept.yCross}px`;
    aimReticle.classList.add('visible');
  } else {
    aimReticle.classList.remove('visible');
  }

  aimDotsEl.innerHTML = '';
  for (let i = 1; i <= 18; i++) {
    const t = i * 0.075;
    const x = p.ballX + vx * t;
    const y = p.ballY + vy * t + 0.5 * p.gravity * t * t;
    if (x < -10 || x > stageW + 20 || y > stageH + 10) break;
    // Stop dots slightly past Monty's vertical axis if he'll snag it there
    if (intercept.inRange && t > intercept.tCross + 0.04) break;
    const dot = document.createElement('img');
    dot.src = '/sprites/items/aim_dot.png';
    dot.className = intercept.inRange ? 'aim-dot locked' : 'aim-dot';
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.opacity = String(Math.max(0.25, 0.95 - i * 0.04));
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
  const dist = Math.hypot(dx, dy);
  if (dist > p.maxPull) {
    dx = (dx / dist) * p.maxPull;
    dy = (dy / dist) * p.maxPull;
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
  p.launchX = p.ballX;
  p.launchY = p.ballY;
  p.vx = vel.vx;
  p.vy = vel.vy;
  aimDotsEl.innerHTML = '';
  launchBall();
}

ballEl.addEventListener('pointerup', releaseBall);
ballEl.addEventListener('pointercancel', releaseBall);

function launchBall() {
  const p = state.play;
  const { h: initStageH } = getPlayStageSize();
  const intercept = predictMontyIntercept(p.launchX, p.launchY, p.vx, p.vy);
  const shotOver =
    !intercept.inRange &&
    intercept.crosses &&
    intercept.yCross < getMouthRestY(initStageH) - p.maxJumpY;

  p.inFlight = true;
  p.caught = false;
  p.willCatch = intercept.inRange;
  p.tCross = intercept.tCross;
  p.yCross = intercept.yCross;
  p.montyTargetY = shotOver ? p.maxJumpY : intercept.targetJumpY;

  // Time Monty's vertical jump so his mouth reaches targetJumpY at the EXACT instant
  // the ball crosses directly above him (t = tCross)!
  const montyGravity = 1500;
  const idealRiseTime =
    p.montyTargetY > 4 ? Math.sqrt((2 * p.montyTargetY) / montyGravity) : 0.22;
  p.jumpDuration = Math.max(0.22, Math.min(intercept.tCross || 0.22, idealRiseTime));
  p.tTakeoff = Math.max(0, (intercept.tCross || 0) - p.jumpDuration);
  p.launchStart = performance.now();

  const hopTotal = p.jumpDuration * 2;
  const applyMissHopAt = (t) => {
    const u = Math.min(1, Math.max(0, (t - p.tTakeoff) / hopTotal));
    if (u < 1) {
      if (jumpLayer.getAttribute('src') !== JUMP_SPRITES.airLeft) {
        jumpLayer.src = JUMP_SPRITES.airLeft;
      }
      p.montyJumpY = p.maxJumpY * 4 * u * (1 - u);
    } else {
      p.montyJumpY = 0;
      if (jumpLayer.getAttribute('src') !== JUMP_SPRITES.idleLeft) {
        jumpLayer.src = JUMP_SPRITES.idleLeft;
      }
    }
    montyEl.style.bottom = `${p.montyBaseBottom + p.montyJumpY}px`;
    return u >= 1;
  };

  const finishMissHop = () => {
    const hopStep = (now) => {
      if (!p.active) return;
      const t = (now - p.launchStart) / 1000;
      const landed = applyMissHopAt(t);
      if (!landed) {
        p.raf = requestAnimationFrame(hopStep);
      } else {
        p.resetTimer = setTimeout(() => {
          if (p.active) resetBallToAnchor();
        }, 350);
      }
    };
    p.raf = requestAnimationFrame(hopStep);
  };

  const step = (now) => {
    if (!p.active || !p.inFlight) return;
    const t = (now - p.launchStart) / 1000;
    const { w: stageW, h: stageH } = getPlayStageSize();

    // Exact analytic trajectory — matches the dotted preview pixel-for-pixel!
    p.ballX = p.launchX + p.vx * t;
    p.ballY = p.launchY + p.vy * t + 0.5 * p.gravity * t * t;
    ballEl.style.left = `${p.ballX}px`;
    ballEl.style.top = `${p.ballY}px`;

    // Strictly vertical, gravity-eased jump timed to meet the ball above Monty
    if (p.willCatch && t >= p.tTakeoff) {
      if (jumpLayer.getAttribute('src') !== JUMP_SPRITES.airLeft) {
        jumpLayer.src = JUMP_SPRITES.airLeft;
      }
      const u = Math.min(1, (t - p.tTakeoff) / p.jumpDuration);
      // 1 - (1 - u)^2 rises fast off the ground and eases to velocity 0 right at apex (ball meet!)
      p.montyJumpY = p.montyTargetY * (1 - (1 - u) * (1 - u));
      montyEl.style.bottom = `${p.montyBaseBottom + p.montyJumpY}px`;
    } else if (shotOver && t >= p.tTakeoff) {
      // Ball sailed over his head — still leap all the way up trying to grab it!
      applyMissHopAt(t);
    }

    // Grab the ball right when it crosses Monty's vertical axis (perpendicular above him)!
    if (p.willCatch && t >= p.tCross) {
      p.inFlight = false;
      p.caught = true;
      p.montyJumpY = p.montyTargetY;
      montyEl.style.bottom = `${p.montyBaseBottom + p.montyJumpY}px`;
      ballEl.classList.add('hidden');
      aimReticle.classList.remove('visible');
      jumpLayer.src = JUMP_SPRITES.catchLeft;
      const catchY = getMouthRestY(stageH) - p.montyJumpY;
      spawnBurst(p.montyX, catchY, '★', '#f2be42', 6);
      finishCatch();
      return;
    }

    // Missed / exited stage bounds
    if (p.ballX > stageW + 60 || p.ballY > stageH + 60 || p.ballX < -60) {
      p.inFlight = false;
      aimReticle.classList.remove('visible');
      if (shotOver) {
        showToast('Too high!', 1600);
        // Finish his full jump arc smoothly even if the ball left the screen early
        finishMissHop();
      } else {
        showToast('Too short!', 1600);
        p.resetTimer = setTimeout(resetBallToAnchor, 550);
      }
      return;
    }

    p.raf = requestAnimationFrame(step);
  };
  p.raf = requestAnimationFrame(step);
}

async function finishCatch() {
  const p = state.play;
  await saveStats(state.size - 1);
  showToast('Great catch!', 2100);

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
