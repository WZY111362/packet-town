/**
 * 计算机图形学 · 八大实验互动关卡
 * 对应《计算机图形学》实验指导书八个实验，保留统一的 start(root, done) 架构：
 *  1 变换塔     → 🔧 变换控制台（齐次坐标 / TRS / 顺序 / 层级矩阵）
 *  2 管线工坊   → 🧩 管线排序（顶点数据到帧缓冲的完整流程）
 *  3 相机剧场   → 🎥 投影判断（观察矩阵 / 透视正交 / 近远裁剪 / 拾取）
 *  4 模型工坊   → 🧊 表示配对（网格 / Bezier / B样条 / 点云 / SDF / 细分）
 *  5 光照展厅   → 💡 材质判断（Lambert / Blinn-Phong / PBR / 色调映射）
 *  6 纹理实验室 → 🖼️ 采样判断（寻址 / 过滤 / MipMap / TBN / SDF）
 *  7 动画乐园   → 🎮 拾取挑战（WASD 移动 + 空格跳跃 + 碰撞）
 *  8 性能诊室   → 📊 瓶颈诊断（帧时间 / Draw Call / Instancing / LOD）
 *
 * 每个 start(container, done) 返回 cleanup 函数，done(success) 表示通关与否。
 */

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
function addQuit(root, done, cleanup) {
  const q = h('button', 'mg-btn mg-btn-2 mg-quit-float', '离开');
  q.onclick = () => { cleanup(); done(false); };
  root.appendChild(q);
}

/* ========== 通用：选择题关卡 ========== */
function quizGame(root, done, cfg) {
  const scoreEl = header(root, cfg.title, cfg.tip);
  const card = h('div', 'mg-cg-card');
  root.appendChild(card);
  const visual = h('div', 'mg-cg-visual');
  root.appendChild(visual);
  let idx = 0, score = 0, locked = false;
  const timers = [];
  let cleanupCalled = false;

  const cleanup = () => {
    if (cleanupCalled) return;
    cleanupCalled = true;
    timers.forEach(clearTimeout);
  };

  function finish() {
    const win = score >= cfg.pass;
    showEnd(root, win, win ? cfg.winTitle || '实验通关！' : '还差一点点',
      win ? cfg.winMsg || `答对 ${score}/${cfg.rounds.length} 题，已掌握本实验要点。`
          : `只答对 ${score}/${cfg.rounds.length} 题，达到 ${cfg.pass} 题即可通关。再看一遍提示，试试吧！`,
      () => quizGame(root, done, cfg), () => { cleanup(); done(false); });
  }

  function render() {
    if (idx >= cfg.rounds.length) { finish(); return; }
    const r = cfg.rounds[idx];
    locked = false;
    visual.innerHTML = r.visual || '';
    card.innerHTML = `
      <div class="mg-cg-step">第 ${idx + 1} / ${cfg.rounds.length} 题</div>
      <div class="mg-cg-q">${r.q}</div>
      <div class="mg-cg-opts"></div>
      <div class="mg-cg-why"></div>`;
    const opts = card.querySelector('.mg-cg-opts');
    r.opts.forEach((text, i) => {
      const b = h('button', 'mg-cg-opt', text);
      b.onclick = () => pick(i, b);
      opts.appendChild(b);
    });
  }

  function pick(i, btn) {
    if (locked) return;
    locked = true;
    const r = cfg.rounds[idx];
    const why = card.querySelector('.mg-cg-why');
    if (i === r.ans) {
      score += 10; setScore(scoreEl, score);
      btn.classList.add('mg-correct'); beep(true);
      why.innerHTML = `✅ ${r.why}`;
      if (r.visualOnAnswer) visual.innerHTML = r.visualOnAnswer;
    } else {
      btn.classList.add('mg-wrong'); beep(false);
      why.innerHTML = `❌ 再想想：${r.why}`;
      timers.push(setTimeout(() => {
        [...card.querySelectorAll('.mg-cg-opt')].forEach(b => b.classList.remove('mg-wrong'));
        locked = false;
      }, 900));
      return; // 答错不前进，可重试
    }
    timers.push(setTimeout(() => { idx += 1; render(); }, 1100));
  }

  render();
  addQuit(root, done, cleanup);
  return cleanup;
}

