import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { spawn, execFileSync } from 'child_process';
import { randomUUID } from 'crypto';
import http from 'http';
import os from 'os';
import fs from 'fs';
import path from 'path';

const PORT = process.env.PORT || 3000;
const MEDIA = path.resolve('media');
const COOKIES = process.env.YTDLP_COOKIES; // optional cookies.txt path (helps on cloud servers)
fs.mkdirSync(MEDIA, { recursive: true });

// yt-dlp needs a JS runtime for YouTube on newer versions; enable node if this build supports the flag.
let ytArgs = [];
try {
  const help = execFileSync('yt-dlp', ['--help'], { encoding: 'utf8', maxBuffer: 1e7 });
  if (help.includes('--js-runtimes')) ytArgs.push('--js-runtimes', 'node');
} catch { console.warn('WARNING: yt-dlp not found. Link/search features need it. Uploads still work.'); }
if (COOKIES && fs.existsSync(COOKIES)) { // copy: yt-dlp wants to write cookies back, secret files are read-only
  const c = path.join(os.tmpdir(), 'yt-cookies.txt'); fs.copyFileSync(COOKIES, c); ytArgs.push('--cookies', c);
}

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use(express.static('public'));
app.use('/media', express.static(MEDIA, { maxAge: '1h' }));
app.get('/health', (q, r) => r.send('ok'));

// ---------- helpers ----------
const run = (args) => new Promise((ok, no) => {
  const p = spawn('yt-dlp', [...ytArgs, ...args]);
  let out = '', err = '';
  p.stdout.on('data', d => out += d);
  p.stderr.on('data', d => err += d);
  p.on('error', () => no(new Error('Server-e yt-dlp install kora nei')));
  p.on('close', c => c === 0 ? ok(out) : no(new Error(friendly(err))));
});
const friendly = (e) => {
  if (/Sign in|bot/i.test(e)) return 'YouTube ei server-ke block korse. cookies.txt add koro (README dekho)';
  if (/private|login|log in|rate-limit|empty media/i.test(e)) return 'Link-ti private ba login lage. Public link dao';
  if (/resolve|Name or service|timed out|Network is unreachable|getaddrinfo|Connection refused/i.test(e)) return 'Internet connection nei ba site-e connect hocche na. Net check kore abar try koro';
  if (/Unsupported URL/i.test(e)) return 'Ei link support kore na';
  return e.split('\n').filter(Boolean).pop()?.replace(/^ERROR:\s*/, '') || 'Link theke audio ana jay nai';
};
const label = u => { const h = new URL(u).hostname;
  return /youtu/.test(h) ? 'YouTube' : /facebook|fb\.watch/.test(h) ? 'Facebook' : /instagram/.test(h) ? 'Instagram'
    : /tiktok/.test(h) ? 'TikTok' : /twitter|x\.com/.test(h) ? 'X' : /soundcloud/.test(h) ? 'SoundCloud' : 'Link'; };
const hits = new Map();
const limited = (ip) => { const n = Date.now(), a = (hits.get(ip) || []).filter(t => n - t < 600000); a.push(n); hits.set(ip, a); return a.length > 30; };

