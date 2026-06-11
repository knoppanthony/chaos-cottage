// override: true so values in .env win over any stale POSTHOG_* vars already
// exported in the shell environment (dotenv keeps pre-existing process.env values
// otherwise, which can silently inject the wrong project key).
require('dotenv').config({ override: true });

const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const path = require('path');
const { PostHog, setupExpressErrorHandler } = require('posthog-node');

const app = express();
const PORT = process.env.PORT || 3411;
const POSTHOG_HOST = process.env.POSTHOG_HOST || 'https://us.i.posthog.com';
const POSTHOG_KEY = process.env.POSTHOG_API_KEY || '';
// Feature Flags Secure API key (phs_). When present, posthog-node fetches flag
// definitions and evaluates flags locally — no per-call network round-trip.
const POSTHOG_SECRET_KEY = process.env.POSTHOG_SECRET_API_KEY || '';

const posthog = POSTHOG_KEY
  ? new PostHog(POSTHOG_KEY, {
      host: POSTHOG_HOST,
      enableExceptionAutocapture: true,
      // Enables local feature flag evaluation when a secure key is configured.
      personalApiKey: POSTHOG_SECRET_KEY || undefined,
    })
  : null;

// Flags whose values are safe to send to the browser (bootstrapped to avoid flag
// flicker). Server-only flags like `spicy-commentary` are deliberately NOT listed,
// so they never leave the server.
const CLIENT_FLAG_KEYS = ['party-mode-enabled', 'cat-mode-enabled'];

const WISDOM = [
  'The moon is just the sky\'s night light.',
  'Every sandwich is technically a hand taco.',
  'Ducks are just wet chickens with better PR.',
  'Your keyboard has never typed the word "quokka" enough.',
  'Bananas are berries. Strawberries are not. The universe is chaotic.',
  'If you microwave a grape it might plasma. Please don\'t.',
  'Somewhere, a goose is planning something.',
  'The snooze button is a tiny rebellion against time itself.',
];

const COMPLIMENTS = [
  'Your browser choice radiates main-character energy.',
  'You have excellent taste in test applications.',
  'Scientists agree: you are at least 12% cooler than average.',
  'Your click accuracy is suspiciously good. Are you a wizard?',
  'The committee has voted: you may keep existing.',
  'Your localhost game is strong today.',
];

function distinctId(req) {
  return req.get('x-distinct-id') || 'chaos-cottage-localhost';
}

// posthog-js stores its state in a cookie named `ph_<projectKey>_posthog` whose
// JSON value carries the visitor's distinct_id. Reading it lets the server evaluate
// flags for the SAME id the browser will use, so bootstrapped values match.
function browserDistinctId(req) {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader || !POSTHOG_KEY) return null;
  const name = `ph_${POSTHOG_KEY}_posthog`;
  const match = cookieHeader.split(';').find((c) => c.trim().startsWith(`${name}=`));
  if (!match) return null;
  try {
    const value = decodeURIComponent(match.split('=').slice(1).join('='));
    return JSON.parse(value).distinct_id || null;
  } catch {
    return null;
  }
}

// Build the bootstrap object posthog-js consumes to render flags with no flicker:
// the visitor's distinct id plus a whitelist of client-safe flag values.
async function buildBootstrap(req) {
  if (!posthog) return { featureFlags: {} };
  const distinct = browserDistinctId(req) || crypto.randomUUID();
  const all = await posthog.getAllFlags(distinct);
  const featureFlags = {};
  for (const key of CLIENT_FLAG_KEYS) {
    if (key in all) featureFlags[key] = all[key];
  }
  return { distinctID: distinct, featureFlags };
}

function capture(req, event, properties = {}) {
  if (!posthog) return;

  posthog.capture({
    distinctId: distinctId(req),
    event,
    properties: {
      source: 'chaos-cottage',
      path: req.path,
      method: req.method,
      ...properties,
    },
  });
}

app.use(express.json());

// Serve index.html with the PostHog key/host injected at render time so the
// browser SDK can initialize without a build step. Registered before the static
// middleware (which has its index fallback disabled) so this handler wins for "/".
// Key/host are static, so substitute them once; the per-request bootstrap (flags)
// is injected in the handler.
const INDEX_TEMPLATE = fs
  .readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8')
  .replace(/__POSTHOG_KEY__/g, POSTHOG_KEY)
  .replace(/__POSTHOG_HOST__/g, POSTHOG_HOST);

