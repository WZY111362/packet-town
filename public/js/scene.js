/**
 * 场景 / 相机 / 光照 / 渲染器
 * 第三人称跟随相机：右键拖拽旋转，滚轮缩放
 */
import * as THREE from 'three';
import { createSkyShader } from './shaders.js';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#a8c8e0', 0.0075);

  const camera = new THREE.PerspectiveCamera(
    55, window.innerWidth / window.innerHeight, 0.1, 1200
  );
  camera.position.set(0, 18, 26);

  // 天空穹顶（着色器）
  const skyMat = createSkyShader('#22407a', '#f2b371');
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), skyMat);
  scene.add(sky);

  // 光照
  const hemi = new THREE.HemisphereLight('#cfeaff', '#4a6a5a', 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff2d6', 1.6);
  sun.position.set(40, 80, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 260;
  sun.shadow.camera.left = -90;
  sun.shadow.camera.right = 90;
  sun.shadow.camera.top = 90;
  sun.shadow.camera.bottom = -90;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // 补充环境定向光
  const fill = new THREE.DirectionalLight('#8fb8ff', 0.35);
  fill.position.set(-30, 40, -20);
  scene.add(fill);

  /* ---------- 相机控制 ---------- */
  const cam = {
    yaw: Math.PI * 0.15,
    pitch: 0.55,   // 弧度，俯角
    dist: 22,
    target: new THREE.Vector3(0, 1.5, 0),
    dragging: false,
    lastX: 0, lastY: 0,
  };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) {
      cam.dragging = true;
      cam.lastX = e.clientX; cam.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cam.dragging) return;
    const dx = e.clientX - cam.lastX;
    const dy = e.clientY - cam.lastY;
    cam.lastX = e.clientX; cam.lastY = e.clientY;
    cam.yaw -= dx * 0.006;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.004, 0.15, 1.35);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.button === 2) cam.dragging = false;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * 0.02, 10, 45);
  }, { passive: false });

  function updateCamera(dt, targetPos) {
    if (targetPos) {
      cam.target.lerp(new THREE.Vector3(targetPos.x, targetPos.y + 1.5, targetPos.z), 1 - Math.pow(0.001, dt));
    }
    const cp = Math.cos(cam.pitch);
    camera.position.set(
      cam.target.x + Math.sin(cam.yaw) * cp * cam.dist,
      cam.target.y + Math.sin(cam.pitch) * cam.dist,
      cam.target.z + Math.cos(cam.yaw) * cp * cam.dist
    );
    camera.lookAt(cam.target);
    sky.position.copy(camera.position);
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, updateCamera, cam };
}
