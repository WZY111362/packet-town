/**
 * 小镇构建：地面、道路、水面、数据中心、8 大实验地标、装饰
 */
import * as THREE from 'three';
import {
  createWaterShader, createPortalShader, createHologramShader,
  createParticleShader, createToonShader,
} from './shaders.js';

/* ---------- 通用工具 ---------- */
const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({
  color, roughness: 0.75, metalness: 0.05, ...opts,
});

function box(w, h, d, color, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, seg, color, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function sphere(r, color, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** 文字精灵标签 */
function makeLabel(text, color = '#ffffff', scale = 1) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(10,20,40,0.82)';
  roundRect(ctx, 8, 20, 496, 88, 22); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  roundRect(ctx, 8, 20, 496, 88, 22); ctx.stroke();
  ctx.font = 'bold 52px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(9 * scale, 2.25 * scale, 1);
  return sp;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ==================== 主构建函数 ==================== */
export function buildTown(scene) {
  const landmarks = [];
  const interactables = [];
  const animated = [];

  /* ---------- 地面 ---------- */
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(130, 64),
    mat('#5c8a5a', { roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 外围草地颜色斑块
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 20 + Math.random() * 100;
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(2 + Math.random() * 5, 12),
      mat(Math.random() > 0.5 ? '#6b9a63' : '#4f7d52', { roughness: 1 })
    );
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
    patch.receiveShadow = true;
    scene.add(patch);
  }

  /* ---------- 环形道路 + 放射道路 ---------- */
  const roadMat = mat('#9aa7ad', { roughness: 0.95 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(41, 46, 96), roadMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  ring.receiveShadow = true; scene.add(ring);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(5, 43), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = -a;
    road.position.set(Math.cos(a) * 22, 0.035, Math.sin(a) * 22);
    road.receiveShadow = true; scene.add(road);
  }

  /* ---------- 中央水池（水面着色器）+ 数据中心 ---------- */
  const waterMat = createWaterShader('#12455e', '#5fd6c9');
  const pond = new THREE.Mesh(new THREE.CircleGeometry(13, 64), waterMat);
  pond.rotation.x = -Math.PI / 2; pond.position.y = 0.12;
  scene.add(pond);

  // 数据中心底座
  const pedestal = cyl(3.6, 4.2, 1.2, 8, '#2d3a55', 0, 0.6, 0, { metalness: 0.4 });
  scene.add(pedestal);

  // 核心晶体（卡通着色器）
  const coreMat = createToonShader('#4fd1c5');
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), coreMat);
  core.position.set(0, 4.6, 0);
  scene.add(core);
  animated.push((t) => {
    core.rotation.y = t * 0.4;
    core.position.y = 4.6 + Math.sin(t * 1.5) * 0.3;
  });

  // 核心光环（传送门着色器，降低强度避免过曝）
  const auraMat = createPortalShader('#4fd1c5', 0.1);
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), auraMat);
  aura.position.set(0, 4.6, 0);
  aura.lookAt(0, 4.6, 30);
  scene.add(aura);
  animated.push((t) => { aura.lookAt(aura.position.x + Math.cos(t * 0.3) * 10, 4.6, Math.sin(t * 0.3) * 10); });

  // 环绕数据粒子
  const pGeo = new THREE.BufferGeometry();
  const P = 160;
  const pos = new Float32Array(P * 3);
  const life = new Float32Array(P);
  const size = new Float32Array(P);
  const pInfo = [];
  for (let i = 0; i < P; i++) {
    pInfo.push({ a: Math.random() * Math.PI * 2, r: 3 + Math.random() * 9, y: Math.random() * 8, s: 0.5 + Math.random() });
    life[i] = 0.4 + Math.random() * 0.6;
    size[i] = 6 + Math.random() * 10;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const pMat = createParticleShader('#7fe9dd');
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);
  animated.push((t) => {
    for (let i = 0; i < P; i++) {
      const p = pInfo[i];
      pos[i * 3] = Math.cos(p.a + t * 0.3 * p.s) * p.r;
      pos[i * 3 + 1] = 1 + (p.y + t * 1.2 * p.s) % 8;
      pos[i * 3 + 2] = Math.sin(p.a + t * 0.3 * p.s) * p.r;
    }
    pGeo.attributes.position.needsUpdate = true;
  });

  /* ---------- 8 大地标 ---------- */
  const defs = [
    { id: 'transform',   name: '变换塔', color: '#4fd1c5', build: buildTopologyTower },
    { id: 'pipeline',    name: '管线工坊', color: '#68d391', build: buildCommandMarket },
    { id: 'camera',      name: '相机剧场', color: '#f6ad55', build: buildVLANGarden },
    { id: 'model',       name: '模型工坊', color: '#fc8181', build: buildIPStreet },
    { id: 'lighting',    name: '光照展厅', color: '#9f7aea', build: buildRoutingStation },
    { id: 'texture',     name: '纹理实验室', color: '#63b3ed', build: buildDHCPFountain },
    { id: 'animation',   name: '动画乐园', color: '#f6e05e', build: buildDNSClocktower },
    { id: 'performance', name: '性能诊室', color: '#fc8181', build: buildACLGate },
  ];

  defs.forEach((def, i) => {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const radius = 44;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    // 让建筑面向中心
    group.lookAt(0, 0, 0);
    scene.add(group);

    def.build(group, def.color, animated);

    // 传送门交互圆盘（面向中心）
    const portalMat = createPortalShader(def.color);
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), portalMat);
    portal.position.set(0, 2.3, 6.2);
    group.add(portal);
    animated.push((t) => { portalMat.uniforms.uTime.value = t; });

    // 完成指示环
    const ringMat = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(6.6, 7.2, 40), ringMat);
    ringMesh.rotation.x = -Math.PI / 2; ringMesh.position.y = 0.08;
    group.add(ringMesh);

    // 标签
    const label = makeLabel(def.name, def.color, 1.05);
    label.position.set(0, 11, 0);
    group.add(label);
    animated.push((t) => { label.position.y = 11 + Math.sin(t * 2 + i) * 0.25; });

    const landmark = {
      id: def.id, name: def.name, color: def.color,
      position: new THREE.Vector3(x, 0, z),
      group, ring: ringMesh, completed: false,
    };
    landmarks.push(landmark);
    interactables.push({ ...landmark, radius: 9 });
  });

  /* ---------- 装饰：树与路灯 ---------- */
  for (let i = 0; i < 55; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 14 + Math.random() * 108;
    const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
    // 避开道路与水池
    if (Math.abs(Math.sqrt(tx * tx + tz * tz) - 44) < 8) continue;
    if (Math.sqrt(tx * tx + tz * tz) < 15) continue;
    const tree = new THREE.Group();
    tree.add(cyl(0.35, 0.5, 2.4, 7, '#6b4f3a', 0, 1.2, 0));
    const crownColor = ['#2f855a', '#276749', '#38a169', '#2b6cb0'][i % 4];
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4, 8), mat(crownColor, { roughness: 1 }));
    crown.position.y = 4.2; crown.castShadow = true;
    tree.add(crown);
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(0.7 + Math.random() * 0.6);
    scene.add(tree);
  }

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lx = Math.cos(a) * 14, lz = Math.sin(a) * 14;
    scene.add(cyl(0.15, 0.2, 5, 8, '#4a5568', lx, 2.5, lz));
    const bulb = sphere(0.5, '#fff0b3', lx, 5.2, lz, { emissive: '#ffd27f', emissiveIntensity: 1.5 });
    scene.add(bulb);
    const pl = new THREE.PointLight('#ffd27f', 0.35, 14);
    pl.position.set(lx, 5.2, lz);
    scene.add(pl);
  }

  // 中央全息导览牌
  const holoMat = createHologramShader('#63b3ed');
  const holo = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 0.2), holoMat);
  holo.position.set(0, 3, 11);
  scene.add(holo);
  animated.push((t) => { holo.rotation.y = Math.sin(t * 0.4) * 0.3; });

  // 中心数据核心：靠近后按 R / E 重置挑战进度
  interactables.push({
    id: 'core', name: '图形核心', color: '#4fd1c5', isCore: true,
    position: new THREE.Vector3(0, 0, 0), radius: 8,
  });

  return { landmarks, interactables, animated };
}

