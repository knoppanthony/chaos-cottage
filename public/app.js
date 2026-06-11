const $ = (sel) => document.querySelector(sel);

// Forward the PostHog distinct id to the server so posthog-node events stitch
// onto the same person timeline as the browser SDK's events.
function phHeaders(headers = {}) {
  const id = window.posthog && posthog.get_distinct_id && posthog.get_distinct_id();
  return id ? { ...headers, 'x-distinct-id': id } : headers;
}

let clickCount = 0;
let catMode = false;
let partyMode = false;
let reverseGravity = false;
let worseLevel = 0;
let typewriterActive = false;

const themes = [
  { name: 'midnight cottage', bg: '#1a1423', accent: '#ff6b9d' },
  { name: 'forest glitch', bg: '#0f1f17', accent: '#06d6a0' },
  { name: 'sunset fax machine', bg: '#2b1b1f', accent: '#ffd166' },
  { name: 'ocean disco', bg: '#0d1b2a', accent: '#4cc9f0' },
  { name: 'grape expectations', bg: '#1e1033', accent: '#c77dff' },
];
let themeIndex = 0;

const konami = [];
const KONAMI_CODE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
];

function trackClick() {
  clickCount += 1;
  $('#click-counter').textContent = `${clickCount} questionable click${clickCount === 1 ? '' : 's'}`;
}