/* ========== 通用：配对关卡 ========== */
function matchGame(root, done, cfg) {
  const scoreEl = header(root, cfg.title, cfg.tip);
  const wrap = h('div', 'mg-match');
  const left = h('div', 'mg-match-col');
  const mid = h('div', 'mg-match-mid', '⇄');
  const right = h('div', 'mg-match-col');
  wrap.append(left, mid, right);
  root.appendChild(wrap);
  const note = h('div', 'mg-cg-note', '先点左边，再点右边对应的项');
  root.appendChild(note);

  const L = shuffle(cfg.pairs.map((p, i) => ({ text: p[0], id: i })));
  const R = shuffle(cfg.pairs.map((p, i) => ({ text: p[1], id: i })));
  let sel = null, matched = 0, score = 0, cleanupCalled = false;
  const timers = [];
  const cleanup = () => { if (cleanupCalled) return; cleanupCalled = true; timers.forEach(clearTimeout); };

  function makeBtn(item, side) {
    const b = h('button', 'mg-card', item.text);
    b.onclick = () => {
      if (b.classList.contains('mg-done')) return;
      if (side === 'L') {
        left.querySelectorAll('.mg-sel').forEach(x => x.classList.remove('mg-sel'));
        sel = { b, id: item.id };
        b.classList.add('mg-sel');
        note.textContent = '已选中左边，点右边配对…';
      } else if (!sel) {
        note.textContent = '请先点左边的卡片';
      } else if (sel.id === item.id) {
        sel.b.classList.remove('mg-sel'); sel.b.classList.add('mg-done');
        b.classList.add('mg-done');
        matched += 1; score += 10; setScore(scoreEl, score);
        beep(true); note.textContent = `✅ 配对成功 ${matched}/${cfg.pairs.length}`;
        sel = null;
        if (matched === cfg.pairs.length) {
          timers.push(setTimeout(() => showEnd(root, true, '配对完成！',
            cfg.winMsg || '全部表示方法与应用场景都对上了，实验通关！',
            () => matchGame(root, done, cfg), () => { cleanup(); done(false); }), 700));
        }
      } else {
        beep(false); b.classList.add('mg-shake');
        note.textContent = '❌ 不是这一对，再看看知识点';
        timers.push(setTimeout(() => b.classList.remove('mg-shake'), 400));
      }
    };
    return b;
  }
  L.forEach(it => left.appendChild(makeBtn(it, 'L')));
  R.forEach(it => right.appendChild(makeBtn(it, 'R')));
  addQuit(root, done, cleanup);
  return cleanup;
}

/* ========== 通用：流程排序关卡 ========== */
function sequenceGame(root, done, cfg) {
  const scoreEl = header(root, cfg.title, cfg.tip);
  const strip = h('div', 'mg-cg-seq');
  root.appendChild(strip);
  const note = h('div', 'mg-cg-note', '按正确顺序依次点击步骤');
  root.appendChild(note);
  const steps = shuffle(cfg.steps);
  let next = 0, score = 0, cleanupCalled = false;
  const timers = [];
  const cleanup = () => { if (cleanupCalled) return; cleanupCalled = true; timers.forEach(clearTimeout); };

  steps.forEach(s => {
    const b = h('button', 'mg-cg-chip', s);
    b.onclick = () => {
      if (b.classList.contains('mg-done')) return;
      if (s === cfg.steps[next]) {
        b.classList.add('mg-done');
        next += 1; score += 10; setScore(scoreEl, score); beep(true);
        note.textContent = `✅ 第 ${next} 步正确：${s}`;
        if (next === cfg.steps.length) {
          note.textContent = '🎉 完整流程已复原！';
          timers.push(setTimeout(() => showEnd(root, true, '管线复原成功！',
            cfg.winMsg || '你已经能从顶点数据一路追踪到帧缓冲，渲染管线掌握得不错！',
            () => sequenceGame(root, done, cfg), () => { cleanup(); done(false); }), 700));
        }
      } else {
        beep(false); b.classList.add('mg-shake');
        note.textContent = `❌ 这一步还太早，当前应该先做：${cfg.steps[next]}`;
        timers.push(setTimeout(() => b.classList.remove('mg-shake'), 400));
      }
    };
    strip.appendChild(b);
  });
  addQuit(root, done, cleanup);
  return cleanup;
}

