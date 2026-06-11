require('dotenv').config();

const express = require('express');
const path = require('path');
const { PostHog } = require('posthog-node');

const app = express();
const PORT = process.env.PORT || 3411;
const POSTHOG_HOST = process.env.POSTHOG_HOST || 'https://us.i.posthog.com';

const posthog = process.env.POSTHOG_API_KEY
  ? new PostHog(process.env.POSTHOG_API_KEY, { host: POSTHOG_HOST })
  : null;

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
app.use(express.static(path.join(__dirname, 'public')));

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

app.get('/api/dice', (req, res) => {
  const sides = Math.min(Math.max(parseInt(req.query.sides, 10) || 6, 2), 100);
  const roll = Math.floor(Math.random() * sides) + 1;
  capture(req, 'dice_rolled', { sides, roll });
  res.json({
    sides,
    roll,
    commentary:
      Math.random() > 0.8 ? 'Critical hit on your expectations.' : 'The dice have spoken.',
  });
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

async function shutdown() {
  if (posthog) await posthog.shutdown();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

app.listen(PORT, () => {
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
