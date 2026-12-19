import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';

const game = readFileSync(new URL('../Southwind_GM4.html', import.meta.url));
const controller = readFileSync(new URL('./controller.html', import.meta.url));
const secret = () => randomBytes(16).toString('hex');
const owner = secret();
let room = randomBytes(4).toString('hex').toUpperCase();
const slots = [null, null, null]; // P2, P3, P4
const port = Number(process.env.PORT || 4879);
const SEAT_EXPIRE_MS = 12000;
const INPUT_STALE_MS = 900;
const HOST_STALE_MS = 3000;

let state = null;
let lastHostPing = 0;
let interfaces = {};
try {
  interfaces = networkInterfaces();
} catch {
  console.warn('無法列出網卡，僅允許本機測試');
}

const addresses = Object.values(interfaces)
  .flat()
  .filter((it) => it && it.family === 'IPv4' && !it.internal)
  .map((it) => it.address);
const hosts = new Set(['127.0.0.1', 'localhost', ...addresses].map((ip) => `${ip}:${port}`));

function sweepExpired(now) {
  for (let i = 0; i < slots.length; i++) {
    const p = slots[i];
    if (p && now - p.t > SEAT_EXPIRE_MS) {
      slots[i] = null;
    }
  }
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const reply = (data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };

  const remoteAddr = req.socket.remoteAddress || '';
  const local = remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr === '::ffff:127.0.0.1';
  if (!hosts.has(String(req.headers.host || ''))) return reply({ error: 'Host rejected' }, 403);

  if (req.method === 'GET' && (req.url === '/' || (local && req.url === '/play'))) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(req.url === '/' ? controller : game);
    return;
  }

  if (
    req.method !== 'POST' ||
    req.headers.origin !== `http://${req.headers.host}` ||
    !String(req.headers['content-type'] || '').startsWith('application/json')
  ) {
    return reply({ error: 'Origin or content-type rejected' }, 403);
  }

  let data;
  try {
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 65536) return reply({ error: 'Payload too large' }, 413);
    }
    data = raw ? JSON.parse(raw) : {};
  } catch {
    return reply({ error: 'Invalid JSON' }, 400);
  }

  const now = Date.now();
  sweepExpired(now);
  const authHeader = String(req.headers.authorization || '');

  // Host poll / state push
  if (local && req.url === '/room/host' && authHeader === `Bearer ${owner}`) {
    state = data;
    lastHostPing = now;
    return reply({
      room,
      seats: slots.map((p, i) => ({
        slot: i + 2,
        connected: Boolean(p && now - p.t <= SEAT_EXPIRE_MS),
        active: Boolean(p && now - p.t < INPUT_STALE_MS),
      })),
      inputs: slots.map((p, i) => (state?.players?.[i + 1] && p && now - p.t < INPUT_STALE_MS ? p.input : null)),
    });
  }

  // Host explicit room reopen / kick expired or all guests
  if (local && req.url === '/room/reset' && authHeader === `Bearer ${owner}`) {
    room = randomBytes(4).toString('hex').toUpperCase();
    for (let i = 0; i < slots.length; i++) slots[i] = null;
    return reply({ room, ok: true });
  }

  // Guest join or sessionStorage token reconnect
  if (req.url === '/room/join') {
    const reqRoom = String(data?.room || '').trim().toUpperCase();
    if (reqRoom !== room) return reply({ error: '房號有誤' }, 403);

    const prevKey = typeof data?.reconnectKey === 'string' ? data.reconnectKey : '';
    if (prevKey) {
      const existingIdx = slots.findIndex((p) => p && p.key === prevKey);
      if (existingIdx >= 0) {
        slots[existingIdx].t = now;
        return reply({ key: prevKey, slot: existingIdx + 2, rejoined: true });
      }
    }

    const i = slots.findIndex((p) => !p || now - p.t > 5000);
    if (i < 0) return reply({ error: '隊伍已滿（上限 3 名隊員）' }, 409);
    const key = secret();
    slots[i] = { key, t: now, input: null };
    return reply({ key, slot: i + 2, rejoined: false });
  }

  // Guest disconnect (release seat cleanly)
  if (req.url === '/room/leave') {
    const idx = slots.findIndex((p) => p && authHeader === `Bearer ${p.key}`);
    if (idx >= 0) slots[idx] = null;
    return reply({ ok: true });
  }

  // Guest joystick / action heartbeat
  const slotIdx = slots.findIndex((p) => p && authHeader === `Bearer ${p.key}`);
  if (slotIdx < 0 || req.url !== '/room/pad') {
    return reply({ error: '連線已失效，請重新加入' }, 403);
  }
  const slot = slots[slotIdx];
  const axis = (x) => (Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0);
  slot.t = now;
  slot.input = {
    x: axis(data?.x),
    y: axis(data?.y),
    attack: data?.attack === true,
    skill: data?.skill === true,
  };
  return reply({
    room,
    state: now - lastHostPing < HOST_STALE_MS ? state : null,
    hostAlive: now - lastHostPing < HOST_STALE_MS,
  });
});

server.on('error', (e) => {
  console.error(e.message);
  process.exitCode = 1;
});

server.listen(port, '0.0.0.0', () => {
  const url = `http://127.0.0.1:${port}/play#host=${owner}`;
  console.log('主機專用，請勿分享：', url);
  console.log('房號：', room, '｜請主機進入 GM，補滿四人後回戰場即可開始同步。');
  for (const addr of addresses) {
    console.log(`手機連同一個 Wi-Fi，開啟 http://${addr}:${port}/`);
  }
  console.log('僅限可信區網使用，請勿開放至公網。關閉視窗即停止連線。');
  if (process.platform === 'win32' && !process.env.NO_OPEN) {
    spawn('explorer.exe', [url], { stdio: 'ignore' });
  }
});
