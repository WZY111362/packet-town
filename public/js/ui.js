/**
 * 界面系统：HUD、弹窗、聊天、排行榜、小地图、Toast
 */

/** 8 个小游戏的封面文案：实验编号 + 玩法要点 */
const MG_COVERS = {
  topology: { lab: '实验一 · 网络设备', points: ['看清右下角指定的设备', '敲中冒头的小地鼠', '限时 20 秒，敲错扣分'] },
  commands: { lab: '实验二 · 经典暗号', points: ['先点左边暗号上句', '再点右边接得上的下句', '6 组全部连起来'] },
  vlan:     { lab: '实验三 · VLAN', points: ['数据包会从天上掉下来', '接住并投进同色的桶', '别投错颜色哦'] },
  ip:       { lab: '实验四 · IP 子网', points: ['点顶层牌放进 7 格槽位', '凑齐 3 张相同网段消除', '槽位满了就失败'] },
  routing:  { lab: '实验五 · 路由', points: ['方向键 / WASD 控制', '带数据包走出迷宫', '找到绿色路由器出口'] },
  dhcp:     { lab: '实验六 · DHCP', points: ['移动水桶接住水滴', '按 DORA 四步顺序接', '躲开干扰包'] },
  dns:      { lab: '实验七 · DNS', points: ['翻开卡片记住花朵', '找出两朵相同的消除', '全部配对即通关'] },
  acl:      { lab: '实验八 · ACL', points: ['足球会自动射向球门', '移动小手挡住来球', '一个都别让它进门'] },
};