/* ==================== 地标建筑构造 ==================== */

function buildTopologyTower(g, color, anim) {
  // 高塔 + 网络节点连线
  g.add(cyl(1.2, 1.8, 12, 8, '#2d3748', 0, 6, 0, { metalness: 0.4 }));
  g.add(cyl(2.6, 2.6, 0.5, 8, color, 0, 12.2, 0, { emissive: color, emissiveIntensity: 0.5 }));
  const topMat = createToonShader(color);
  const top = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), topMat);
  top.position.y = 14.2; g.add(top);
  anim.push((t) => { top.rotation.y = t; top.rotation.x = t * 0.5; });
  // 周围节点
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const nx = Math.cos(a) * 4.5, nz = Math.sin(a) * 4.5;
    g.add(cyl(0.2, 0.3, 3 + (i % 3), 6, '#4a5568', nx, (3 + (i % 3)) / 2, nz));
    const node = sphere(0.55, color, nx, 3.5 + (i % 3), nz, { emissive: color, emissiveIntensity: 0.6 });
    g.add(node);
    // 连线
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 12, 0), new THREE.Vector3(nx, 3.5 + (i % 3), nz),
    ]);
    g.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.4 })));
  }
}

function buildCommandMarket(g, color, anim) {
  // 三个摊位 + 全息终端
  for (let i = -1; i <= 1; i++) {
    const x = i * 3.4;
    g.add(box(3, 0.4, 2.5, '#805ad5', x, 1.6, 0));
    g.add(box(0.25, 3, 0.25, '#4a5568', x - 1.3, 0.8, 0.9));
    g.add(box(0.25, 3, 0.25, '#4a5568', x + 1.3, 0.8, 0.9));
    // 顶棚
    const roof = box(3.4, 0.25, 3, i === 0 ? color : '#38b2ac', x, 3.6, 0);
    g.add(roof);
    // 终端屏（全息着色器）
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), createHologramShader(color));
    scr.position.set(x, 2.4, 1.28);
    g.add(scr);
  }
}