function bindClick(el, fn) {
  el.addEventListener('click', () => {
    trackClick();
    fn();
  });
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { ...options, headers: phHeaders(options.headers) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadStatus() {
  try {
    const data = await fetchJson('/api/status');
    $('#server-status').textContent = `Server mood: ${data.mood} · up ${data.uptimeSeconds}s`;
  } catch {
    $('#server-status').textContent = 'Server mood: unreachable (rude)';
  }
}

bindClick($('#btn-shake'), () => {
  document.body.classList.add('shake');
  $('#panic-output').textContent = 'Everything shook. Nothing was solved.';
  setTimeout(() => document.body.classList.remove('shake'), 500);
});

bindClick($('#btn-reverse'), () => {
  reverseGravity = !reverseGravity;
  document.body.classList.toggle('reverse-gravity', reverseGravity);
  $('#panic-output').textContent = reverseGravity
    ? 'Gravity reversed. Panels are ascending to heaven.'
    : 'Gravity restored. Panels have returned to earth.';
});

bindClick($('#btn-worse'), () => {
  worseLevel += 1;
  document.body.classList.add('worse-mode');
  document.documentElement.style.setProperty('--worse-rot', worseLevel * 3);
  const messages = [
    'Slightly worse.',
    'Noticeably worse.',
    'This is fine.',
    'You have chosen violence against UX.',
    'Maximum worse achieved. There is no going back.',
  ];
  $('#panic-output').textContent = messages[Math.min(worseLevel - 1, messages.length - 1)];
});

bindClick($('#btn-wisdom'), async () => {
  $('#oracle-result').textContent = 'Consulting the server spirits…';
  try {
    const data = await fetchJson('/api/wisdom');
    $('#oracle-result').textContent = `"${data.wisdom}" (wisdom level: ${data.wisdomLevel}%)`;
  } catch {
    $('#oracle-result').textContent = 'The oracle is on lunch break.';
  }
});

bindClick($('#btn-compliment'), async () => {
  $('#oracle-result').textContent = 'Drafting compliment…';
  try {
    const data = await fetchJson('/api/compliment');
    $('#oracle-result').textContent = `${data.compliment} (sincerity: ${data.sincerity})`;
  } catch {
    $('#oracle-result').textContent = 'Compliment machine jammed.';
  }
});

bindClick($('#btn-dice'), async () => {
  $('#oracle-result').textContent = 'Rolling…';
  try {
    const data = await fetchJson('/api/dice?sides=20');
    $('#oracle-result').textContent = `You rolled a ${data.roll} on a d${data.sides}. ${data.commentary}`;
  } catch {
    $('#oracle-result').textContent = 'The dice fell off the table.';
  }
});

async function triggerError(path) {
  const output = $('#error-output');
  output.classList.remove('client-error');
  output.textContent = `Calling ${path}…`;
  try {
    const res = await fetch(path, { headers: phHeaders() });
    const body = await res.json();
    output.textContent = `HTTP ${res.status}: ${body.message || body.error}`;
  } catch {
    output.textContent = 'Request failed before a response arrived.';
  }
}

bindClick($('#btn-error-400'), () => triggerError('/api/error/400'));
bindClick($('#btn-error-500'), () => triggerError('/api/error/500'));

bindClick($('#btn-error-client'), () => {
  const output = $('#error-output');
  output.textContent = 'Client error incoming…';
  output.classList.add('client-error');

  setTimeout(() => {
    const err = new Error('Intentional client-side error for testing purposes.');
    // Capture explicitly so it reports even before exception autocapture is
    // toggled on in PostHog project settings. We intentionally do NOT rethrow:
    // an uncaught throw in this detached setTimeout callback can't be caught
    // and floods the browser console with a stack trace on every click
    // (GitHub #4). captureException already reports the error to PostHog.
    if (window.posthog) posthog.captureException(err);
  }, 0);
});

bindClick($('#btn-theme-cycle'), () => {
  themeIndex = (themeIndex + 1) % themes.length;
  const theme = themes[themeIndex];
  document.documentElement.style.setProperty('--bg', theme.bg);
  document.documentElement.style.setProperty('--accent', theme.accent);
  $('#panic-output').textContent = `Theme switched to: ${theme.name}`;
});

bindClick($('#btn-cat-mode'), () => {
  catMode = !catMode;
  document.body.classList.toggle('cat-mode', catMode);
  $('#panic-output').textContent = catMode
    ? 'Cat mode enabled. Move mouse for paw prints.'
    : 'Cat mode disabled. Paws retracted.';
});

bindClick($('#btn-party'), () => {
  partyMode = !partyMode;
  document.body.classList.toggle('party-mode', partyMode);
  $('#panic-output').textContent = partyMode ? 'Party lights ON. neighbors concerned.' : 'Party over.';
});

document.addEventListener('mousemove', (e) => {
  const x = e.clientX / window.innerWidth;
  const y = e.clientY / window.innerHeight;
  const hue = Math.floor(x * 360);
  const sat = 50 + y * 40;
  const color = `hsl(${hue}, ${sat}%, 55%)`;
  const ring = $('#mood-ring');
  ring.style.setProperty('--mood-color', color);
  ring.style.setProperty('--mood-glow', color);
  $('#mood-label').textContent = `mood: hsl(${hue}, ${Math.round(sat)}%)`;

  if (catMode) {
    const paw = document.createElement('span');
    paw.className = 'paw-print';
    paw.textContent = Math.random() > 0.5 ? '🐾' : '🐱';
    paw.style.left = `${e.clientX}px`;
    paw.style.top = `${e.clientY}px`;
    $('#cursor-trail').appendChild(paw);
    setTimeout(() => paw.remove(), 1200);
  }
});

$('#useless-slider').addEventListener('input', (e) => {
  const val = e.target.value;
  $('#slider-value').textContent = `${val}% enthusiastic`;
  document.documentElement.style.setProperty('--accent-2', `hsl(${val * 3.6}, 80%, 60%)`);
});

bindClick($('#btn-copy-nothing'), async () => {
  const nothing = '';
  try {
    await navigator.clipboard.writeText(nothing);
    $('#copy-feedback').textContent = 'Copied nothing successfully.';
  } catch {
    $('#copy-feedback').textContent = 'Failed to copy nothing. Tragic.';
  }
  setTimeout(() => {
    $('#copy-feedback').textContent = '';
  }, 2500);
});

bindClick($('#btn-typewriter'), () => {
  if (typewriterActive) return;
  typewriterActive = true;
  const el = $('#typewriter-text');
  const full = 'The quick brown fox jumps over the lazy dog. And then questions its life choices.';
  el.textContent = '';
  let i = 0;
  const tick = () => {
    if (i < full.length) {
      el.textContent += full[i];
      i += 1;
      setTimeout(tick, 35 + Math.random() * 40);
    } else {
      typewriterActive = false;
    }
  };
  tick();
});

bindClick($('#btn-echo'), async () => {
  const payload = {
    message: 'hello from chaos cottage',
    enthusiasm: parseInt($('#useless-slider').value, 10),
    timestamp: new Date().toISOString(),
    clicks: clickCount,
  };
  $('#echo-box').textContent = 'Sending…';
  try {
    const data = await fetchJson('/api/echo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    $('#echo-box').textContent = JSON.stringify(data, null, 2);
  } catch {
    $('#echo-box').textContent = 'Echo failed. The cottage is shy.';
  }
});

bindClick($('#btn-pet'), () => {
  const pet = $('#cottage-pet');
  pet.classList.remove('happy');
  void pet.offsetWidth;
  pet.classList.add('happy');
  pet.textContent = ['🏠', '🏡', '🛖', '🏚️'][Math.floor(Math.random() * 4)];
});

document.addEventListener('keydown', (e) => {
  konami.push(e.key);
  if (konami.length > KONAMI_CODE.length) konami.shift();
  if (konami.join(',') === KONAMI_CODE.join(',')) {
    $('#secret-panel').classList.add('visible');
    $('#panic-output').textContent = 'Secret panel unlocked. You are a legend.';
    konami.length = 0;
  }
});

// Confetti cannon
const canvas = $('#confetti-canvas');
const ctx = canvas.getContext('2d');
let particles = [];
let animating = false;

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function fireConfetti() {
  particles = Array.from({ length: 120 }, () => ({
    x: Math.random() * canvas.width,
    y: -20,
    vx: (Math.random() - 0.5) * 6,
    vy: Math.random() * 4 + 2,
    size: Math.random() * 8 + 4,
    color: `hsl(${Math.random() * 360}, 80%, 60%)`,
    rot: Math.random() * 360,
    spin: (Math.random() - 0.5) * 10,
  }));

  if (!animating) {
    animating = true;
    animateConfetti();
  }
}

function animateConfetti() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter((p) => p.y < canvas.height + 20);

  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08;
    p.rot += p.spin;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate((p.rot * Math.PI) / 180);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    ctx.restore();
  }

  if (particles.length > 0) {
    requestAnimationFrame(animateConfetti);
  } else {
    animating = false;
  }
}

bindClick($('#btn-confetti'), () => {
  fireConfetti();
  $('#panic-output').textContent = 'Confetti deployed. Cleanup not included.';
});

// Whack-a-Gnome: a self-contained mini-game in a modal. Critters pop out of a 3x3
// grid of holes; click them for points, avoid the bomb. 20-second rounds, best score
// persisted in localStorage. Instrumented with PostHog like the rest of the cottage.
const GNOME_CRITTERS = ['🐹', '🦔', '🐭'];
const GNOME_BOMB = '💣';
const GNOME_HOLES = 9;
const GNOME_ROUND_SECONDS = 20;

const game = {
  built: false,
  running: false,
  score: 0,
  timeLeft: GNOME_ROUND_SECONDS,
  best: Number(localStorage.getItem('gnome-best')) || 0,
  timerId: null,
  popId: null,
  holes: [],
};

function gnomeRand(max) {
  return Math.floor(Math.random() * max);
}

function buildGnomeGrid() {
  if (game.built) return;
  const grid = $('#game-grid');
  for (let i = 0; i < GNOME_HOLES; i += 1) {
    const hole = document.createElement('div');
    hole.className = 'game-hole';
    hole.addEventListener('click', () => whackHole(hole));
    grid.appendChild(hole);
    game.holes.push(hole);
  }
  game.built = true;
}

function updateGnomeHud() {
  $('#game-score').textContent = `Score: ${game.score}`;
  $('#game-time').textContent = `Time: ${game.timeLeft}`;
  $('#game-best').textContent = `Best: ${game.best}`;
}

function clearGnomeHole(hole) {
  hole.classList.remove('up');
  hole.dataset.kind = '';
  hole.textContent = '';
}

function whackHole(hole) {
  if (!game.running || !hole.classList.contains('up')) return;
  if (hole.dataset.kind === 'bomb') {
    game.score = Math.max(0, game.score - 2);
    $('#game-message').textContent = 'Boom. That was a bomb. (−2)';
  } else {
    game.score += 1;
    $('#game-message').textContent = 'Whack! Nice.';
  }
  clearGnomeHole(hole);
  updateGnomeHud();
}

function popGnome() {
  const empty = game.holes.filter((h) => !h.classList.contains('up'));
  if (empty.length) {
    const hole = empty[gnomeRand(empty.length)];
    const isBomb = gnomeRand(6) === 0;
    hole.dataset.kind = isBomb ? 'bomb' : 'critter';
    hole.innerHTML = `<span class="critter">${isBomb ? GNOME_BOMB : GNOME_CRITTERS[gnomeRand(GNOME_CRITTERS.length)]}</span>`;
    hole.classList.add('up');
    setTimeout(() => clearGnomeHole(hole), 700 + gnomeRand(500));
  }
  game.popId = setTimeout(popGnome, 600 + gnomeRand(400));
}

function startGnomeRound() {
  if (game.running) return;
  game.running = true;
  game.score = 0;
  game.timeLeft = GNOME_ROUND_SECONDS;
  updateGnomeHud();
  $('#game-message').textContent = 'Go go go!';
  $('#game-start').textContent = 'Running…';
  $('#game-start').disabled = true;

  game.timerId = setInterval(() => {
    game.timeLeft -= 1;
    updateGnomeHud();
    if (game.timeLeft <= 0) endGnomeRound();
  }, 1000);
  popGnome();

  if (window.posthog) posthog.capture('game_started', { game: 'whack_a_gnome' });
}

function stopGnomeTimers() {
  clearInterval(game.timerId);
  clearTimeout(game.popId);
  game.holes.forEach(clearGnomeHole);
}

function endGnomeRound() {
  if (!game.running) return;
  game.running = false;
  stopGnomeTimers();
  const isBest = game.score > game.best;
  if (isBest) {
    game.best = game.score;
    localStorage.setItem('gnome-best', String(game.best));
  }
  updateGnomeHud();
  $('#game-message').textContent = isBest
    ? `New best: ${game.score} gnomes whacked! 🏆`
    : `Time! You whacked ${game.score}. Best is ${game.best}.`;
  $('#arcade-output').textContent = `Last score: ${game.score} · Best: ${game.best}`;
  $('#game-start').textContent = 'Play Again';
  $('#game-start').disabled = false;

  if (window.posthog) posthog.capture('game_over', { game: 'whack_a_gnome', score: game.score, best: game.best });
  // Mirror the score to the server so it lands as a server-side event too. Failure
  // is non-fatal — the game already ended client-side.
  fetchJson('/api/game/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ score: game.score }),
  }).catch(() => {});
}

