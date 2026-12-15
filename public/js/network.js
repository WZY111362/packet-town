/**
 * WebSocket 联机客户端
 * 负责：玩家同步、聊天、进度同步、竞速事件
 */
export class NetworkClient {
  constructor() {
    this.ws = null;
    this.handlers = {};
    this.players = new Map();
    this.chat = [];
    this.relay = null;
    this.leaderboard = [];
    this.stats = {};
    this.connected = false;
    this.everConnected = false;   // 静态托管下无后端 /ws，从未连上时保持静默（单机模式）
    this.myId = null;
    this._reconnectTimer = null;
  }

  on(type, fn) {
    (this.handlers[type] ||= []).push(fn);
    return this;
  }

  emit(type, data) {
    for (const fn of this.handlers[type] || []) fn(data);
  }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.ws = new WebSocket(`${proto}//${location.host}/ws`);

    this.ws.onopen = () => {
      this.connected = true;
      this.everConnected = true;
      this.emit('connected');
    };

    this.ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      this.handle(msg);
      this.emit('message', msg);
    };

    this.ws.onclose = () => {
      const wasConnected = this.everConnected;
      this.connected = false;
      if (wasConnected) this.emit('disconnected');
      // 静态托管无后端时只重试一次即停止，避免无限重连；真实联机正常重连
      if (wasConnected || !this._staticRetried) {
        if (!wasConnected) this._staticRetried = true;
        this._reconnectTimer = setTimeout(() => this.connect(), wasConnected ? 2000 : 1200);
      }
    };

    this.ws.onerror = () => this.emit('error');
  }

  send(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  handle(msg) {
    switch (msg.type) {
      case 'welcome':
        this.players.clear();
        for (const p of msg.players) this.players.set(p.id, p);
        this.chat = msg.chat || [];
        this.leaderboard = msg.leaderboard || [];
        this.stats = msg.stats || {};
        if (msg.relay && !msg.relay.ended) this.relay = msg.relay;
        this.emit('welcome', msg);
        break;

      case 'playerJoin':
        this.players.set(msg.player.id, msg.player);
        this.emit('playerJoin', msg.player);
        break;

      case 'playerMove': {
        const p = this.players.get(msg.id);
        if (p) { p.x = msg.x; p.y = msg.y; p.z = msg.z; p.rot = msg.rot; }
        this.emit('playerMove', msg);
        break;
      }

      case 'playerLeave':
        this.players.delete(msg.id);
        this.emit('playerLeave', msg.id);
        break;

      case 'chat':
        this.chat.push(msg);
        if (this.chat.length > 50) this.chat.shift();
        this.emit('chat', msg);
        break;

      case 'system':
        this.emit('system', msg.message);
        break;

      case 'save':
        this.emit('save', msg);
        break;

      case 'leaderboard':
        this.leaderboard = msg.list || [];
        this.emit('leaderboard', msg.list);
        break;

      case 'relayStart':
        this.relay = { ...msg, ended: false };
        this.emit('relayStart', msg);
        break;

      case 'relayEnd':
        this.relay = null;
        this.emit('relayEnd', msg);
        break;
    }
  }

  /* ---------- 发送接口 ---------- */
  join(id, name) { this.myId = id; this.send({ type: 'join', id, name }); }
  move(x, y, z, rot) { this.send({ type: 'move', x, y, z, rot }); }
  chat(message) { this.send({ type: 'chat', message }); }
  progress(coins, xp, completed) { this.send({ type: 'progress', coins, xp, completed }); }
  claimRelay(landmark) { this.send({ type: 'relayClaim', landmark }); }
}