/* ==================== 实验一：TRS 变换控制台 ==================== */
function transform(root, done) {
  return quizGame(root, done, {
    title: '实验一 · 🔧 变换控制台',
    tip: '齐次坐标 + TRS + 变换顺序 + 层级矩阵。答对 5 题通关，答错可以再选一次。',
    pass: 50,
    winTitle: '变换大师！',
    winMsg: '你能把矩阵数值和三维画面对应起来了，变换实验通过！',
    rounds: [
      { q: '齐次坐标中，表示「方向」的向量第四分量应该是多少？',
        opts: ['0', '1', '-1', '任意值'], ans: 0,
        why: '点写作 (x,y,z,1)，方向写作 (x,y,z,0)，这样平移矩阵不会改变方向。',
        visual: '<div class="mg-cg-matrix">P = (x, y, z, <b>1</b>)<br>V = (x, y, z, <b>0</b>)</div>' },
      { q: '列向量约定下，把点 P(1,0,0) 平移到 (4,0,0)，应使用哪个变换？',
        opts: ['T(3,0,0)', 'R(90°)', 'S(2,2,2)', 'T(0,3,0)'], ans: 0,
        why: '平移只作用于点的位置分量，T(3,0,0) 让 x 增加 3。',
        visual: '<div class="mg-cg-cube" style="transform:translateX(48px) rotateX(12deg)"></div>' },
      { q: '常用组合 M = T·R·S 中，最右侧的变换最先执行，这里最先执行的是？',
        opts: ['缩放 S', '平移 T', '旋转 R', '三者同时'], ans: 0,
        why: '矩阵从右往左作用于列向量，所以 S 先执行，再 R，最后 T。',
        visual: '<div class="mg-cg-formula">p_world = T · R · S · p_local</div>' },
      { q: '同一物体，M1=T·R·S 与 M2=R·T·S 的结果通常不同，根本原因是什么？',
        opts: ['矩阵乘法不满足交换律', '平移矩阵不可逆', '旋转不改变位置', '缩放必须最后做'], ans: 0,
        why: '矩阵乘法一般不满足交换律，改变顺序会改变最终的世界坐标。' },
      { q: '父节点旋转 30°，子节点再局部旋转 45°，子节点的世界变换应如何计算？',
        opts: ['M_world = M_parent · M_child', 'M_world = M_child · M_parent', '只看子节点', '两者相加'], ans: 0,
        why: '层级场景中世界矩阵由父到左乘子节点的局部矩阵，父节点变化会传播到所有后代。',
        visual: '<div class="mg-cg-tree">🌳 父 · 旋转30°<br>└─ 🧊 子 · 旋转45° → 世界旋转75°</div>' },
      { q: '渲染循环中让物体匀速旋转，为什么要用 delta time？',
        opts: ['让速度不依赖帧率', '让画面更亮', '减少 Draw Call', '让矩阵可逆'], ans: 0,
        why: '用 dt 累加角度，60fps 与 30fps 下每秒转过的角度才一致。' },
    ],
  });
}

/* ==================== 实验二：WebGL 管线排序 ==================== */
function pipeline(root, done) {
  return sequenceGame(root, done, {
    title: '实验二 · 🧩 管线排序',
    tip: '把顶点数据到帧缓冲的流程按正确顺序点出来，点错会提示当前该做哪一步。',
    winMsg: '你已经能完整追踪顶点从 JavaScript 数组到屏幕像素的路径。',
    steps: [
      '准备交错顶点数据到 VBO',
      'vertexAttribPointer 配置属性',
      '顶点着色器输出 gl_Position',
      '图元装配与裁剪',
      '透视除法与视口映射',
      '光栅化生成片元',
      '片元着色器输出颜色',
      '深度测试 / 混合后写入帧缓冲',
    ],
  });
}

