/**
 * 八大实验地标小游戏（小学生友好版）
 * 每个游戏玩法各不相同，但都围绕对应实验的网络知识点：
 *  1 拓扑塔   → 🌐 网络打地鼠（经典冒头玩法，敲中指定网络设备）
 *  2 命令市集 → 🔗 暗号连连看（中国经典暗号/名句上下句配对消除）
 *  3 VLAN花园 → 🧺 VLAN 分拣员（接住掉落的数据包到正确的桶）
 *  4 IP街区   → 🐑 IP 羊了个羊（三层叠牌三消，凑 3 张相同网段消除）
 *  5 路由车站 → 🧭 路由迷宫（方向键控制数据包走出迷宫）
 *  6 DHCP喷泉 → 💧 DHCP 接水大作战（移动水桶按 DORA 顺序接水滴，躲干扰包）
 *  7 DNS钟楼  → 🌸 花朵消消乐（相同花朵翻牌配对）
 *  8 ACL城门  → 🧤 ACL 守门员（自动射门，移动小手挡住每个足球不让进门）
 *
 * 每个 start(container, done) 返回 cleanup 函数，done(success) 表示通关与否。
 */

const EM = {
  router: '🌐', switch: '🔀', server: '🖥️', pc: '💻',
  phone: '📱', wifi: '📶', firewall: '🧱', packet: '📦',
};

/* ---------- 通用工具 ---------- */
function h(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function beep(ok = true) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.type = 'sine';
    o.frequency.setValueAtTime(ok ? 660 : 200, ctx.currentTime);
    if (ok) o.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    o.start(); o.stop(ctx.currentTime + 0.2);
    o.onended = () => ctx.close();
  } catch { /* 无音频环境忽略 */ }
}

/** 渲染通用计分头 */
function header(root, title, tip) {
  root.innerHTML = '';
  const bar = h('div', 'mg-bar');
  bar.appendChild(h('span', 'mg-title', title));
  const score = h('span', 'mg-score', '⭐ 0');
  bar.appendChild(score);
  root.appendChild(bar);
  root.appendChild(h('p', 'mg-tip', tip));
  return score;
}
function setScore(el, n) { el.textContent = `⭐ ${n}`; }

/** 结束面板 */
function showEnd(root, win, title, msg, retry, quit) {
  root.innerHTML = `
    <div class="mg-end">
      <div class="mg-end-icon">${win ? '🏆' : '💪'}</div>
      <div class="mg-end-title" style="color:${win ? '#48bb78' : '#f6ad55'}">${title}</div>
      <div class="mg-end-msg">${msg}</div>
      <div class="mg-end-btns">
        <button class="mg-btn mg-btn-2" id="mg-quit">离开</button>
        <button class="mg-btn" id="mg-retry">${win ? '再玩一次' : '再试一次'}</button>
      </div>
    </div>`;
  root.querySelector('#mg-retry').onclick = retry;
  root.querySelector('#mg-quit').onclick = quit;
}

