import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { makePin, normalizeQuiz, scoreAnswer } from './server-logic.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const port = Number(process.env.PORT || 8080);
const maxPlayers = Math.max(2, Math.min(500, Number(process.env.MAX_PLAYERS || 100)));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { pingInterval: 25000, pingTimeout: 20000, maxHttpBufferSize: 1e6 });
const rooms = new Map();
const storeFile = path.join(dataDir, 'rooms.json');
let saveQueue = Promise.resolve();

app.disable('x-powered-by');
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'only17', rooms: rooms.size, uptime: Math.round(process.uptime()) }));
app.get('/api/config', (_req, res) => res.json({ title: 'ONLY 17', maxPlayers }));
app.get('/api/quiz-summary', async (_req, res) => {
  try {
    const imported = JSON.parse(await fs.readFile(path.join(root, 'data', 'quiz.json'), 'utf8'));
    const quiz = normalizeQuiz(imported);
    res.set('Cache-Control', 'no-store');
    res.json({ title: quiz.title, questionCount: quiz.questions.length });
  } catch (error) {
    res.status(404).json({ error: 'Оригинальная викторина пока недоступна.' });
  }
});
app.get('/api/qr', async (req, res) => {
  const text = String(req.query.text || '').slice(0, 1500);
  if (!text || !/^https?:\/\//i.test(text)) return res.status(400).json({ error: 'Нужна полная ссылка для QR-кода.' });
  try { res.json({ dataUrl: await QRCode.toDataURL(text, { width: 280, margin: 1, errorCorrectionLevel: 'M' }) }); }
  catch { res.status(500).json({ error: 'Не удалось создать QR-код.' }); }
});
app.use(express.static(path.join(root, 'public'), { etag: true, maxAge: '1h' }));
app.get(/.*/, (_req, res) => res.sendFile(path.join(root, 'public', 'index.html')));

const randomToken = () => crypto.randomBytes(24).toString('base64url');
const safeName = (value) => String(value || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18);
const getRoom = (pin) => rooms.get(String(pin || ''));
const activePlayers = (room) => [...room.players.values()].map(p => ({ id: p.id, name: p.name, score: p.score, connected: p.connected }));
const remaining = (room) => room.status === 'question' ? Math.max(0, room.endsAt - Date.now()) : (room.pausedRemainingMs || 0);

function questionState(room, reveal, host) {
  const q = room.quiz.questions[room.questionIndex];
  if (!q) return null;
  return { text: q.text, answers: q.answers, ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}), ...(reveal || host ? { correctIndex: q.correctIndex } : {}) };
}
function stateFor(room, member) {
  const reveal = room.status === 'reveal' || room.status === 'finished';
  const player = member.role === 'player' ? room.players.get(member.playerId) : null;
  const showResults = reveal || member.role === 'host';
  const visiblePlayers = activePlayers(room).map(p => showResults ? p : ({ ...p, score: p.score - (room.players.get(p.id).lastPoints || 0) }));
  const duration = room.durationMs || 1;
  const timeLeft = remaining(room);
  return {
    role: member.role, pin: room.pin, title: room.title, status: room.status,
    questionNumber: Math.max(0, room.questionIndex + 1), questionCount: room.quiz.questions.length,
    question: questionState(room, reveal, member.role === 'host'),
    remainingSeconds: Math.ceil(timeLeft / 1000),
    remainingPercent: room.status === 'question' ? Math.max(0, Math.min(100, timeLeft / duration * 100)) : 0,
    players: visiblePlayers,
    answeredCount: [...room.players.values()].filter(p => p.answered).length,
    answerCounts: showResults ? [0, 1, 2, 3].map(i => [...room.players.values()].filter(p => p.lastAnswer === i).length) : [0, 0, 0, 0],
    correctCount: showResults ? [...room.players.values()].filter(p => p.lastCorrect).length : 0,
    self: player ? { id: player.id, name: player.name, score: showResults ? player.score : player.score - (player.lastPoints || 0), answered: player.answered, isCorrect: reveal ? player.lastCorrect : null, pointsEarned: reveal ? player.lastPoints : 0 } : null,
    leaderboard: visiblePlayers.slice().sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)),
    ...(member.role === 'host' ? { host: true } : {})
  };
}
async function broadcast(room) {
  const sockets = await io.in(room.pin).fetchSockets();
  for (const socket of sockets) {
    const member = socket.data.role === 'host' ? { role: 'host' } : { role: 'player', playerId: socket.data.playerId };
    socket.emit('game:state', stateFor(room, member));
  }
}
function serializeRoom(room) {
  return {
    pin: room.pin, title: room.title, hostToken: room.hostToken, quiz: room.quiz,
    status: room.status === 'question' ? 'paused' : room.status,
    resumeStatus: room.status === 'question' ? 'question' : room.resumeStatus,
    pausedRemainingMs: room.status === 'question' ? remaining(room) : room.pausedRemainingMs,
    questionIndex: room.questionIndex, durationMs: room.durationMs,
    players: [...room.players.values()].map(p => ({ ...p, connected: false })),
    createdAt: room.createdAt, updatedAt: Date.now()
  };
}
function persist() {
  const payload = JSON.stringify({ savedAt: new Date().toISOString(), rooms: [...rooms.values()].map(serializeRoom).slice(-100) });
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    await fs.mkdir(dataDir, { recursive: true });
    const temp = `${storeFile}.tmp`;
    await fs.writeFile(temp, payload, { mode: 0o600 });
    await fs.rename(temp, storeFile);
  });
  return saveQueue;
}
function stopTimer(room) { if (room.timer) clearInterval(room.timer); room.timer = null; }
async function reveal(room) {
  if (room.status !== 'question') return;
  stopTimer(room); room.status = 'reveal'; room.pausedRemainingMs = 0;
  await persist(); await broadcast(room);
}
function startTimer(room) {
  stopTimer(room);
  const q = room.quiz.questions[room.questionIndex];
  room.durationMs = q.timeLimit * 1000;
  room.endsAt = Date.now() + (room.pausedRemainingMs > 0 ? room.pausedRemainingMs : room.durationMs);
  room.pausedRemainingMs = 0; room.status = 'question';
  room.timer = setInterval(async () => {
    if (room.status !== 'question') return;
    await broadcast(room);
    if (Date.now() >= room.endsAt) await reveal(room);
  }, 500);
}
function newPlayer(name) {
  return { id: crypto.randomBytes(6).toString('hex'), token: randomToken(), name, score: 0, connected: true, answered: false, lastAnswer: null, lastCorrect: false, lastPoints: 0, joinedAt: Date.now() };
}
function attachHost(socket, room) {
  if (room.hostSocketId && room.hostSocketId !== socket.id) {
    const old = io.sockets.sockets.get(room.hostSocketId);
    if (old) old.leave(room.pin);
  }
  room.hostSocketId = socket.id; socket.join(room.pin); socket.data.role = 'host'; socket.data.pin = room.pin;
}
function attachPlayer(socket, room, player) {
  if (player.socketId && player.socketId !== socket.id) {
    const old = io.sockets.sockets.get(player.socketId);
    if (old) old.leave(room.pin);
  }
  player.socketId = socket.id; player.connected = true;
  socket.join(room.pin); socket.data.role = 'player'; socket.data.pin = room.pin; socket.data.playerId = player.id;
}
async function nextQuestion(room) {
  if (room.questionIndex + 1 >= room.quiz.questions.length) {
    room.status = 'finished'; stopTimer(room); await persist(); return broadcast(room);
  }
  room.questionIndex += 1;
  for (const p of room.players.values()) { p.answered = false; p.lastAnswer = null; p.lastCorrect = false; p.lastPoints = 0; }
  startTimer(room); await persist(); await broadcast(room);
}