/* ==================== 实验三：相机与投影 ==================== */
function camera(root, done) {
  return quizGame(root, done, {
    title: '实验三 · 🎥 投影判断',
    tip: '观察矩阵、透视/正交、近远裁剪面、屏幕拾取。答对 5 题通关。',
    pass: 50,
    winTitle: '相机专家！',
    winMsg: 'MVP 链路和视锥参数都难不住你，相机实验通过！',
    rounds: [
      { q: '观察矩阵 V 与相机世界矩阵 C 的关系是？',
        opts: ['V = C⁻¹', 'V = C', 'V = C·C', 'V = -C'], ans: 0,
        why: '观察矩阵把世界坐标变换到相机坐标，所以是相机世界变换的逆矩阵。' },
      { q: '完整顶点变换链 p_clip = ? 的顺序正确的是？',
        opts: ['P·V·M·p_local', 'M·V·P·p_local', 'V·P·M·p_local', 'P·M·V·p_local'], ans: 0,
        why: '列向量约定下，先模型 M，再观察 V，最后投影 P：P·V·M·p_local。',
        visual: '<div class="mg-cg-formula">p_clip = P · V · M · p_local</div>' },
      { q: '让同样大小的物体沿视线方向排列，哪种投影下它们屏幕高度几乎不变？',
        opts: ['正交投影', '透视投影', '两者都一样', '都不变'], ans: 0,
        why: '正交投影没有近大远小，适合工程制图；透视投影才有深度感。',
        visual: '<div class="mg-cg-frustum">▱ 正交　｜　 Pyramid 透视</div>' },
      { q: 'near 设得过小（如 0.001）通常会带来什么问题？',
        opts: ['深度缓冲精度下降，容易 Z-fighting', '画面一定更清晰', '物体被放大', '相机无法旋转'], ans: 0,
        why: '深度值在近平面附近分配极不均匀，near 越小越浪费精度。' },
      { q: '屏幕拾取时，像素坐标先要转换到什么空间？',
        opts: ['NDC（归一化设备坐标）', '世界空间', '纹理空间', '相机空间'], ans: 0,
        why: '先把 mouseX/mouseY 映射到 [-1,1] 的 NDC，再反投影出世界空间射线。' },
      { q: 'Raycaster.setFromCamera 需要哪两个输入？',
        opts: ['NDC 坐标和相机', '鼠标像素和场景', '物体和材质', '光源和法线'], ans: 0,
        why: '它用相机与 NDC 坐标构造射线，再与场景对象求交并按距离排序。' },
    ],
  });
}

/* ==================== 实验四：三维模型表示 ==================== */
function model(root, done) {
  return matchGame(root, done, {
    title: '实验四 · 🧊 表示配对',
    tip: '把左侧的三维表示方法，与右侧最合适的应用场景配对。全部配对即通关。',
    winMsg: '你已从精度、编辑、存储和渲染成本角度理解了各种表示方法的取舍。',
    pairs: [
      ['三角网格 Mesh', '游戏实时模型 / GPU 光栅化'],
      ['Bezier 曲线', '字体轮廓 / 少量控制点造型'],
      ['B 样条 / NURBS', '工业 CAD 复杂曲面'],
      ['点云 Point Cloud', '3D 扫描与粒子数据'],
      ['SDF / CSG', '布尔实体与平滑等值面'],
      ['细分曲面 Subdivision', '平滑角色与电影模型'],
    ],
  });
}