function buildVLANGarden(g, color, anim) {
  // 花园 + 三色拱门
  g.add(cyl(6, 6, 0.3, 32, '#2f855a', 0, 0.15, 0, { roughness: 1 }));
  const gateColors = ['#fc8181', '#f6ad55', '#63b3ed'];
  gateColors.forEach((c, i) => {
    const x = (i - 1) * 3;
    g.add(box(0.5, 4.5, 0.5, c, x - 1.1, 2.25, 1));
    g.add(box(0.5, 4.5, 0.5, c, x + 1.1, 2.25, 1));
    g.add(box(2.7, 0.5, 0.5, c, x, 4.5, 1));
    // 拱门内传送门
    const pg = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), createPortalShader(c));
    pg.position.set(x, 2.3, 1.05); g.add(pg);
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(sphere(0.4, ['#f687b3', '#f6ad55', '#68d391'][i % 3], Math.cos(a) * 5, 0.6, Math.sin(a) * 5, { emissive: '#f687b3', emissiveIntensity: 0.3 }));
  }
}

function buildIPStreet(g, color, anim) {
  // 一排小房子，门牌号
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 3.2;
    const h = 3 + (i % 2) * 1.5;
    g.add(box(2.8, h, 3, ['#fc8181', '#f6ad55', '#68d391', '#63b3ed'][i], x, h / 2, 0));
    // 屋顶
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.6, 4), mat('#2d3748'));
    roof.rotation.y = Math.PI / 4; roof.position.set(x, h + 0.8, 0);
    roof.castShadow = true; g.add(roof);
    // 门牌
    const plate = makeLabel(`.${10 + i}`, '#ffffff', 0.32);
    plate.position.set(x, h - 0.4, 1.6);
    g.add(plate);
  }
}