/* ==================== 1. 拓扑塔：网络打地鼠 ==================== */
function topology(root, done) {
  // 每只小地鼠代表一种网络设备：地鼠图案 + 设备角标 + 名称
  const devices = {
    router: { icon: '🌐', mole: '🐹', name: '路由器' },
    switch: { icon: '🔀', mole: '🐭', name: '交换机' },
    server: { icon: '🖥️', mole: '🐁', name: '服务器' },
    pc:     { icon: '💻', mole: '🐀', name: '电脑' },
    phone:  { icon: '📱', mole: '🦔', name: '手机' },
    wifi:   { icon: '📶', mole: '🐿️', name: '无线AP' },
  };
  const keys = Object.keys(devices);
  const targets = [
    { key: 'router', tip: '连接不同网络、做路径选择' },
    { key: 'switch', tip: '局域网内转发数据' },
    { key: 'server', tip: '为网络提供服务' },
  ];
  const GOAL = 3, TOTAL = targets.length * GOAL;
  let ti = 0, hitCur = 0, hits = 0, score = 0, left = 100;
  let popTimer = null, clockTimer = null, hideTimers = [];
  const sc = header(root, '实验一 · 🐹 网络打地鼠', '小地鼠冒出来时快速敲打，只敲本轮指定的那只（看角标认设备）！');

  const moles = () => [...root.querySelectorAll('.mg-mole')];
  function clearAll() {
    if (popTimer) clearInterval(popTimer);
    if (clockTimer) clearInterval(clockTimer);
    hideTimers.forEach(clearTimeout);
    hideTimers = []; popTimer = clockTimer = null;
  }

  function showTarget() {
    const t = targets[ti];
    if (!t) return;
    root.querySelector('.mg-tip').innerHTML =
      `🎯 本轮目标：敲 <b style="color:#4fd1c5">${devices[t.key].mole} ${devices[t.key].name} ${devices[t.key].icon}</b>（${t.tip}）<br>看地鼠角标认设备 · 敲中 ${GOAL} 次切换 · 已打中 ${hits}/${TOTAL}`;
    moles().forEach(m => { m.classList.remove('up'); m.dataset.key = ''; });
  }

  function pop() {
    if (ti >= targets.length) return;
    const free = moles().filter(m => !m.classList.contains('up'));
    if (!free.length) return;
    const mole = free[Math.floor(Math.random() * free.length)];
    // 约一半概率出当前目标，保证可玩且有干扰项
    const key = Math.random() < 0.5 ? targets[ti].key : keys[Math.floor(Math.random() * keys.length)];
    mole.dataset.key = key;
    mole.innerHTML = `<span class="mg-mole-face">${devices[key].mole}</span><span class="mg-mole-tag">${devices[key].icon}</span>`;
    mole.title = devices[key].name;
    mole.classList.add('up');
    hideTimers.push(setTimeout(() => {
      if (mole.dataset.key === key) { mole.classList.remove('up'); mole.dataset.key = ''; }
    }, 1050));
  }

  function hit(mole) {
    if (!mole.classList.contains('up')) return;
    const key = mole.dataset.key, t = targets[ti];
    if (!t) return;
    mole.classList.remove('up'); mole.dataset.key = '';
    if (key === t.key) {
      beep(true); score += 10; hits++; hitCur++; setScore(sc, score);
      mole.classList.add('mg-correct');
      setTimeout(() => mole.classList.remove('mg-correct'), 260);
      if (hitCur >= GOAL) {
        hitCur = 0; ti++;
        if (ti >= targets.length) { finish(); return; }
      }
      showTarget();
    } else {
      beep(false); score = Math.max(0, score - 5); setScore(sc, score);
      mole.classList.add('mg-wrong');
      setTimeout(() => mole.classList.remove('mg-wrong'), 260);
    }
  }

  function finish() {
    clearAll();
    const win = hits >= TOTAL;
    showEnd(root, win, win ? '拓扑小能手！' : '再练练吧',
      `共打中 ${hits}/${TOTAL} 次目标设备。${win ? '路由器连网络、交换机连电脑、服务器提供服务，你都记住啦！' : '再试一次，认清三种网络设备吧！'}`,
      () => topology(root, done), () => done(win));
  }

  // 构建 3×3 洞 + 进度条
  const clock = h('div', 'mg-clock');
  const fill = h('div', 'mg-clock-bar');
  clock.appendChild(fill);
  root.appendChild(clock);
  const grid = h('div', 'mg-grid mg-mole-grid');
  for (let i = 0; i < 9; i++) {
    const hole = h('div', 'mg-hole');
    const mole = h('button', 'mg-mole');
    mole.onclick = () => hit(mole);
    hole.appendChild(mole);
    grid.appendChild(hole);
  }
  root.appendChild(grid);
  const quit = h('button', 'mg-btn mg-btn-2 mg-quit-float', '离开');
  quit.onclick = () => { clearAll(); done(false); };
  root.appendChild(quit);

  showTarget();
  popTimer = setInterval(pop, 620);
  clockTimer = setInterval(() => {
    left -= 1;
    fill.style.width = `${left}%`;
    fill.style.background = left < 30 ? '#f56565' : '#4fd1c5';
    if (left <= 0) finish();
  }, 200); // 20 秒
  return clearAll;
}