/* ==================== 实验五：光照与 PBR ==================== */
function lighting(root, done) {
  return quizGame(root, done, {
    title: '实验五 · 💡 材质判断',
    tip: 'Lambert、Blinn-Phong、PBR、金属度/粗糙度、色调映射。答对 5 题通关。',
    pass: 50,
    winTitle: '光照工程师！',
    winMsg: '你能从法线、光源和材质参数判断画面问题，光照实验通过！',
    rounds: [
      { q: 'Lambert 漫反射项与哪个量成正比？',
        opts: ['max(0, n·l)', 'max(0, n·h)^s', '1/(n·v)', '纹理坐标 u'], ans: 0,
        why: 'Lambert = kd·Li·max(0,n·l)，表面接收光能随入射角余弦变化。' },
      { q: 'Blinn-Phong 高光中的半程向量 h 定义为？',
        opts: ['normalize(l+v)', 'normalize(l-v)', 'l·v', 'cross(n,l)'], ans: 0,
        why: 'h 是光线方向与视线方向的角平分线，高光为 pow(max(n·h,0), shininess)。' },
      { q: 'PBR 金属度/粗糙度工作流中，metalness=1 的表面通常？',
        opts: ['几乎没有漫反射，靠环境反射', '漫反射最强', '完全透明', '不受光照影响'], ans: 0,
        why: '金属把入射光几乎全部转为镜面反射，没有典型的漫反射项。' },
      { q: 'roughness 增大时，下面哪种描述正确？',
        opts: ['高光变宽变暗，反射更模糊', '高光变窄变亮', '金属度自动变 0', '法线反向'], ans: 0,
        why: '粗糙度越高，微表面越杂乱，高光分布越宽，环境反射越模糊。',
        visual: '<div class="mg-cg-sphere rough"></div>' },
      { q: 'HDR 渲染结果最终显示前一般要经过？',
        opts: ['曝光 + 色调映射 + 编码到 sRGB', '直接输出线性值', '只做缩放', '只做深度测试'], ans: 0,
        why: '线性 HDR 先曝光，再用 Reinhard/ACES 等色调映射压到可显示范围，最后编码到显示空间。' },
      { q: '法线贴图的颜色纹理通常应如何标记？',
        opts: ['保持线性，不做 sRGB 解码', '按 sRGB 解码', '当作深度图', '当作 alpha'], ans: 0,
        why: '只有颜色纹理才从 sRGB 解码到线性；法线/粗糙度数据是数值，必须保持线性。' },
    ],
  });
}

/* ==================== 实验六：纹理与程序化着色器 ==================== */
function texture(root, done) {
  return quizGame(root, done, {
    title: '实验六 · 🖼️ 采样判断',
    tip: 'UV 寻址、过滤、MipMap、法线贴图 TBN、噪声和 SDF。答对 5 题通关。',
    pass: 50,
    winTitle: '着色器玩家！',
    winMsg: '纹理参数和 GLSL 程序化效果都难不住你，实验六通过！',
    rounds: [
      { q: 'UV 超出 [0,1] 且希望纹理重复平铺，应选择哪种寻址？',
        opts: ['RepeatWrapping', 'ClampToEdgeWrapping', 'MirroredRepeat', 'NearestFilter'], ans: 0,
        why: 'Repeat 会取小数部分重复采样；Clamp 会把超出的 UV 钳在边缘。',
        visual: '<div class="mg-cg-tex repeat"></div>' },
      { q: '放大纹理时出现明显马赛克，最可能是用了哪种过滤？',
        opts: ['NearestFilter', 'LinearFilter', 'LinearMipmapLinear', 'AnisotropicFilter'], ans: 0,
        why: 'Nearest 取最近 texel，放大时呈块状；Linear 会在相邻 texel 间插值。' },
      { q: '远处地面纹理出现摩尔纹，最有效的改善方式是？',
        opts: ['启用 MipMap 三线性过滤', '换成 Nearest', '关闭深度测试', '降低模型面数'], ans: 0,
        why: 'MipMap 预生成缩小版本，降低高频走样；三线性在相邻 Mip 层之间插值。' },
      { q: '切线空间法线要变换到着色空间，需要用到什么矩阵？',
        opts: ['TBN 矩阵', 'MVP 矩阵', '观察矩阵逆', '投影矩阵'], ans: 0,
        why: 'n_world = TBN · (2·textureNormal - 1)，T/B/N 分别对应切线、副切线、法线。' },
      { q: 'GLSL 中 smoothstep(edge-fwidth(d), edge+fwidth(d), d) 常用于？',
        opts: ['SDF 边缘抗锯齿', '提高纹理分辨率', '生成 MipMap', '计算深度'], ans: 0,
        why: 'fwidth 给出像素邻域的导数，用屏幕空间导数做平滑边缘，避免锯齿。' },
      { q: '用 fBm 噪声做地形或火焰时，通常做法是？',
        opts: ['叠加多层不同频率噪声', '只用一层 hash', '把噪声当深度缓冲', '关闭 uniform 更新'], ans: 0,
        why: 'fBm 把 4~6 层噪声按频率递增、振幅递减叠加，得到自然细节。' },
    ],
  });
}

