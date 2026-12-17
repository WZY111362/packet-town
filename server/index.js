/**
 * 图形学小镇服务器
 * Express 静态服务 + REST API + WebSocket 实时联机
 */
import express from 'express';
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getPlayer, upsertPlayer, saveProgress, leaderboard,
  addChat, recentChat, addRelayWin, relayHistory, serverStats,
} from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.json());
app.use(express.static(PUBLIC_DIR));

/* ================= REST API ================= */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/leaderboard', (_req, res) => {
  res.json({ list: leaderboard(20) });
});

app.get('/api/stats', (_req, res) => {
  res.json(serverStats());
});

app.post('/api/player', (req, res) => {
  const { id, name } = req.body || {};
  if (!id || !name) return res.status(400).json({ error: '缺少 id 或 name' });
  res.json(upsertPlayer(String(id).slice(0, 64), String(name).slice(0, 24)));
});

app.get('/api/player/:id', (req, res) => {
  const player = getPlayer(req.params.id);
  if (!player) return res.status(404).json({ error: '玩家不存在' });
  res.json(player);
});

app.post('/api/player/:id/progress', (req, res) => {
  const { coins, xp, completed } = req.body || {};
  if (typeof coins !== 'number' || typeof xp !== 'number' || !Array.isArray(completed)) {
    return res.status(400).json({ error: '进度数据格式错误' });
  }
  res.json(saveProgress(req.params.id, { coins, xp, completed }));
});

app.get('/api/chat', (_req, res) => {
  res.json({ list: recentChat(20) });
});

app.get('/api/relay/history', (_req, res) => {
  res.json({ list: relayHistory(10) });
});

/* ================= WebSocket 联机 ================= */

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

/** 在线玩家：ws -> { id, name, x, y, z, rot, coins, xp, completed } */
const online = new Map();

/** 当前竞速事件 */
let relay = null; // { landmark, reward, expiresAt, ended }
let relaySeq = 0;

function broadcast(obj, exclude = null) {
  const data = JSON.stringify(obj);
  for (const [ws] of online) {
    if (ws !== exclude && ws.readyState === WebSocket.OPEN) ws.send(data);
  }
}

function playerList() {
  return [...online.values()].map(({ ws, ...p }) => p);
}

function send(ws, obj) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

wss.on('connection', (ws) => {
  const state = {
    ws, id: '', name: '游客', x: 0, y: 0, z: 0, rot: 0,
    coins: 0, xp: 0, completed: [], lastMove: 0,
  };
  online.set(ws, state);

  send(ws, {
    type: 'welcome',
    players: playerList(),
    chat: recentChat(20),
    leaderboard: leaderboard(10),
    stats: serverStats(),
    relay,
  });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    switch (msg.type) {
      case 'join': {
        state.id = String(msg.id || '').slice(0, 64);
        state.name = String(msg.name || '游客').slice(0, 24);
        if (state.id) {
          const saved = upsertPlayer(state.id, state.name);
          state.coins = saved.coins;
          state.xp = saved.xp;
          state.completed = saved.completed;
          send(ws, { type: 'save', coins: state.coins, xp: state.xp, completed: state.completed });
        }
        broadcast({ type: 'playerJoin', player: publicState(state) }, ws);
        broadcast({ type: 'leaderboard', list: leaderboard(10) });
        break;
      }

      case 'move': {
        const now = Date.now();
        if (now - state.lastMove < 40) break; // 服务端限流 25Hz
        state.lastMove = now;
        if (Number.isFinite(msg.x)) state.x = msg.x;
        if (Number.isFinite(msg.y)) state.y = msg.y;
        if (Number.isFinite(msg.z)) state.z = msg.z;
        if (Number.isFinite(msg.rot)) state.rot = msg.rot;
        broadcast({
          type: 'playerMove', id: state.id,
          x: state.x, y: state.y, z: state.z, rot: state.rot,
        }, ws);
        break;
      }

      case 'chat': {
        const text = String(msg.message || '').trim().slice(0, 120);
        if (!text) break;
        // /name 昵称 改名指令
        if (text.startsWith('/name ')) {
          state.name = text.slice(6).trim().slice(0, 24) || state.name;
          if (state.id) upsertPlayer(state.id, state.name);
          send(ws, { type: 'system', message: `你的昵称已改为 ${state.name}` });
          broadcast({ type: 'playerJoin', player: publicState(state) });
          break;
        }
        addChat(state.name, text);
        broadcast({ type: 'chat', name: state.name, message: text, time: Date.now() });
        break;
      }

      case 'progress': {
        if (typeof msg.coins === 'number') state.coins = msg.coins;
        if (typeof msg.xp === 'number') state.xp = msg.xp;
        if (Array.isArray(msg.completed)) state.completed = msg.completed;
        if (state.id) saveProgress(state.id, {
          coins: state.coins, xp: state.xp, completed: state.completed,
        });
        broadcast({ type: 'leaderboard', list: leaderboard(10) });
        break;
      }

      case 'relayClaim': {
        if (!relay || relay.ended) break;
        if (Date.now() > relay.expiresAt) { endRelay(null); break; }
        if (msg.landmark !== relay.landmark) break;
        endRelay(state.name, state.id);
        break;
      }
    }
  });

  ws.on('close', () => {
    online.delete(ws);
    broadcast({ type: 'playerLeave', id: state.id });
    broadcast({ type: 'leaderboard', list: leaderboard(10) });
  });
});

function publicState(s) {
  return {
    id: s.id, name: s.name, x: s.x, y: s.y, z: s.z, rot: s.rot,
    coins: s.coins, xp: s.xp, completed: s.completed,
  };
}

/* ---------------- 竞速事件调度 ---------------- */

const LANDMARKS = [
  '拓扑塔', '命令市集', 'VLAN花园', 'IP街区',
  '路由车站', 'DHCP喷泉', 'DNS钟楼', 'ACL城门',
];

function startRelay() {
  const landmark = LANDMARKS[relaySeq++ % LANDMARKS.length];
  const reward = 50 + Math.floor(Math.random() * 51);
  relay = {
    landmark, reward,
    startedAt: Date.now(),
    expiresAt: Date.now() + 45000,
    ended: false,
  };
  broadcast({ type: 'relayStart', landmark, reward, expiresAt: relay.expiresAt });
  // 45 秒后无人认领则流局
  setTimeout(() => { if (relay && !relay.ended && Date.now() >= relay.expiresAt) endRelay(null); }, 46000);
}

function endRelay(winnerName, winnerId) {
  if (!relay || relay.ended) return;
  relay.ended = true;
  const { landmark, reward } = relay;
  if (winnerName) {
    addRelayWin(winnerName, landmark, reward);
    // 给在线获胜者加金币
    for (const [ws, s] of online) {
      if (s.name === winnerName) {
        s.coins += reward;
        if (s.id) saveProgress(s.id, { coins: s.coins, xp: s.xp, completed: s.completed });
        send(ws, { type: 'save', coins: s.coins, xp: s.xp, completed: s.completed });
      }
    }
  }
  broadcast({ type: 'relayEnd', winner: winnerName, landmark, reward });
  relay = null;
}

// 首场 30 秒后开始，之后每 2~3 分钟一场
setTimeout(startRelay, 30000);
setInterval(() => { if (!relay) startRelay(); }, 150000);

/* ================= 启动 ================= */

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🏙️  图形学小镇服务器已启动: http://localhost:${PORT}`);
  console.log(`📡  WebSocket 联机地址: ws://localhost:${PORT}/ws`);
});