/* ==================== 2. 命令市集：命令连连看 ==================== */
function commands(root, done) {
  const pairs = [
    ['宫廷玉液酒', '一百八一杯 🍶'],
    ['天王盖地虎', '宝塔镇河妖 🐯'],
    ['路遥知马力', '日久见人心 🐎'],
    ['海内存知己', '天涯若比邻 🌏'],
    ['春眠不觉晓', '处处闻啼鸟 🌸'],
    ['世上无难事', '只怕有心人 💪'],
  ];
  const lefts = shuffle(pairs.map(p => p[0]));
  const rights = shuffle(pairs.map(p => p[1]));
  let selL = null, matched = 0, score = 0;
  const sc = header(root, '实验二 · 🔗 暗号连连看', '先点左边的上句，再点右边接得上的下句，把 6 组经典暗号全部连起来！');
  const board = h('div', 'mg-match');
  const colL = h('div', 'mg-match-col');
  const colR = h('div', 'mg-match-col');
  board.appendChild(colL); board.appendChild(h('div', 'mg-match-mid', '⇄')); board.appendChild(colR);
  root.appendChild(board);

  const leftBtns = {}, rightBtns = {};
  lefts.forEach(cmd => {
    const b = h('button', 'mg-card mg-card-l', cmd);
    leftBtns[cmd] = b;
    b.onclick = () => {
      if (b.classList.contains('mg-done')) return;
      colL.querySelectorAll('.mg-card').forEach(x => x.classList.remove('mg-sel'));
      b.classList.add('mg-sel'); selL = cmd;
    };
    colL.appendChild(b);
  });
  rights.forEach(desc => {
    const b = h('button', 'mg-card mg-card-r', desc);
    rightBtns[desc] = b;
    b.onclick = () => {
      if (b.classList.contains('mg-done')) return;
      if (!selL) { b.classList.add('mg-shake'); setTimeout(() => b.classList.remove('mg-shake'), 400); return; }
      const correctDesc = pairs.find(p => p[0] === selL)[1];
      if (desc === correctDesc) {
        beep(true); score += 2; setScore(sc, score); matched++;
        leftBtns[selL].classList.add('mg-done');
        b.classList.add('mg-done');
        leftBtns[selL].classList.remove('mg-sel');
        selL = null;
        if (matched === pairs.length) {
          setTimeout(() => showEnd(root, true, '暗号达人！', '6 组经典暗号全部配对成功，你接梗真快！',
            () => commands(root, done), () => done(true)), 500);
        }
      } else {
        beep(false); b.classList.add('mg-wrong');
        setTimeout(() => b.classList.remove('mg-wrong'), 400);
      }
    };
    colR.appendChild(b);
  });
  const quit = h('button', 'mg-btn mg-btn-2 mg-quit-float', '离开');
  quit.onclick = () => done(false);
  root.appendChild(quit);
  return () => {};
}