/* ==================== 实验七：沉浸式交互动画 ==================== */
function animation(root, done) {
  const scoreEl = header(root, '实验七 · 🎮 拾取挑战',
    'WASD / 方向键移动，空格跳跃越过障碍。40 秒内收集 6 颗星星，注意不要撞墙！');
  const hud = h('div', 'mg-cg-gamehud', '⭐ 0 / 6　⏱ 40s');
  root.appendChild(hud);
  const board = h('div', 'mg-cg-board');
  root.appendChild(board);

  const N = 7;
  const walls = new Set(['1,1', '2,1', '3,1', '5,2', '5,3', '1,5', '2,5', '4,5']);
  const target = 6;
  let px = 0, py = 6, collected = 0, time = 40, jumping = false;
  let stars = new Set();
  const keys = new Set();
  const timers = [];
  let ended = false, cleanupCalled = false;

  function keyOf(x, y) { return `${x},${y}`; }
  function placeStars() {
    stars = new Set();
    while (stars.size < target) {
      const x = Math.floor(Math.random() * N), y = Math.floor(Math.random() * N);
      if (!walls.has(keyOf(x, y)) && !(x === px && y === py)) stars.add(keyOf(x, y));
    }
  }
  function render() {
    board.innerHTML = '';
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const cell = h('div', 'mg-cg-cell');
        const k = keyOf(x, y);
        if (walls.has(k)) { cell.classList.add('wall'); cell.textContent = '🧱'; }
        else if (x === px && y === py) { cell.classList.add('player'); cell.textContent = jumping ? '🦘' : '🧍'; }
        else if (stars.has(k)) { cell.textContent = '⭐'; }
        board.appendChild(cell);
      }
    }
    hud.textContent = `⭐ ${collected} / ${target}　⏱ ${time}s`;
  }
  function finish(win) {
    if (ended) return;
    ended = true;
    showEnd(root, win, win ? '收集完成！' : '时间到',
      win ? '输入状态 + 时间驱动 + 碰撞约束都做到了，交互动画实验通过！'
          : `收集了 ${collected}/${target} 颗星星，再试一次吧。空格可以跳过障碍。`,
      () => animation(root, done), () => { cleanup(); done(false); });
  }
  const keyHandler = (down) => (e) => {
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (down) keys.add(k); else keys.delete(k);
  };
  const onDown = keyHandler(true), onUp = keyHandler(false);
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  const cleanup = () => {
    if (cleanupCalled) return;
    cleanupCalled = true;
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('keyup', onUp);
    timers.forEach(clearInterval);
  };

  function tick() {
    if (ended) return;
    let nx = px, ny = py;
    if (keys.has('a') || keys.has('arrowleft')) nx--;
    if (keys.has('d') || keys.has('arrowright')) nx++;
    if (keys.has('w') || keys.has('arrowup')) ny--;
    if (keys.has('s') || keys.has('arrowdown')) ny++;
    jumping = keys.has(' ');
    nx = Math.max(0, Math.min(N - 1, nx));
    ny = Math.max(0, Math.min(N - 1, ny));
    if (!walls.has(keyOf(nx, ny)) || jumping) { px = nx; py = ny; }
    const k = keyOf(px, py);
    if (stars.has(k)) { stars.delete(k); collected += 1; setScore(scoreEl, collected * 10); beep(true); }
    if (collected >= target) { render(); finish(true); return; }
    time -= 0.12;
    if (time <= 0) { render(); finish(false); return; }
    render();
  }

  placeStars();
  render();
  timers.push(setInterval(tick, 120));
  addQuit(root, done, cleanup);
  return cleanup;
}