function openGame() {
  buildGnomeGrid();
  updateGnomeHud();
  $('#game-message').textContent = 'Whack the critters. Avoid the 💣.';
  $('#game-start').textContent = 'Start';
  $('#game-start').disabled = false;
  $('#game-modal').hidden = false;
  if (window.posthog) posthog.capture('game_opened', { game: 'whack_a_gnome' });
}

function closeGame() {
  endGnomeRound();
  $('#game-modal').hidden = true;
}

bindClick($('#btn-open-game'), openGame);
$('#game-start').addEventListener('click', startGnomeRound);
$('#game-close').addEventListener('click', closeGame);
$('#game-modal').addEventListener('click', (e) => {
  if (e.target === $('#game-modal')) closeGame();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#game-modal').hidden) closeGame();
});

// Feature flags act as kill switches for a couple of the chaos toys. A button is
// hidden only when its flag is explicitly disabled; if PostHog is offline or the
// flag doesn't exist yet, getFeatureFlag returns undefined and the button stays.
function applyFeatureFlags() {
  const gates = [
    { el: $('#btn-party'), flag: 'party-mode-enabled' },
    { el: $('#btn-cat-mode'), flag: 'cat-mode-enabled' },
  ];
  for (const { el, flag } of gates) {
    if (!el) continue;
    const value = window.posthog ? posthog.getFeatureFlag(flag) : undefined;
    el.style.display = value === false ? 'none' : '';
  }
}

if (window.posthog) {
  posthog.onFeatureFlags(applyFeatureFlags);
} else {
  applyFeatureFlags();
}

loadStatus();
setInterval(loadStatus, 30000);