/* ==================== 3. VLAN花园：VLAN 分拣员 ==================== */
function vlan(root, done) {
  const vlans = [
    { color: '#fc8181', name: 'VLAN 10 · 红色', key: 'r' },
    { color: '#63b3ed', name: 'VLAN 20 · 蓝色', key: 'b' },
    { color: '#68d391', name: 'VLAN 30 · 绿色', key: 'g' },
  ];
  const pk = { r: '🔴', b: '🔵', g: '🟢' };
  const total = 6;
  let idx = 0, score = 0, raf = null, spawnTimer = null, active = null, startTime = 0;
  const sc = header(root, '实验三 · 🧺 VLAN 分拣员', '数据包从上面掉下来啦！快点击下方对应颜色的 VLAN 桶接住它～');

  const field = h('div', 'mg-field');
  const bins = h('div', 'mg-bins');
  root.appendChild(field); root.appendChild(bins);
  vlans.forEach(v => {
    const bin = h('button', 'mg-bin');
    bin.style.borderColor = v.color;
    bin.innerHTML = `<div class="mg-bin-lid" style="background:${v.color}"></div><div class="mg-bin-label">${v.name}</div>`;
    bin.onclick = () => {
      if (!active) return;
      if (active.key === v.key) {
        beep(true); score++; setScore(sc, score);
        active.el.classList.add('mg-caught');
        const got = active.el;
        setTimeout(() => got.remove(), 250);
        active = null; idx++; next();
      } else {
        beep(false); bins.classList.add('mg-shake');
        setTimeout(() => bins.classList.remove('mg-shake'), 350);
      }
    };
    bins.appendChild(bin);
  });

  function next() {
    if (idx >= total) {
      cancelAnimationFrame(raf); clearTimeout(spawnTimer);
      const win = score >= 4;
      showEnd(root, win, win ? '分拣小能手！' : '再来一次吧',
        `接对了 ${score}/${total} 个。${win ? 'VLAN 隔离广播域，你分得清清楚楚！' : '提示：不同颜色的数据包要送进相同颜色的 VLAN！'}`,
        () => vlan(root, done), () => done(win));
      return;
    }
    const key = vlans[Math.floor(Math.random() * 3)].key;
    const el = h('div', 'mg-drop', pk[key]);
    field.appendChild(el);
    active = { key, el };
    startTime = performance.now();
    const dur = 2600;
    function step(now) {
      if (!active || active.el !== el) return;
      const p = Math.min(1, (now - startTime) / dur);
      el.style.top = `${p * 100}%`;
      if (p >= 1) {
        beep(false); el.remove(); active = null; idx++; next();
        return;
      }
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
  }
  next();
  return () => { cancelAnimationFrame(raf); clearTimeout(spawnTimer); };
}

/* ==================== 4. IP街区：IP 羊了个羊 ==================== */
function ip(root, done) {
  // 每种小动物代表一个 IP 网段，凑齐 3 张相同消除
  const suits = [
    { icon: '🐑', label: '192.168', name: 'C类私有' },
    { icon: '🐭', label: '10.0',    name: 'A类私有' },
    { icon: '🐮', label: '172.16',  name: 'B类私有' },
    { icon: '🐰', label: '127.0',   name: '回环地址' },
    { icon: '🐻', label: '169.254', name: '链路本地' },
    { icon: '🐼', label: '224.0',   name: '组播地址' },
  ];
  const sc = header(root, '实验四 · 🐑 IP 羊了个羊', '点最上层卡牌收进下方 7 格槽位，凑齐 3 张相同网段就消除！');
  root.querySelector('.mg-tip').innerHTML += ' <span style="color:#f6ad55">💡 记住这些常见 IP 网段哦～</span>';

  // 6 种 × 3 张 = 18 张卡牌，打乱分配到三层
  const deck = [];
  suits.forEach((s, si) => { for (let i = 0; i < 3; i++) deck.push({ si }); });
  shuffle(deck);

  // 三层布局：底层 3×3、中层 2×3、顶层 1×3（上层偏移叠在下层之上）
  const layout = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) layout.push({ x: 30 + c * 66, y: 6 + r * 62, layer: 0 });
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) layout.push({ x: 60 + c * 66, y: 36 + r * 62, layer: 1 });
  for (let c = 0; c < 3; c++) layout.push({ x: 90 + c * 66, y: 66, layer: 2 });

  const board = h('div', 'mg-sheep-board');
  const cards = deck.map((d, i) => {
    const pos = layout[i];
    const s = suits[d.si];
    const el = h('button', 'mg-sheep-card', `<span class="mg-sheep-ic">${s.icon}</span><span class="mg-sheep-lb">${s.label}</span>`);
    el.style.left = `${pos.x}px`; el.style.top = `${pos.y}px`; el.style.zIndex = pos.layer + 1;
    board.appendChild(el);
    return { ...d, el, x: pos.x, y: pos.y, layer: pos.layer, taken: false };
  });
  root.appendChild(board);

  const slotsWrap = h('div', 'mg-sheep-slots');
  const slotEls = [];
  for (let i = 0; i < 7; i++) { const s = h('div', 'mg-sheep-slot'); slotsWrap.appendChild(s); slotEls.push(s); }
  root.appendChild(slotsWrap);
  const quit = h('button', 'mg-btn mg-btn-2 mg-quit-float', '离开');
  quit.onclick = () => done(false);
  root.appendChild(quit);

  let slots = [], score = 0;
  function renderSlots() {
    slotEls.forEach((s, i) => {
      if (i < slots.length) {
        const su = suits[slots[i]];
        s.className = 'mg-sheep-slot filled';
        s.innerHTML = `<span>${su.icon}</span><span class="mg-sheep-slot-lb">${su.label}</span>`;
      } else { s.className = 'mg-sheep-slot'; s.innerHTML = ''; }
    });
  }
  function blocked(card) {
    // 有更高层的牌与其_rect 相交则不可拿
    return cards.some(o => !o.taken && o !== card && o.layer > card.layer
      && Math.abs(o.x - card.x) < 52 && Math.abs(o.y - card.y) < 56);
  }
  function refreshBlocked() {
    cards.forEach(c => { if (!c.taken) c.el.classList.toggle('mg-blocked', blocked(c)); });
  }
  function finish(win) {
    showEnd(root, win, win ? '寻址小羊倌！' : '槽位满啦～',
      win ? '所有网段都配对成功！192.168/10/172.16 是三大私有网段，127 是本地回环。'
          : '再试一次～ 先想好顺序，别让 7 格槽位被不同的网段占满。',
      () => ip(root, done), () => done(win));
  }
  function pick(card) {
    if (card.taken || card.el.classList.contains('mg-blocked')) { beep(false); return; }
    card.taken = true;
    card.el.classList.add('mg-taken');
    slots.push(card.si);
    // 凑齐 3 张相同 → 消除
    const count = {};
    slots.forEach(si => { count[si] = (count[si] || 0) + 1; });
    const triple = Object.keys(count).find(si => count[si] >= 3);
    if (triple !== undefined) {
      let removed = 0;
      slots = slots.filter(si => { if (si === Number(triple) && removed < 3) { removed++; return false; } return true; });
      beep(true); score++; setScore(sc, score);
    } else { beep(true); }
    renderSlots(); refreshBlocked();
    if (cards.every(c => c.taken) && slots.length === 0) { finish(true); return; }
    if (slots.length >= 7) { finish(false); }
  }
  cards.forEach(c => { c.el.onclick = () => pick(c); });
  renderSlots(); refreshBlocked();
  return () => {};
}

