/**
 * 玩家角色：本地控制 + 远程玩家同步
 */
import * as THREE from 'three';

const COLORS = [
  '#4fd1c5', '#f6ad55', '#9f7aea', '#fc8181', '#63b3ed',
  '#68d391', '#f687b3', '#f6e05e', '#90cdf4', '#b794f4',
];

export function colorForId(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** 生成一个卡通探险家模型 */
export function createAvatar(color, name, isSelf = false) {
  const g = new THREE.Group();
  const m = (c, opts = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...opts });

  // 身体
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 0.9, 6, 12), m(color));
  body.position.y = 1.15; body.castShadow = true;
  g.add(body);

  // 头
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), m('#ffe0bd'));
  head.position.y = 2.35; head.castShadow = true;
  g.add(head);

  // 眼睛（面向 -Z 为前方）
  const eyeMat = m('#1a202c');
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
  eyeL.position.set(-0.22, 2.42, -0.55);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.22;
  g.add(eyeL, eyeR);

  // 帽子（探险家标志）
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.3, 16), m(isSelf ? '#2c7a7b' : '#2d3748'));
  cap.position.y = 2.85; cap.castShadow = true;
  g.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.55), m(isSelf ? '#2c7a7b' : '#2d3748'));
  brim.position.set(0, 2.72, -0.45);
  g.add(brim);

  // 背包（实验器材包）
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 0.5), m('#805ad5', { emissive: '#805ad5', emissiveIntensity: 0.15 }));
  pack.position.set(0, 1.3, 0.6); pack.castShadow = true;
  g.add(pack);
  const packGlow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.06), m('#4fd1c5', { emissive: '#4fd1c5', emissiveIntensity: 1 }));
  packGlow.position.set(0, 1.45, 0.87);
  g.add(packGlow);

  // 脚
  const footGeo = new THREE.BoxGeometry(0.32, 0.35, 0.5);
  const footMat = m('#2d3748');
  const footL = new THREE.Mesh(footGeo, footMat); footL.position.set(-0.3, 0.2, 0);
  const footR = new THREE.Mesh(footGeo, footMat); footR.position.set(0.3, 0.2, 0);
  footL.castShadow = footR.castShadow = true;
  g.add(footL, footR);

  // 名字标签
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(10,20,40,0.8)';
  ctx.beginPath(); ctx.roundRect(4, 8, 248, 48, 14); ctx.fill();
  ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = isSelf ? '#4fd1c5' : '#ffffff';
  ctx.fillText(name.slice(0, 10), 128, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  tag.position.y = 3.7; tag.scale.set(4, 1, 1);
  g.add(tag);

  // 自玩家脚下光圈
  if (isSelf) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.05, 32),
      new THREE.MeshBasicMaterial({ color: '#4fd1c5', transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
    g.add(ring);
  }

  g.userData = { feet: [footL, footR], body, head, walkPhase: 0 };
  return g;
}

/** 本地玩家移动（相对相机朝向） */
export function updateLocalAvatar(avatar, dt, keys, camYaw) {
  let mx = 0, mz = 0;
  if (keys.has('w')) mz -= 1;  // 前进
  if (keys.has('s')) mz += 1;  // 后退
  if (keys.has('a')) mx -= 1;
  if (keys.has('d')) mx += 1;
  const moving = mx !== 0 || mz !== 0;

  if (moving) {
    const len = Math.hypot(mx, mz);
    mx /= len; mz /= len;
    // 相机 yaw：相机在 target + (sin(yaw), cos(yaw)) 方向，前进方向为 -(sin,cos)
    const dx = mx * Math.cos(camYaw) - mz * Math.sin(camYaw);
    const dz = -mx * Math.sin(camYaw) - mz * Math.cos(camYaw);
    const speed = 11;
    avatar.position.x += dx * speed * dt;
    avatar.position.z += dz * speed * dt;
    // 限制在小镇范围
    const r = Math.hypot(avatar.position.x, avatar.position.z);
    if (r > 120) {
      avatar.position.x *= 120 / r;
      avatar.position.z *= 120 / r;
    }
    // 朝向移动方向
    const targetRot = Math.atan2(dx, dz);
    avatar.rotation.y = lerpAngle(avatar.rotation.y, targetRot + Math.PI, 1 - Math.pow(0.0001, dt));
  }

  // 走路动画
  const ud = avatar.userData;
  if (moving) ud.walkPhase += dt * 11;
  const swing = moving ? Math.sin(ud.walkPhase) * 0.35 : 0;
  ud.feet[0].position.z = swing;
  ud.feet[1].position.z = -swing;
  ud.body.position.y = 1.15 + (moving ? Math.abs(Math.sin(ud.walkPhase)) * 0.06 : Math.sin(performance.now() * 0.002) * 0.03);

  return { moving, rot: avatar.rotation.y };
}

/** 平滑同步远程玩家 */
export function updateRemoteAvatar(avatar, target, dt) {
  const k = 1 - Math.pow(0.0005, dt);
  avatar.position.x += (target.x - avatar.position.x) * k;
  avatar.position.z += (target.z - avatar.position.z) * k;
  avatar.rotation.y = lerpAngle(avatar.rotation.y, target.rot || 0, k);
  const ud = avatar.userData;
  const moving = Math.hypot(target.x - avatar.position.x, target.z - avatar.position.z) > 0.05;
  if (moving) {
    ud.walkPhase += dt * 10;
    const swing = Math.sin(ud.walkPhase) * 0.3;
    ud.feet[0].position.z = swing;
    ud.feet[1].position.z = -swing;
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
