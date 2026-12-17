/**
 * 图形学小镇 · 主程序
 * 串联场景、着色器、玩家、交互、联机与数据持久化
 */
import * as THREE from 'three';
import { createScene } from './scene.js';
import { buildTown } from './town.js';
import { updateShaders } from './shaders.js';
import { createAvatar, colorForId, updateLocalAvatar, updateRemoteAvatar } from './player.js';
import { NetworkClient } from './network.js';
import { UI } from './ui.js';
import { MINIGAMES, GAME_META } from './minigames.js';

/* ==================== 初始化 ==================== */
const canvas = document.getElementById('scene');
const ui = new UI();
let sceneCtx, town, localAvatar, net;
let started = false;

const keys = new Set();
const remoteAvatars = new Map(); // id -> { avatar, target }
let nearby = null;
let lastMoveSend = 0;
let relayTargetId = null;
let grandVictoryShown = false; // 避免庆祝弹窗重复弹出
const clock = new THREE.Clock();

const player = {
  id: localStorage.getItem('pt_id') || crypto.randomUUID(),
  name: '',
  coins: 0, xp: 0, completed: [],
};
localStorage.setItem('pt_id', player.id);

ui.showLoading(10, '正在初始化渲染器…');

async function boot() {
  sceneCtx = createScene(canvas);
  ui.showLoading(45, '正在生成小镇建筑…');
  await frame();
  town = buildTown(sceneCtx.scene);
  ui.showLoading(85, '正在连接图形小镇…');
  await frame();

  net = new NetworkClient();
  bindNetwork();
  ui.showLoading(100, '准备就绪');
  await sleep(300);
  ui.hideLoading();
  ui.showMainCover(() => ui.showLogin(onLogin));
  requestAnimationFrame(loop);
}

function frame() { return new Promise(r => requestAnimationFrame(r)); }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* ==================== 登录 ==================== */
function onLogin(name) {
  player.name = name;
  localStorage.setItem('pt_name', name);
  ui.setPlayerName(name);

  // 本地存档
  try {
    const save = JSON.parse(localStorage.getItem('pt_save') || 'null');
    if (save) {
      player.coins = save.coins || 0;
      player.xp = save.xp || 0;
      player.completed = Array.isArray(save.completed) ? save.completed : [];
    }
  } catch { /* ignore */ }
  applyProgress();
  markCompletedLandmarks();

  localAvatar = createAvatar(colorForId(player.id), name, true);
  // 初始位置在中心南侧
  localAvatar.position.set(0, 0, 16);
  sceneCtx.scene.add(localAvatar);

  net.connect();
  net.on('connected', () => net.join(player.id, player.name));

  // 预填上次昵称
  document.getElementById('name-input').value = localStorage.getItem('pt_name') || '';
  started = true;
  ui.toast(`欢迎来到图形学小镇，${name}！`);
}

function applyProgress() {
  ui.updateStats(player.coins, player.xp, player.completed);
}
function saveLocal() {
  localStorage.setItem('pt_save', JSON.stringify({
    coins: player.coins, xp: player.xp, completed: player.completed,
  }));
}
function syncProgress() {
  applyProgress();
  saveLocal();
  net.progress(player.coins, player.xp, player.completed);
}
function markCompletedLandmarks() {
  for (const lm of town.landmarks) {
    lm.completed = player.completed.includes(lm.id);
    lm.ring.material.opacity = lm.completed ? 0.9 : 0.35;
    lm.ring.material.color.set(lm.completed ? '#48bb78' : lm.color);
  }
}

/** 全部通关后点击「重新挑战」：清空进度，从头再来 */
function restartChallenge() {
  player.coins = 0;
  player.xp = 0;
  player.completed = [];
  grandVictoryShown = false;
  ui.closeModal();
  syncProgress();
  markCompletedLandmarks();
  ui.toast('🔄 进度已重置，重新出发吧！');
}

/** 通关庆祝弹窗「返回封面」：回到主封面 */
function backToCover() {
  ui.closeModal();
  started = false;
  if (localAvatar) { sceneCtx.scene.remove(localAvatar); localAvatar = null; }
  document.getElementById('hud').classList.add('hidden');
  ui.showMainCover(() => ui.showLogin(onLogin));
}

/* ==================== 联机事件 ==================== */
function bindNetwork() {
  net.on('welcome', () => {
    // 过滤掉尚未报名的空 id 玩家与自己，避免重复计数
    for (const [id, p] of net.players) {
      if (!id || id === player.id) net.players.delete(id);
    }
    ui.setOnline(net.players.size + 1);
    for (const p of net.players.values()) addRemote(p);
    for (const msg of net.chat) ui.addChat(msg);
    if (net.relay) onRelayStart(net.relay);
  });

  net.on('playerJoin', (p) => {
    if (p.id === player.id) return;
    addRemote(p);
    ui.setOnline(net.players.size + 1);
    ui.toast(`${p.name} 加入了小镇`);
  });

  net.on('playerMove', (msg) => {
    const r = remoteAvatars.get(msg.id);
    if (r) r.target = msg;
  });

  net.on('playerLeave', (id) => {
    const r = remoteAvatars.get(id);
    if (r) sceneCtx.scene.remove(r.avatar);
    remoteAvatars.delete(id);
    ui.setOnline(net.players.size + 1);
  });

  net.on('chat', (msg) => ui.addChat(msg));
  net.on('system', (msg) => ui.addSystem(msg));

  net.on('save', (msg) => {
    player.coins = msg.coins;
    player.xp = msg.xp;
    applyProgress();
    saveLocal();
  });

  net.on('leaderboard', () => { /* 打开时实时读取 net.leaderboard */ });

  net.on('relayStart', (msg) => onRelayStart(msg));
  net.on('relayEnd', (msg) => {
    ui.hideRelay();
    relayTargetId = null;
    if (msg.winner) ui.toast(`🏁 ${msg.winner} 抢送成功，获得 ${msg.reward} 金币！`);
    else ui.toast('⏰ 紧急渲染任务超时，本次流局');
  });

  net.on('disconnected', () => ui.toast('⚠️ 连接断开，正在重连…'));
  net.on('connected', () => { if (started) ui.toast('✅ 已重新连接'); });

  ui.onChatSend = (msg) => net.chat(msg);
  ui.onLeaderboard = () => ui.openLeaderboard(net.leaderboard);
}