/* ==================== 5. 路由车站：路由迷宫 ==================== */
function routing(root, done) {
  // 1=通路, 0=墙, S=起点, E=终点
  const maze = [
    'S1100',
    '00110',
    '11110',
    '10010',
    '1111E',
  ].map(r => r.split(''));
  const R = maze.length, C = maze[0].length;
  let pr = 0, pc = 0, steps = 0, won = false;
  const sc = header(root, '实验五 · 🧭 路由迷宫', '用方向键（或 WASD）控制 📦 数据包，找到通往目标 Router 的路！');
  const grid = h('div', 'mg-maze');
  root.appendChild(grid);
  const hint = h('p', 'mg-maze-hint', '↑ ↓ ← → 移动 · 别撞墙哦');
  root.appendChild(hint);
  const keyHandler = (e) => {
    if (won) return;
    let nr = pr, nc = pc;
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') nr--;
    else if (k === 'arrowdown' || k === 's') nr++;
    else if (k === 'arrowleft' || k === 'a') nc--;
    else if (k === 'arrowright' || k === 'd') nc++;
    else return;
    e.preventDefault();
    if (nr < 0 || nr >= R || nc < 0 || nc >= C || maze[nr][nc] === '0') {
      beep(false); grid.classList.add('mg-shake');
      setTimeout(() => grid.classList.remove('mg-shake'), 250);
      return;
    }
    pr = nr; pc = nc; steps++; draw();
    if (maze[pr][pc] === 'E') {
      won = true; beep(true);
      setTimeout(() => showEnd(root, true, '寻路成功！',
        `用了 ${steps} 步到达目标路由器。静态路由要手工指定路径，动态路由（RIP）会自动找路！`,
        () => routing(root, done), () => done(true)), 350);
    }
  };
  window.addEventListener('keydown', keyHandler);
  function draw() {
    grid.innerHTML = '';
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        const cell = h('div', `mg-cell ${maze[r][c] === '0' ? 'mg-wall' : 'mg-path'}`);
        if (r === pr && c === pc) { cell.classList.add('mg-player'); cell.textContent = '📦'; }
        else if (maze[r][c] === 'S') cell.textContent = '🚏';
        else if (maze[r][c] === 'E') cell.textContent = '🌐';
        grid.appendChild(cell);
      }
    }
    grid.style.gridTemplateColumns = `repeat(${C}, 1fr)`;
    sc.textContent = `⭐ ${Math.max(0, 30 - steps)}`;
  }
  draw();
  const quit = h('button', 'mg-btn mg-btn-2 mg-quit-float', '离开');
  quit.onclick = () => done(won);
  root.appendChild(quit);
  return () => window.removeEventListener('keydown', keyHandler);
}