app.get('/', async (req, res) => {
  const bootstrap = await buildBootstrap(req);
  const html = INDEX_TEMPLATE.replace('__POSTHOG_BOOTSTRAP__', JSON.stringify(bootstrap));
  res.type('html').send(html);
});

app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.get('/api/status', (req, res) => {
  capture(req, 'api_status_requested');
  res.json({
    ok: true,
    mood: ['chaotic neutral', 'delightfully unhinged', 'mildly caffeinated'][
      Math.floor(Math.random() * 3)
    ],
    uptimeSeconds: Math.floor(process.uptime()),
    serverTime: new Date().toISOString(),
  });
});

app.get('/api/wisdom', (req, res) => {
  const wisdom = WISDOM[Math.floor(Math.random() * WISDOM.length)];
  const wisdomLevel = Math.floor(Math.random() * 100);
  capture(req, 'wisdom_fetched', { wisdomLevel });
  res.json({ wisdom, wisdomLevel });
});

app.get('/api/compliment', (req, res) => {
  const compliment = COMPLIMENTS[Math.floor(Math.random() * COMPLIMENTS.length)];
  const sincerity = (Math.random() * 0.3 + 0.7).toFixed(2);
  capture(req, 'compliment_fetched', { sincerity: Number(sincerity) });
  res.json({ compliment, sincerity });
});

app.post('/api/echo', (req, res) => {
  capture(req, 'echo_sent', {
    payloadKeys: Object.keys(req.body || {}),
  });
  res.json({
    echoed: req.body,
    note: 'We heard you. We are not sure we understood you.',
    timestamp: Date.now(),
  });
});

app.get('/api/dice', async (req, res) => {
  const sides = Math.min(Math.max(parseInt(req.query.sides, 10) || 6, 2), 100);
  const roll = Math.floor(Math.random() * sides) + 1;
  capture(req, 'dice_rolled', { sides, roll });

  // Server-only flag, evaluated locally — never exposed to the browser. This is the
  // kind of backend branch the secure key unlocks (e.g. picking a code path).
  const spicy = posthog
    ? await posthog.getFeatureFlag('spicy-commentary', distinctId(req))
    : false;
  const tame = Math.random() > 0.8 ? 'Critical hit on your expectations.' : 'The dice have spoken.';
  const commentary = spicy
    ? Math.random() > 0.8
      ? 'CHAOTIC NAT 20 — reality itself flinched.'
      : 'The dice have spoken, and they are judging you.'
    : tame;

  res.json({ sides, roll, commentary });
});

app.get('/api/error/400', (req, res) => {
  capture(req, 'error_400_triggered');
  res.status(400).json({
    error: 'Bad Request',
    message: 'Intentional 400 for testing purposes.',
  });
});

app.get('/api/error/500', (req, res) => {
  capture(req, 'error_500_triggered');
  res.status(500).json({
    error: 'Internal Server Error',
    message: 'Intentional 500 for testing purposes.',
  });
});

// Actually throws, so exception autocapture (via setupExpressErrorHandler) reports it.
app.get('/api/error/throw', (req, res) => {
  capture(req, 'error_throw_triggered');
  throw new Error('Intentional server-side exception for testing purposes.');
});

// Must be registered AFTER all routes: Express handles route errors internally,
// so the PostHog client only sees them through this error handler.
if (posthog) setupExpressErrorHandler(posthog, app);

async function shutdown() {
  if (posthog) await posthog.shutdown();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

const server = app.listen(PORT, () => {
  if (posthog) {
    posthog.capture({
      distinctId: 'chaos-cottage-server',
      event: 'server_started',
      properties: {
        port: PORT,
        nodeVersion: process.version,
      },
    });
    console.log('📊 PostHog events enabled');
  } else {
    console.log('⚠️  POSTHOG_API_KEY not set — analytics disabled');
  }

  console.log(`🏠 Chaos Cottage is open at http://localhost:${PORT}`);
});

// Without this, an EADDRINUSE (port already taken) emits an unhandled 'error'
// event on the server, which escalates to an uncaught exception — and, with
// exception autocapture on, a noisy error tracking issue. Handle it cleanly.
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} is already in use — is Chaos Cottage already running? Free the port (or set PORT) and try again.`);
    process.exit(1);
  }

  console.error('❌ Server error:', err);
  process.exit(1);
});