io.on('connection', socket => {
  function onRequest(event, handler) {
    socket.on(event, (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return reply({ ok: false, error: 'Некорректный запрос.' });
      Promise.resolve().then(() => handler(payload, reply)).catch(error => {
        console.error('Socket request failed:', error.message);
        reply({ ok: false, error: 'Не удалось выполнить запрос.' });
      });
    });
  }
  onRequest('host:create', async (payload = {}, ack = () => {}) => {
    try {
      const quiz = normalizeQuiz(payload.quiz);
      const pin = makePin(new Set(rooms.keys()));
      const room = { pin, title: String(payload.title || quiz.title).trim().slice(0, 70), hostToken: randomToken(), quiz, players: new Map(), status: 'lobby', resumeStatus: 'lobby', questionIndex: -1, endsAt: 0, durationMs: 0, pausedRemainingMs: 0, timer: null, hostSocketId: null, createdAt: Date.now() };
      rooms.set(pin, room); attachHost(socket, room); await persist();
      ack({ ok: true, pin, hostToken: room.hostToken, state: stateFor(room, { role: 'host' }) });
    } catch (e) { ack({ ok: false, error: e.message || 'Не удалось создать комнату.' }); }
  });
  onRequest('host:create-default', async (_payload = {}, ack = () => {}) => {
    try {
      const imported = JSON.parse(await fs.readFile(path.join(root, 'data', 'quiz.json'), 'utf8'));
      const quiz = normalizeQuiz(imported);
      const pin = makePin(new Set(rooms.keys()));
      const room = { pin, title: quiz.title, hostToken: randomToken(), quiz, players: new Map(), status: 'lobby', resumeStatus: 'lobby', questionIndex: -1, endsAt: 0, durationMs: 0, pausedRemainingMs: 0, timer: null, hostSocketId: null, createdAt: Date.now() };
      rooms.set(pin, room); attachHost(socket, room); await persist();
      ack({ ok: true, pin, hostToken: room.hostToken, state: stateFor(room, { role: 'host' }) });
    } catch (e) { ack({ ok: false, error: e.message || 'Не удалось загрузить оригинальную викторину.' }); }
  });
  onRequest('host:resume', async ({ pin, token } = {}, ack = () => {}) => {
    const room = getRoom(pin);
    if (!room || token !== room.hostToken) return ack({ ok: false, error: 'Комната или ключ ведущего не найдены.' });
    attachHost(socket, room);
    if (room.status === 'paused') { room.status = room.resumeStatus || 'lobby'; if (room.status === 'question') startTimer(room); }
    await persist(); await broadcast(room); ack({ ok: true, state: stateFor(room, { role: 'host' }) });
  });
  onRequest('player:join', async ({ pin, name, token } = {}, ack = () => {}) => {
    const room = getRoom(pin); const clean = safeName(name);
    if (!room) return ack({ ok: false, error: 'Комната не найдена. Проверь PIN.' });
    if (!clean) return ack({ ok: false, error: 'Введи имя участника.' });
    if (room.status === 'finished') return ack({ ok: false, error: 'Эта игра уже завершена.' });
    let player = [...room.players.values()].find(p => token && p.token === token);
    if (!player) {
      if (room.players.size >= maxPlayers) return ack({ ok: false, error: 'В комнате достигнут лимит участников.' });
      player = newPlayer(clean); room.players.set(player.id, player);
    } else player.name = clean;
    attachPlayer(socket, room, player); await persist(); await broadcast(room);
    ack({ ok: true, token: player.token, state: stateFor(room, { role: 'player', playerId: player.id }) });
  });
  onRequest('host:start', async ({ pin, token } = {}, ack = () => {}) => {
    const room = getRoom(pin);
    if (!room || token !== room.hostToken || socket.data.role !== 'host' || socket.data.pin !== pin) return ack({ ok: false, error: 'Нет доступа к комнате.' });
    if (room.status !== 'lobby') return ack({ ok: false, error: 'Игра уже началась.' });
    await nextQuestion(room); ack({ ok: true });
  });
  onRequest('player:answer', async ({ pin, index } = {}, ack = () => {}) => {
    const room = getRoom(pin); const player = room?.players.get(socket.data.playerId);
    if (!room || !player || socket.data.pin !== pin || player.socketId !== socket.id || room.status !== 'question' || Date.now() >= room.endsAt) return ack({ ok: false, error: 'Сейчас нельзя ответить.' });
    if (player.answered) return ack({ ok: false, error: 'Ответ уже принят.' });
    const q = room.quiz.questions[room.questionIndex];
    if (!Number.isInteger(index) || index < 0 || index >= q.answers.length) return ack({ ok: false, error: 'Некорректный вариант ответа.' });
    player.answered = true; player.lastAnswer = index; player.lastCorrect = index === q.correctIndex;
    player.lastPoints = player.lastCorrect ? scoreAnswer(true, remaining(room), room.durationMs) : 0;
    player.score += player.lastPoints; await persist(); await broadcast(room); ack({ ok: true });
  });
  onRequest('host:next', async ({ pin, token } = {}, ack = () => {}) => {
    const room = getRoom(pin);
    if (!room || token !== room.hostToken || socket.data.role !== 'host' || socket.data.pin !== pin || room.status !== 'reveal') return ack({ ok: false, error: 'Следующий вопрос пока недоступен.' });
    await nextQuestion(room); ack({ ok: true });
  });
  onRequest('host:finish', async ({ pin, token } = {}, ack = () => {}) => {
    const room = getRoom(pin);
    if (!room || token !== room.hostToken || socket.data.role !== 'host' || socket.data.pin !== pin) return ack({ ok: false, error: 'Нет доступа к комнате.' });
    stopTimer(room); room.status = 'finished'; await persist(); await broadcast(room); ack({ ok: true });
  });
  socket.on('disconnect', async () => {
    const pin = socket.data.pin; const room = getRoom(pin);
    if (!room) return;
    if (socket.data.role === 'host' && room.hostSocketId === socket.id) {
      room.hostSocketId = null;
      if (room.status === 'question') { room.pausedRemainingMs = remaining(room); room.resumeStatus = 'question'; room.status = 'paused'; stopTimer(room); }
    } else if (socket.data.role === 'player') {
      const player = room.players.get(socket.data.playerId);
      if (player?.socketId === socket.id) { player.connected = false; player.socketId = null; }
    }
    await persist(); await broadcast(room);
  });
});

async function restore() {
  try {
    const parsed = JSON.parse(await fs.readFile(storeFile, 'utf8'));
    for (const saved of parsed.rooms || []) {
      if (!saved.pin || !saved.quiz?.questions?.length || !saved.hostToken) continue;
      const players = new Map((saved.players || []).map(p => [p.id, { ...p, connected: false, socketId: null }]));
      rooms.set(saved.pin, { ...saved, players, timer: null, hostSocketId: null, status: saved.status === 'question' ? 'paused' : saved.status, resumeStatus: saved.resumeStatus || (saved.status === 'question' ? 'question' : 'lobby') });
    }
  } catch (e) { if (e.code !== 'ENOENT') console.error('Room restore failed:', e.message); }
}
await restore();
httpServer.listen(port, '0.0.0.0', () => console.log(`ONLY 17 listening on ${port}`));