/* ==================== 6. DHCP喷泉：DHCP 接水大作战 ==================== */
function dhcp(root, done) {
  const STEPS = [
    { k: 'discover', label: 'Discover', icon: '📢', desc: '客户端大喊：谁给我地址？' },
    { k: 'offer',    label: 'Offer',    icon: '💧', desc: '服务器回应：给你这个地址～' },
    { k: 'request',  label: 'Request',  icon: '🙋', desc: '客户端：我就要它了！' },
    { k: 'ack',      label: 'ACK',      icon: '✅', desc: '服务器：确认，拿去用吧！' },
  ];
  const DECOYS = [
    { label: 'ARP',  icon: '📇', desc: 'ARP 查 MAC 地址，不是 DHCP 握手步骤' },
    { label: 'DNS',  icon: '🌐', desc: 'DNS 负责域名解析，不是 DHCP 步骤' },
    { label: 'SYN',  icon: '🤝', desc: 'SYN 是 TCP 三次握手的，别接！' },
    { label: 'ICMP', icon: '📡', desc: 'ICMP 是 ping 用的，不是 DHCP' },
  ];
  const TOTAL_ROUNDS = 2, DROP = 42;
  let seq = 0, round = 0, score = 0, combo = 0, over = false;
  let bucketX = 50, targetX = 50, arenaW = 350, arenaH = 300, bucketW = 64, bucketH = 44;
  let drops = [], raf = null, spawnTimer = null;
  const keys = new Set();

  const sc = header(root, '实验六 · 💧 DHCP 接水大作战',
    '移动水桶 🪣 接住落下的水滴！按 📢Discover → 💧Offer → 🙋Request → ✅ACK 顺序接，躲开干扰包，接满喷泉！');

  const prog = h('div', 'mg-dhcp-prog'); root.appendChild(prog);
  function renderProg() {
    prog.innerHTML = STEPS.map((s, i) =>
      `<span class="mg-dhcp-chip ${i < seq ? 'done' : i === seq ? 'cur' : ''}">${i < seq ? '✓' : s.icon} ${s.label}</span>`
    ).join('<span class="mg-dhcp-arrow">→</span>');
  }
  renderProg();

  const arena = h('div', 'mg-dhcp-arena');
  const pool = h('div', 'mg-dhcp-pool');
  const fill = h('div', 'mg-dhcp-pool-fill'); pool.appendChild(fill); arena.appendChild(pool);
  const bucket = h('div', 'mg-dhcp-bucket', '🪣'); arena.appendChild(bucket);
  root.appendChild(arena);
  const show = h('div', 'mg-dhcp-show', '👀 水滴要落下来啦，准备好移动水桶！'); root.appendChild(show);

  function measure() {
    arenaW = arena.clientWidth || 350; arenaH = arena.clientHeight || 300;
    bucketW = bucket.offsetWidth || 64; bucketH = bucket.offsetHeight || 44;
  }

  function spawn() {
    if (over) return;
    let data;
    const r = Math.random();
    if (r < 0.7) data = STEPS[seq];
    else if (r < 0.85) { const o = STEPS.filter((_, i) => i !== seq); data = o[Math.floor(Math.random() * o.length)]; }
    else data = DECOYS[Math.floor(Math.random() * DECOYS.length)];
    const el = h('div', 'mg-dhcp-drop', `${data.icon}<span>${data.label}</span>`);
    const x = 8 + Math.random() * 84;
    el.style.left = x + '%';
    arena.appendChild(el);
    drops.push({ el, data, x, y: -DROP, vy: 1 + round * 0.4 + Math.random() * 0.5 });
  }

  function catchDrop(d) {
    const need = STEPS[seq];
    if (d.data.k === need.k) {
      combo++; score += 10 + (combo - 1) * 2; beep(true); seq++;
      show.textContent = `✅ ${need.desc}${combo > 1 ? `　🔥 ${combo} 连击！` : ''}`;
      fill.style.height = `${seq * 25}%`;
      renderProg();
      if (seq >= STEPS.length) {
        round++; score += 50; spray();
        if (round >= TOTAL_ROUNDS) {
          show.textContent = '🎉 四步握手全部接对，喷泉喷发！';
          setTimeout(() => finish(true), 750);
        } else {
          seq = 0;
          show.textContent = '💦 第一轮握手完成！加快速度，再来一轮！';
          clearInterval(spawnTimer); spawnTimer = setInterval(spawn, 1150 - round * 250);
          setTimeout(() => { fill.style.height = '0%'; renderProg(); }, 750);
        }
      }
    } else {
      score = Math.max(0, score - 5); combo = 0; beep(false);
      show.textContent = `❌ ${d.data.desc || '干扰包！'}　当前要接：${need.icon} ${need.label}`;
      bucket.classList.add('mg-dhcp-splash');
      setTimeout(() => bucket.classList.remove('mg-dhcp-splash'), 420);
    }
    setScore(sc, score);
  }

  function spray() {
    arena.classList.add('mg-dhcp-spray');
    const jet = h('div', 'mg-dhcp-jet', '💦'); arena.appendChild(jet);
    setTimeout(() => { jet.remove(); arena.classList.remove('mg-dhcp-spray'); }, 700);
  }

  let lastT = 0;
  function loop(now) {
    if (over) return;
    // 基于时间的增量：下落速度不受帧率影响（低帧率设备也能正常玩）
    const dt = lastT ? Math.min(100, now - lastT) / 16.67 : 1;
    lastT = now;
    if (keys.has('arrowleft') || keys.has('a')) targetX -= 1.7 * dt;
    if (keys.has('arrowright') || keys.has('d')) targetX += 1.7 * dt;
    targetX = Math.max(8, Math.min(92, targetX));
    bucketX += (targetX - bucketX) * Math.min(1, 0.3 * dt);
    bucket.style.left = `${bucketX}%`;
    const bx = bucketX / 100 * arenaW;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.y += d.vy * dt;
      d.el.style.transform = `translate(-50%, ${d.y}px)`;
      const dx = d.x / 100 * arenaW;
      if (d.y + DROP >= arenaH - bucketH - 6 && Math.abs(dx - bx) < bucketW / 2 + DROP / 2 - 6) {
        catchDrop(d); d.el.remove(); drops.splice(i, 1); continue;
      }
      if (d.y > arenaH + 10) { d.el.remove(); drops.splice(i, 1); }
    }
    raf = requestAnimationFrame(loop);
  }

  function onDown(e) {
    const k = e.key.toLowerCase(); keys.add(k);
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
  }
  function onUp(e) { keys.delete(e.key.toLowerCase()); }
  arena.addEventListener('click', (e) => {
    const r = arena.getBoundingClientRect(); targetX = (e.clientX - r.left) / r.width * 100;
  });
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);

  function finish(win) {
    if (over) return;
    over = true; cancelAnimationFrame(raf); clearInterval(spawnTimer);
    drops.forEach(d => d.el.remove()); drops = [];
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('keyup', onUp);
    showEnd(root, win, win ? 'DHCP 接水达人！' : '再练练吧',
      `得分 ${score}。DHCP 四步握手：📢Discover（客户端广播）→ 💧Offer（服务器）→ 🙋Request（客户端）→ ✅ACK（服务器），顺序不能乱！`,
      () => dhcp(root, done), () => done(win));
  }

  measure();
  for (let i = 0; i < 3; i++) { spawn(); drops[drops.length - 1].y = -DROP - i * 68; }
  spawnTimer = setInterval(spawn, 1150);
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf); clearInterval(spawnTimer);
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('keyup', onUp);
  };
}