/* ==================== 实验八：性能诊断 ==================== */
function performance(root, done) {
  return quizGame(root, done, {
    title: '实验八 · 📊 瓶颈诊断',
    tip: '根据指标变化判断 CPU / GPU 瓶颈，并选择正确的优化手段。答对 5 题通关。',
    pass: 50,
    winTitle: '性能侦探！',
    winMsg: '你能用控制变量法定位瓶颈并给出合理优化，大作业性能审计稳了！',
    rounds: [
      { q: '90Hz VR 目标对应的帧时间预算约为？',
        opts: ['11.1 ms', '16.7 ms', '13.9 ms', '33.3 ms'], ans: 0,
        why: '1000/90 ≈ 11.1ms；60Hz≈16.7ms，72Hz≈13.9ms。',
        visual: '<div class="mg-cg-bars"><i style="height:38%"></i><i style="height:55%"></i><i style="height:78%"></i><i style="height:100%"></i></div>' },
      { q: '降低分辨率后帧时间明显下降，主要瓶颈更可能是？',
        opts: ['GPU（像素/填充率）', 'CPU 脚本', '网络延迟', '磁盘 IO'], ans: 0,
        why: '分辨率降低直接减少片元数量，若明显变快说明 GPU 像素阶段吃紧。' },
      { q: 'renderer.info.render.calls 很高但三角形不多，优先优化手段是？',
        opts: ['Instancing / 合批', '提高像素比', '增加后处理', '换成透明材质'], ans: 0,
        why: 'Draw Call 多说明提交开销大，用 InstancedMesh 或合并静态几何能明显减少调用。' },
      { q: '远处高面数模型仍然完整绘制，哪种技术最合适？',
        opts: ['LOD + 视锥剔除', '提高阴影分辨率', '开启更多光源', '关闭深度测试'], ans: 0,
        why: 'LOD 按距离换低模，视锥剔除跳过视野外对象，都能减少几何负担。' },
      { q: '移除对象后画面正常但内存持续上涨，最可能忘记调用？',
        opts: ['geometry/material/texture.dispose()', 'renderer.render()', 'requestAnimationFrame()', 'updateMatrix()'], ans: 0,
        why: 'Three.js 不会自动释放 GPU 资源，移除对象后需要手动 dispose。' },
      { q: '为什么只看平均 FPS 不足以描述 VR 卡顿？',
        opts: ['偶发长帧会造成明显顿挫，需看 P95 帧时间', 'FPS 越高越好', '平均 FPS 无法测量', 'VR 不看帧率'], ans: 0,
        why: '平均值会被大量短帧掩盖掉少数长帧，P95/P99 更能反映卡顿体验。' },
    ],
  });
}

/* ==================== 导出 ==================== */
export const MINIGAMES = {
  transform, pipeline, camera, model, lighting, texture, animation, performance,
};

export const GAME_META = {
  transform:   { name: '🔧 变换控制台', desc: '齐次坐标、TRS 顺序与层级矩阵配对挑战' },
  pipeline:    { name: '🧩 管线排序', desc: '把顶点数据到帧缓冲的渲染流程按顺序复原' },
  camera:      { name: '🎥 投影判断', desc: '观察矩阵、透视正交、裁剪面与屏幕拾取' },
  model:       { name: '🧊 表示配对', desc: '网格、曲线曲面、点云与 SDF 的应用场景配对' },
  lighting:    { name: '💡 材质判断', desc: 'Lambert、Blinn-Phong、PBR 与色调映射判断' },
  texture:     { name: '🖼️ 采样判断', desc: '寻址、过滤、MipMap、TBN 与 SDF 着色器' },
  animation:   { name: '🎮 拾取挑战', desc: 'WASD 移动、空格跳跃，收集星星避开障碍' },
  performance: { name: '📊 瓶颈诊断', desc: '用帧时间与 Draw Call 数据判断性能瓶颈' },
};