function buildRoutingStation(g, color, anim) {
  // 车站 + 多个传送门（路由端口）
  g.add(box(10, 4, 5, '#4c51bf', 0, 2, 0));
  g.add(box(10.6, 0.4, 5.6, color, 0, 4.2, 0, { emissive: color, emissiveIntensity: 0.4 }));
  for (let i = -1; i <= 1; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.8), createPortalShader(['#9f7aea', '#4fd1c5', '#f6ad55'][i + 1]));
    p.position.set(i * 3, 2, 2.55);
    g.add(p);
  }
  const sign = makeLabel('ROUTER', '#9f7aea', 0.7);
  sign.position.set(0, 6, 0); g.add(sign);
}

function buildDHCPFountain(g, color, anim) {
  const fmat = createWaterShader('#1a4a7a', '#63b3ed');
  g.add(cyl(5.5, 5.8, 0.6, 32, '#a0aec0', 0, 0.3, 0));
  const water = new THREE.Mesh(new THREE.CircleGeometry(5, 32), fmat);
  water.rotation.x = -Math.PI / 2; water.position.y = 0.62; g.add(water);
  g.add(cyl(0.6, 0.9, 3.5, 12, '#718096', 0, 2, 0));
  g.add(sphere(1, '#63b3ed', 0, 4, 0, { emissive: '#63b3ed', emissiveIntensity: 0.6 }));
  // 喷泉粒子
  const geo = new THREE.BufferGeometry();
  const N = 80; const pos = new Float32Array(N * 3); const life = new Float32Array(N); const size = new Float32Array(N);
  const info = [];
  for (let i = 0; i < N; i++) {
    info.push({ a: Math.random() * Math.PI * 2, r: Math.random() * 4, sp: 0.6 + Math.random() });
    life[i] = 0.5 + Math.random() * 0.5; size[i] = 5 + Math.random() * 6;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const pts = new THREE.Points(geo, createParticleShader('#90cdf4'));
  g.add(pts);
  anim.push((t) => {
    for (let i = 0; i < N; i++) {
      const p = info[i];
      const h = (t * 2 * p.sp + i * 0.1) % 5;
      pos[i * 3] = Math.cos(p.a) * p.r * (0.3 + h * 0.15);
      pos[i * 3 + 1] = 4 + h - h * h * 0.2;
      pos[i * 3 + 2] = Math.sin(p.a) * p.r * (0.3 + h * 0.15);
    }
    geo.attributes.position.needsUpdate = true;
  });
}

function buildDNSClocktower(g, color, anim) {
  g.add(box(4.5, 12, 4.5, '#d69e2e', 0, 6, 0));
  g.add(box(5.2, 0.6, 5.2, '#b7791f', 0, 12.3, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 3, 4), mat('#744210'));
  roof.rotation.y = Math.PI / 4; roof.position.y = 14.4; roof.castShadow = true; g.add(roof);
  // 表盘（全息）
  const faceMat = createHologramShader('#f6e05e');
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32), faceMat);
  face.position.set(0, 9.5, 2.28); g.add(face);
  const hand = box(0.12, 1.3, 0.1, '#ffffff', 0, 10.1, 2.4, { emissive: '#ffffff', emissiveIntensity: 0.6 });
  hand.geometry.translate(0, -0.65, 0);
  g.add(hand);
  anim.push((t) => { hand.rotation.z = -t * 0.5; });
  const sign = makeLabel('DNS', '#f6e05e', 0.6);
  sign.position.set(0, 17, 0); g.add(sign);
}

function buildACLGate(g, color, anim) {
  // 城门 + 扫描光束
  g.add(box(2.5, 9, 2.5, '#718096', -4, 4.5, 0));
  g.add(box(2.5, 9, 2.5, '#718096', 4, 4.5, 0));
  g.add(box(11, 2, 2.5, '#4a5568', 0, 9.5, 0));
  g.add(box(12, 0.6, 3, color, 0, 10.8, 0, { emissive: color, emissiveIntensity: 0.4 }));
  // 扫描面（传送门着色器）
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 8), createPortalShader('#fc8181'));
  scan.position.set(0, 4, 0.2); g.add(scan);
  // 城垛
  for (let i = -2; i <= 2; i++) g.add(box(1.6, 1, 2.5, '#4a5568', i * 2.2, 11.4, 0));
  const sign = makeLabel('ACL', '#fc8181', 0.6);
  sign.position.set(0, 14, 0); g.add(sign);
}