/* ==================== 7. DNS钟楼：花朵消消乐 ==================== */
function dns(root, done) {
  const flowers = ['🌸', '🌺', '🌻', '🌷', '🌹', '🌼'];
  const deck = shuffle(flowers.flatMap(f => [
    { flower: f }, { flower: f },
  ]));
  let first = null, lock = false, matched = 0;
  header(root, '实验七 · 🌸 花朵消消乐', '翻开两张牌，找出两朵相同的花朵就消除！全部配对成功即通关。');
  const board = h('div', 'mg-memory'); root.appendChild(board);
  deck.forEach(card => {
    const b = h('button', 'mg-flip');
    b.innerHTML = '<span class="mg-flip-inner"><span class="mg-back">❓</span><span class="mg-front mg-flower"></span></span>';
    b.dataset.flower = card.flower;
    b.onclick = () => {
      if (lock || b.classList.contains('mg-flipped') || b.classList.contains('mg-done')) return;
      b.classList.add('mg-flipped');
      b.querySelector('.mg-front').textContent = card.flower;
      if (!first) { first = b; return; }
      const second = b;
      if (first.dataset.flower === second.dataset.flower) {
        beep(true); first.classList.add('mg-done'); second.classList.add('mg-done');
        matched++; first = null;
        if (matched === flowers.length) {
          setTimeout(() => showEnd(root, true, '花朵全都找到啦！',
            `${flowers.length} 对相同的花朵全部配对成功，记忆力真棒！`,
            () => dns(root, done), () => done(true)), 500);
        }
      } else {
        beep(false); lock = true;
        setTimeout(() => {
          first.classList.remove('mg-flipped'); second.classList.remove('mg-flipped');
          first = null; lock = false;
        }, 750);
      }
    };
    board.appendChild(b);
  });
  const quit = h('button', 'mg-btn mg-btn-2 mg-quit-float', '离开');
  quit.onclick = () => done(false);
  root.appendChild(quit);
  return () => {};
}