// ---------- upload ----------
const upload = multer({
  storage: multer.diskStorage({ destination: MEDIA, filename: (q, f, cb) => cb(null, randomUUID() + path.extname(f.originalname).toLowerCase().replace(/[^.\w]/g, '')) }),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (q, f, cb) => cb(null, /^(audio|video)\//.test(f.mimetype)),
});
app.post('/api/upload', (req, res) => upload.single('file')(req, res, err => {
  if (err || !req.file) return res.status(400).json({ error: err ? 'File boro (max 200MB)' : 'Shudhu audio/video file dao' });
  res.json({ id: req.file.filename, title: req.file.originalname.replace(/\.[^.]+$/, ''), url: '/media/' + req.file.filename, src: 'Upload' });
}));

// ---------- link -> audio (YouTube, Facebook, Instagram, TikTok, direct mp3/mp4 ...) ----------
const cache = new Map();
app.post('/api/resolve', async (req, res) => {
  try {
    if (limited(req.ip)) throw new Error('Onek beshi request. Ektu pore try koro');
    const u = String(req.body.url || '').trim();
    if (!/^https?:\/\//i.test(u)) throw new Error('http(s):// diye shuru hoa puro link paste koro');
    const hit = cache.get(u);
    if (hit && fs.existsSync(path.join(MEDIA, hit.id + '.mp3'))) return res.json(hit);
    const id = randomUUID();
    const out = await run(['-x', '--audio-format', 'mp3', '--no-playlist', '--no-simulate', '--match-filter', 'duration<=?3600',
      '--print', '%(title)s', '-o', `${MEDIA}/${id}.%(ext)s`, u]);
    if (!fs.existsSync(path.join(MEDIA, id + '.mp3'))) throw new Error('Video 1 ghonta-r beshi ba audio nei');
    const track = { id, title: out.split('\n')[0] || 'Track', url: `/media/${id}.mp3`, src: label(u) };
    cache.set(u, track);
    res.json(track);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/search', async (req, res) => {
  try {
    if (limited(req.ip)) throw new Error('Onek beshi request. Ektu pore try koro');
    const q = String(req.query.q || '').trim().slice(0, 100);
    if (!q) return res.json([]);
    const out = await run(['ytsearch8:' + q, '--flat-playlist', '--dump-json']);
    res.json(out.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).map(v => ({
      title: v.title, channel: v.channel || v.uploader, duration: v.duration,
      url: 'https://www.youtube.com/watch?v=' + v.id, thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` })));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

const has = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n')[0].trim() || true; } catch { return false; } };
const tools = { yt: has('yt-dlp', ['--version']), ffmpeg: has('ffmpeg', ['-version']) };
console.log('yt-dlp :', tools.yt || 'NOT FOUND  (install: winget install yt-dlp.yt-dlp)');
console.log('ffmpeg :', tools.ffmpeg ? 'ok' : 'NOT FOUND  (install: winget install Gyan.FFmpeg)');
app.get('/api/status', (q, r) => r.json({ yt: !!tools.yt, ytVersion: tools.yt, ffmpeg: !!tools.ffmpeg }));
app.get('/api/qr', async (req, res) => res.type('svg').send(await QRCode.toString(String(req.query.u || '').slice(0, 300), { type: 'svg', margin: 1 })));
app.get('/api/info', (q, r) => r.json({ port: PORT, lan: Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address) }));

// delete media older than 24h
setInterval(() => fs.readdir(MEDIA, (e, fl) => (fl || []).forEach(f => {
  const p = path.join(MEDIA, f); fs.stat(p, (e2, s) => { if (!e2 && Date.now() - s.mtimeMs > 864e5) fs.unlink(p, () => {}); }); })), 36e5);

// ---------- rooms + realtime sync ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map();
const getRoom = c => rooms.get(c) || rooms.set(c, { q: [], cur: null, playing: false, loop: false, startAt: 0, pos: 0, ws: new Set() }).get(c);
const snap = r => ({ t: 'state', q: r.q, cur: r.cur, playing: r.playing, loop: r.loop, startAt: r.startAt, pos: r.pos, devs: [...r.ws].map(w => ({ id: w.id, name: w.nick })) });
const broadcast = r => { const s = JSON.stringify(snap(r)); r.ws.forEach(w => w.readyState === 1 && w.send(s)); };
const posNow = r => r.playing ? Math.max(r.pos, r.pos + (Date.now() - r.startAt) / 1000) : r.pos;
const play = (r, id, pos = 0) => { r.cur = id; r.pos = pos; r.playing = true; r.startAt = Date.now() + 1000; };

wss.on('connection', ws => {
  let r; ws.id = randomUUID().slice(0, 6);
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'ping') return ws.send(JSON.stringify({ t: 'pong', c: m.c, s: Date.now() }));
    if (m.t === 'join') {
      ws.nick = String(m.name || 'Device').slice(0, 20);
      r = getRoom(String(m.room).replace(/[^\w]/g, '').slice(0, 12).toUpperCase());
      r.ws.add(ws); ws.send(JSON.stringify({ t: 'hello', id: ws.id })); return broadcast(r);
    }
    if (!r) return;
    const i = r.q.findIndex(x => x.id === r.cur);
    if (m.t === 'add' && m.track && /^\/media\/[\w.-]+$/.test(m.track.url || '') && r.q.length < 200) {
      r.q.push({ id: String(m.track.id), title: String(m.track.title).slice(0, 200), url: m.track.url, src: String(m.track.src || 'Link').slice(0, 12) });
      if (!r.cur) play(r, r.q[r.q.length - 1].id);
    } else if (m.t === 'play') {
      if (r.q.some(x => x.id === m.id)) play(r, m.id); else if (r.cur && !r.playing) play(r, r.cur, r.pos);
    } else if (m.t === 'pause' && r.playing) { r.pos = posNow(r); r.playing = false; }
    else if (m.t === 'seek' && r.cur) play(r, r.cur, Math.max(0, +m.pos || 0));
    else if (m.t === 'prev' && i > 0) play(r, r.q[i - 1].id);
    else if (m.t === 'loop') r.loop = !r.loop;
    else if (m.t === 'next' || (m.t === 'ended' && m.id === r.cur)) {
      const n = r.q[i + 1] || (r.loop ? r.q[0] : null);
      if (n) play(r, n.id); else { r.playing = false; r.pos = 0; }
    } else if (m.t === 'remove') {
      r.q = r.q.filter(x => x.id !== m.id);
      if (r.cur === m.id) { r.cur = null; r.playing = false; r.pos = 0; }
    }
    broadcast(r);
  });
  ws.on('close', () => { if (r) { r.ws.delete(ws); if (!r.ws.size) setTimeout(() => !r.ws.size && rooms.delete([...rooms].find(([, v]) => v === r)?.[0]), 6e5); else broadcast(r); } });
});
server.listen(PORT, '0.0.0.0', () => console.log('SyncBeat running on http://localhost:' + PORT));