function addRemote(p) {
  if (remoteAvatars.has(p.id)) return;
  const avatar = createAvatar(colorForId(p.id), p.name, false);
  avatar.position.set(p.x, 0, p.z);
  sceneCtx.scene.add(avatar);
  remoteAvatars.set(p.id, { avatar, target: p });
}

function onRelayStart(msg) {
  ui.showRelay(msg);
  relayTargetId = msg.landmark;
  ui.toast(`📦 紧急渲染任务！目标：${msg.landmark}`);
}

/* ==================== 交互 ==================== */
function tryInteract() {
  if (!nearby || ui.modalOpen) return;
  // 中心数据核心：重置挑战进度
  if (nearby.isCore) {
    ui.confirmReset(restartChallenge);
    return;
  }
  // 竞速优先：若当前地标是竞速目标，直接抢送
  if (relayTargetId === nearby.name) {
    net.claimRelay(nearby.name);
    ui.toast(`📦 已送达渲染样本至 ${nearby.name}！`);
    return;
  }
  if (player.completed.includes(nearby.id)) {
    ui.toast(`✅ 你已获得「${nearby.name}」认证`);
    return;
  }
  const start = MINIGAMES[nearby.id];
  const meta = GAME_META[nearby.id];
  if (!start || !meta) return;
  ui.openMinigame(nearby, meta, start, (success) => {
    if (success) {
      player.coins += 60;
      player.xp += 30;
      if (!player.completed.includes(nearby.id)) player.completed.push(nearby.id);
      syncProgress();
      markCompletedLandmarks();
      ui.toast(`🎉 通过「${meta.name}」挑战！+60 🪙 +30 ⭐`);
      if (player.completed.length === 8 && !grandVictoryShown) {
        grandVictoryShown = true;
        setTimeout(() => ui.showGrandVictory(
          player.name, player.coins, player.xp, backToCover,
        ), 600);
      }
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (!started) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys.add(k);

  if (k === 'e') tryInteract();
  // 中心数据核心：R 快捷键重置挑战进度（需在核心附近）
  if (k === 'r' && !ui.modalOpen && nearby?.isCore) ui.confirmReset(restartChallenge);
  if (e.key === 'Enter' && !ui.modalOpen) {
    e.preventDefault();
    ui.toggleChat();
  }
  if (e.key === 'Escape') {
    if (ui.modalOpen) ui.closeModal();
    if (ui.chatOpen) ui.toggleChat(false);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

/* ==================== 主循环 ==================== */
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (started) {
    const canMove = !ui.modalOpen && !ui.chatOpen;
    const mv = canMove
      ? updateLocalAvatar(localAvatar, dt, keys, sceneCtx.cam.yaw)
      : { moving: false, rot: localAvatar.rotation.y };

    sceneCtx.updateCamera(dt, localAvatar.position);

    // 位置同步 20Hz
    if (performance.now() - lastMoveSend > 50) {
      lastMoveSend = performance.now();
      net.move(
        +localAvatar.position.x.toFixed(2), 0,
        +localAvatar.position.z.toFixed(2),
        +localAvatar.rotation.y.toFixed(3)
      );
    }

    // 远程玩家
    for (const r of remoteAvatars.values()) updateRemoteAvatar(r.avatar, r.target, dt);

    // 最近地标检测
    let best = null, bestD = Infinity;
    for (const lm of town.interactables) {
      const d = Math.hypot(lm.position.x - localAvatar.position.x, lm.position.z - localAvatar.position.z);
      if (d < lm.radius && d < bestD) { best = lm; bestD = d; }
    }
    if (best !== nearby) {
      nearby = best;
      if (best) {
        const isRelay = relayTargetId === best.name;
        const hint = best.isCore ? `重置挑战进度（按 R 或 E） · ${best.name}`
          : isRelay ? `送达渲染样本 → ${best.name}` : `玩小游戏 · ${best.name}`;
        ui.showInteract(hint);
      } else ui.hideInteract();
    }

    // 小地图
    ui.drawMinimap(localAvatar.position, localAvatar.rotation.y, town.landmarks,
      [...remoteAvatars.values()].map(r => r.target));
    ui.updateRelayTimer();
  } else {
    sceneCtx.updateCamera(dt, null);
  }

  updateShaders(t);
  for (const fn of town.animated) fn(t);
  sceneCtx.renderer.render(sceneCtx.scene, sceneCtx.camera);
}

boot().catch((err) => {
  console.error(err);
  ui.showLoading(100, '加载失败，请刷新页面重试：' + err.message);
});