/* ==================== 8. ACL城门：ACL 守门员（自动射门） ==================== */
function acl(root, done) {
  const shots = [
    '10.0.0.5', '192.168.1.20', '172.16.0.9', '192.168.1.88',
    '192.168.2.3', '192.168.1.7', '10.1.1.1', '192.168.1.33',
  ];
  let idx = 0, score = 0, keeperCol = 1, resolved = false, won = false;
  const timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };

  const sc = header(root, '实验八 · 🧤 ACL 守门员',
    '足球自动射向球门！用 <b>← →</b> 或 <b>A D</b> 移动小手，<b style="color:#f56565">把所有足球都挡出去，一个都不让它进门！</b>');

  const info = h('div', 'mg-shoot-info', '🧤 准备守门…'); root.appendChild(info);

  // 球门（三格）+ 玩家控制的小手
  const goal = h('div', 'mg-goal');
  const cells = [];
  for (let i = 0; i < 3; i++) { const c = h('div', 'mg-goal-cell'); goal.appendChild(c); cells.push(c); }
  const keeper = h('div', 'mg-goal-keeper', '🧤');
  goal.appendChild(keeper);
  root.appendChild(goal);
  root.appendChild(h('p', 'mg-maze-hint', '← → / A D 移动小手 · 也可以直接点球门格子'));

  function moveKeeper(col) {
    keeperCol = Math.max(0, Math.min(2, col));
    keeper.style.left = `${(keeperCol + 0.5) / 3 * 100}%`;
  }
  moveKeeper(1);
  cells.forEach((c, i) => { c.onclick = () => { if (!resolved) moveKeeper(i); }; });

  const keyHandler = (e) => {
    if (won || resolved) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { e.preventDefault(); moveKeeper(keeperCol - 1); }
    else if (k === 'arrowright' || k === 'd') { e.preventDefault(); moveKeeper(keeperCol + 1); }
  };
  window.addEventListener('keydown', keyHandler);

  function shoot() {
    resolved = false;
    const ip = shots[idx];
    const col = Math.floor(Math.random() * 3);
    info.innerHTML = `⚽ 来球 <b>${ip}</b> — <span style="color:#f56565">快移到这一格，别让它进门！</span>`;
    const ball = h('div', 'mg-fly-ball', '⚽');
    ball.style.left = `${(col + 0.5) / 3 * 100}%`;
    ball.style.top = '-15%';
    goal.appendChild(ball);
    void ball.offsetWidth;
    ball.style.transition = 'top 1.5s ease-in';
    ball.style.top = '62%';
    later(() => judge(ip, col, ball), 1550);
  }

  function judge(ip, col, ball) {
    resolved = true;
    const blocked = keeperCol === col;           // 小手挡在球飞来的格子 = 阻止进球
    beep(blocked);
    if (blocked) score++;
    setScore(sc, score);
    ball.textContent = blocked ? '✨' : '🥅';
    ball.classList.add(blocked ? 'mg-save-ok' : 'mg-save-miss');
    info.innerHTML = blocked
      ? `🧤 漂亮！<b>${ip}</b> 被挡出去了，球门守住！`
      : `🥅 漏球！<b>${ip}</b> 进门了，快追上去挡住下一球！`;
    idx++;
    later(() => {
      ball.remove();
      if (idx >= shots.length) finish(); else shoot();
    }, 780);
  }

  function finish() {
    won = score >= 6;
    showEnd(root, won, won ? 'ACL 守门高手！' : '再守一次吧！',
      `守门成功 ${score}/${shots.length} 球。${won ? '所有来球都被你挡在门外，城门守得牢牢的！' : '提示：看准足球飞向哪一格，提前把小手移过去挡住，别让它进门。'}`,
      () => acl(root, done), () => done(won));
  }

  shoot();
  return () => { window.removeEventListener('keydown', keyHandler); timers.forEach(clearTimeout); };
}

/* ==================== 导出 ==================== */
export const MINIGAMES = {
  topology, commands, vlan, ip, routing, dhcp, dns, acl,
};

export const GAME_META = {
  topology: { name: '🌐 网络打地鼠', desc: '限时点中正确的网络设备' },
  commands: { name: '🔗 暗号连连看', desc: '把经典暗号的上句和下句配对消除' },
  vlan:     { name: '🧺 VLAN 分拣员', desc: '接住掉落的数据包到正确的桶' },
  ip:       { name: '🐑 IP 羊了个羊', desc: '三层叠牌三消，凑齐 3 张相同网段' },
  routing:  { name: '🧭 路由迷宫', desc: '用方向键走出迷宫找到路由器' },
  dhcp:     { name: '💧 DHCP 接水大作战', desc: '移动水桶按 DORA 顺序接水滴，躲开干扰包' },
  dns:      { name: '🌸 花朵消消乐', desc: '翻牌找出相同的花朵' },
  acl:      { name: '🧤 ACL 守门员', desc: '移动小手挡住每个足球，不让进球门' },
};