export class UI {
  constructor() {
    this.el = (id) => document.getElementById(id);
    this.chatOpen = false;
    this.modalOpen = false;
    this.onChatSend = null;
    this.minimapCtx = this.el('minimap').getContext('2d');

    this.el('chat-send').onclick = () => this.sendChat();
    this.el('chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.stopPropagation(); this.sendChat(); }
      if (e.key === 'Escape') this.toggleChat(false);
    });
    this.el('btn-leaderboard').onclick = () => this.onLeaderboard?.();
    this.el('btn-help').onclick = () => this.openHelp();
  }

  /* ---------- 画面切换 ---------- */
  showLoading(pct, text) {
    this.el('loading').classList.remove('hidden');
    this.el('loading-fill').style.width = `${pct}%`;
    if (text) this.el('loading-text').textContent = text;
  }
  hideLoading() { this.el('loading').classList.add('hidden'); }

  /** 主封面：点「进入小镇」进入登录 */
  showMainCover(onEnter) {
    this.el('main-cover').classList.remove('hidden');
    this.el('cover-enter-btn').onclick = () => {
      this.el('main-cover').classList.add('hidden');
      onEnter();
    };
  }

  showLogin(onLogin) {
    this.el('login').classList.remove('hidden');
    const input = this.el('name-input');
    const go = () => {
      const name = input.value.trim() || `快递员${Math.floor(Math.random() * 900 + 100)}`;
      this.el('login').classList.add('hidden');
      this.el('hud').classList.remove('hidden');
      onLogin(name);
    };
    this.el('login-btn').onclick = go;
    input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    input.focus();
  }

  /* ---------- HUD ---------- */
  setPlayerName(name) { this.el('hud-name').textContent = name; }

  updateStats(coins, xp, completed) {
    this.el('hud-coins').textContent = coins;
    this.el('hud-xp').textContent = xp;
    this.el('hud-badges').textContent = `${completed.length}/8`;
    const level = Math.floor(xp / 100) + 1;
    this.el('xp-fill').style.width = `${xp % 100}%`;
    this.el('hud-name').title = `等级 ${level}`;
  }

  setOnline(n) { this.el('hud-online').textContent = n; }

  showInteract(text) {
    this.el('interact-text').textContent = text;
    this.el('interact-prompt').classList.remove('hidden');
  }
  hideInteract() { this.el('interact-prompt').classList.add('hidden'); }

  /* ---------- Toast ---------- */
  toast(message) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = message;
    this.el('toast-container').appendChild(t);
    setTimeout(() => t.remove(), 3100);
  }

  /* ---------- 弹窗 ---------- */
  openModal(html) {
    this.el('modal-card').innerHTML = html;
    this.el('modal').classList.remove('hidden');
    this.modalOpen = true;
  }
  openChallenge(landmark, challenge, onAnswer) {
    const opts = challenge.options.map((o, i) =>
      `<button class="option" data-i="${i}">${String.fromCharCode(65 + i)}. ${o}</button>`
    ).join('');
    this.openModal(`
      <h2>${landmark.name} · 挑战</h2>
      <div class="modal-sub">答对即可获得「${landmark.name}」网络认证 + 🪙60 + ⭐30</div>
      <div class="modal-question">${challenge.q}</div>
      <div class="options">${opts}</div>
      <div class="modal-footer"><button class="btn btn-secondary" id="modal-cancel">离开</button></div>
    `);
    this.el('modal-cancel').onclick = () => this.closeModal();
    this.el('modal-card').querySelectorAll('.option').forEach(btn => {
      btn.onclick = () => {
        const i = Number(btn.dataset.i);
        const correct = i === challenge.answer;
        this.el('modal-card').querySelectorAll('.option').forEach((b, j) => {
          if (j === challenge.answer) b.classList.add('correct');
          else if (j === i) b.classList.add('wrong');
          b.disabled = true;
        });
        setTimeout(() => {
          this.openResult(correct, challenge.explain, () => this.closeModal());
          onAnswer(correct);
        }, 650);
      };
    });
  }

  /**
   * 打开小游戏：先展示封面卡，点「开始挑战」后再真正启动游戏。
   * start(container, done) 由 MINIGAMES 提供，返回 cleanup 用于关闭时清理定时器/监听。
   */
  openMinigame(landmark, meta, start, onComplete) {
    const info = MG_COVERS[landmark.id] || { lab: '挑战', points: [meta.desc] };
    const nameParts = meta.name.split(' ');
    const icon = nameParts.shift();
    const title = nameParts.join(' ');
    const points = info.points.map(p => `<div class="mg-cover-point"><span class="dot"></span>${p}</div>`).join('');
    this.openModal(`
      <div class="mg-cover" style="--cover:${landmark.color}">
        <div class="mg-cover-badge">${info.lab} · ${landmark.name}</div>
        <div class="mg-cover-stage">
          <div class="mg-cover-ring"></div>
          <div class="mg-cover-icon">${icon}</div>
        </div>
        <div class="mg-cover-title">${title}</div>
        <div class="mg-cover-sub">${meta.desc}</div>
        <div class="mg-cover-points">${points}</div>
        <div class="mg-cover-reward">🏆 通关奖励 <b>🪙 60</b> + <b>⭐ 30</b></div>
        <div class="mg-cover-btns">
          <button id="mg-cover-start" class="mg-cover-start">▶ 开始挑战</button>
          <button id="mg-cover-quit" class="mg-cover-quit">离开</button>
        </div>
      </div>
    `);
    const begin = () => {
      this.el('modal-card').innerHTML = '<div id="mg-root"></div>';
      const root = this.el('mg-root');
      this._mgCleanup = start(root, (success) => {
        this.closeModal();
        onComplete(success);
      }) || (() => {});
    };
    this.el('mg-cover-start').onclick = begin;
    this.el('mg-cover-quit').onclick = () => this.closeModal();
  }

  closeModal() {
    if (this._mgCleanup) { this._mgCleanup(); this._mgCleanup = null; }
    document.getElementById('modal').classList.add('hidden');
    this.modalOpen = false;
  }

  openResult(correct, explain, onClose) {
    this.openModal(`
      <div class="result-icon">${correct ? '🎉' : '💡'}</div>
      <div class="result-title" style="color:${correct ? '#48bb78' : '#f6ad55'}">${correct ? '挑战成功！' : '再接再厉'}</div>
      <div class="result-desc">${explain}</div>
      <div class="modal-footer"><button class="btn" id="result-ok">继续探索</button></div>
    `);
    this.el('result-ok').onclick = onClose;
  }

  /**
   * 全部挑战完成后的大型庆祝弹窗，带「重新挑战」按钮。
   */
  showGrandVictory(name, coins, xp, onRestart) {
    this.openModal(`
      <div class="gv-wrap">
        <div class="gv-rays"></div>
        <div class="gv-confetti">🎉 🎊 ✨ 🏆 🎈 🌟 🎉 🎊 ✨ 🏆 🎈 🌟</div>
        <div class="gv-icon">🏆</div>
        <div class="gv-title">挑战成功</div>
        <div class="gv-sub">恭喜 <b>${escapeHtml(name)}</b>，集齐 8 枚认证，成为 <b>网络大师</b>！</div>
        <div class="gv-stats">
          <div class="gv-stat"><span>🪙</span><b>${coins}</b><small>金币</small></div>
          <div class="gv-stat"><span>⭐</span><b>${xp}</b><small>经验</small></div>
          <div class="gv-stat"><span>🎓</span><b>8/8</b><small>认证</small></div>
        </div>
        <div class="modal-footer gv-footer">
          <button class="btn" id="gv-back">返回封面</button>
        </div>
      </div>
    `);
    this.el('gv-back').onclick = onRestart;
  }

  /** 中心数据核心的重置确认弹窗 */
  confirmReset(onConfirm) {
    this.openModal(`
      <div class="result-icon" style="font-size:52px">🔄</div>
      <div class="result-title">重置挑战进度？</div>
      <div class="result-desc">将清空全部金币、经验与 8 枚认证徽章，从零开始重新挑战小镇。此操作不可撤销哦。</div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="reset-cancel">再想想</button>
        <button class="btn" id="reset-ok" style="background:linear-gradient(90deg,#9b2c2c,#f56565)">确认重置</button>
      </div>
    `);
    this.el('reset-cancel').onclick = () => this.closeModal();
    this.el('reset-ok').onclick = onConfirm;
  }

  openLeaderboard(list) {
    const rows = list.length ? list.map((p, i) => `
      <div class="lb-row">
        <span class="lb-rank">${['🥇','🥈','🥉'][i] || (i + 1)}</span>
        <span class="lb-name">${p.name}</span>
        <span class="lb-score">⭐ ${p.xp} · 🪙 ${p.coins} · 🏅 ${p.challenges}/8</span>
      </div>`).join('') : '<p style="color:#9fb3c8;text-align:center">还没有玩家上榜，快去挑战吧！</p>';
    this.openModal(`
      <h2>🏆 网络大师排行榜</h2>
      <div class="modal-sub">按经验值排名 · 数据实时同步自服务器</div>
      ${rows}
      <div class="modal-footer"><button class="btn btn-secondary" id="lb-close">关闭</button></div>
    `);
    this.el('lb-close').onclick = () => this.closeModal();
  }

  openHelp() {
    this.openModal(`
      <h2>❓ 探索指南</h2>
      <div class="modal-sub">成为网络大师，集齐 8 枚认证徽章</div>
      <div class="help-section"><h3>🎮 操作</h3><p>W A S D 移动 · 鼠标右键拖拽旋转视角 · 滚轮缩放 · 靠近地标按 E 挑战 · 靠近中心数据小球按 R 重置进度 · Enter 聊天</p></div>
      <div class="help-section"><h3>🏅 玩法</h3><p>小镇中有 8 个地标，对应《计算机网络》实验一到实验八。每个地标都有一个好玩的小游戏（打地鼠、连连看、分拣、迷宫、花朵消除……），通关获得认证、金币与经验。集齐 8 个认证即可成为网络大师！</p></div>
      <div class="help-section"><h3>📦 紧急数据包</h3><p>全服会不定时发布竞速任务，第一个到达指定地标的玩家可获得大量金币奖励。留意屏幕顶部的横幅！</p></div>
      <div class="help-section"><h3>🌐 联机</h3><p>多开浏览器窗口即可看到其他玩家。聊天框输入 /name 昵称 可改名。</p></div>
      <div class="modal-footer"><button class="btn" id="help-close">明白了</button></div>
    `);
    this.el('help-close').onclick = () => this.closeModal();
  }

  /* ---------- 聊天 ---------- */
  toggleChat(force) {
    this.chatOpen = force === undefined ? !this.chatOpen : force;
    this.el('chat-panel').classList.toggle('hidden', !this.chatOpen);
    this.el('chat-hint').classList.toggle('hidden', this.chatOpen);
    if (this.chatOpen) this.el('chat-input').focus();
  }
  sendChat() {
    const inp = this.el('chat-input');
    const msg = inp.value.trim();
    if (msg) this.onChatSend?.(msg);
    inp.value = '';
  }
  addChat(msg) {
    const box = this.el('chat-messages');
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = `<span class="name">${escapeHtml(msg.name)}:</span> ${escapeHtml(msg.message)}`;
    box.appendChild(div);
    while (box.children.length > 30) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }
  addSystem(msg) {
    const box = this.el('chat-messages');
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = `<span class="sys">${escapeHtml(msg)}</span>`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  /* ---------- 竞速横幅 ---------- */
  showRelay(relay) {
    this.el('relay-target').textContent = relay.landmark;
    this.el('relay-reward').textContent = relay.reward;
    this.el('relay-banner').classList.remove('hidden');
    this._relayStart = Date.now();
    this._relayDuration = relay.expiresAt - Date.now();
  }
  updateRelayTimer() {
    if (!this._relayStart) return;
    const left = Math.max(0, 1 - (Date.now() - this._relayStart) / this._relayDuration);
    this.el('relay-timer-fill').style.width = `${left * 100}%`;
  }
  hideRelay() {
    this.el('relay-banner').classList.add('hidden');
    this._relayStart = null;
  }

  /* ---------- 小地图 ---------- */
  drawMinimap(playerPos, playerRot, landmarks, others) {
    const ctx = this.minimapCtx;
    const S = 180, R = 82, scale = R / 130;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(10,20,36,0.85)';
    ctx.beginPath(); ctx.arc(S/2, S/2, R, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(79,209,197,0.4)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(S/2, S/2, R, 0, Math.PI*2); ctx.stroke();

    const toMap = (x, z) => [S/2 + x * scale, S/2 + z * scale];

    // 地标
    for (const lm of landmarks) {
      const [x, y] = toMap(lm.position.x, lm.position.z);
      ctx.fillStyle = lm.completed ? lm.color : 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(x, y, lm.completed ? 5 : 3.5, 0, Math.PI*2); ctx.fill();
    }
    // 其他玩家
    for (const p of others) {
      const [x, y] = toMap(p.x, p.z);
      ctx.fillStyle = '#f6ad55';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI*2); ctx.fill();
    }
    // 自己（带朝向箭头）
    const [px, py] = toMap(playerPos.x, playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerRot);
    ctx.fillStyle = '#4fd1c5';
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
