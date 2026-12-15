/**
 * 自定义 GLSL 着色器集合
 * 1. 水面（Gerstner 波 + Fresnel）  2. 传送门（FBM 漩涡）
 * 3. 天空（渐变 + 流动云层）        4. 全息投影（扫描线 + 边缘光）
 * 5. 粒子轨迹（加法发光）          6. 卡通光照（阶梯漫反射 + 描边）
 */
import * as THREE from 'three';

/** 所有需要逐帧更新时间的材质 */
export const timedMaterials = [];

function track(mat) {
  timedMaterials.push(mat);
  return mat;
}

/** 通用的噪声 GLSL 片段（simplex 2D / value noise） */
const NOISE_GLSL = /* glsl */`
  vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                       -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v -   i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod(i, 289.0);
    vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0))
           + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * snoise(p); p *= 2.02; a *= 0.5; }
    return v;
  }
`;

/* ==================== 1. 水面着色器 ==================== */
export function createWaterShader(colorA = '#1a5f7a', colorB = '#4fd1c5') {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uSun: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 pos = position;
        // Gerstner 风格叠加波
        float w1 = sin(pos.x * 0.45 + uTime * 1.1) * 0.28;
        float w2 = sin(pos.y * 0.6 + uTime * 1.4) * 0.18;
        float w3 = sin((pos.x + pos.y) * 0.3 - uTime * 0.7) * 0.12;
        float wave = w1 + w2 + w3;
        pos.z += wave;
        vWave = wave;
        vec4 world = modelMatrix * vec4(pos, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uSun;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vWave;
      ${NOISE_GLSL}
      void main() {
        // 深度渐变
        float depth = smoothstep(-0.4, 0.5, vWave);
        vec3 col = mix(uColorA, uColorB, depth);
        // 细碎波纹高光
        float ripple = fbm(vWorld.xz * 0.35 + vec2(uTime * 0.15, uTime * 0.1));
        col += ripple * 0.12 * uColorB;
        // Fresnel 边缘反射
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(viewDir, vec3(0.0,1.0,0.0)), 0.0), 3.0);
        col += fres * vec3(0.2, 0.32, 0.42);
        // 镜面高光
        vec3 halfV = normalize(viewDir + uSun);
        float spec = pow(max(dot(vec3(0.0,1.0,0.0), halfV), 0.0), 60.0);
        col += spec * vec3(1.0, 0.95, 0.8) * 0.25;
        gl_FragColor = vec4(col, 0.86);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
  return track(mat);
}

/* ==================== 2. 传送门着色器 ==================== */
export function createPortalShader(color = '#9f7aea', intensity = 1.0) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        // 极坐标漩涡
        float swirl = fbm(vec2(ang * 1.5 + uTime * 0.8, r * 4.0 - uTime * 1.6));
        float rings = sin(r * 18.0 - uTime * 4.0 + swirl * 4.0) * 0.5 + 0.5;
        float core = smoothstep(0.5, 0.0, r);
        vec3 col = uColor * (0.5 + rings * 0.7 + core * 1.2);
        // 边缘辉光
        float edge = smoothstep(0.75, 1.0, r);
        col += edge * uColor * 2.0;
        float alpha = (1.0 - smoothstep(0.85, 1.0, r)) * (0.7 + core * 0.3);
        gl_FragColor = vec4(col * uIntensity, alpha * uIntensity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return track(mat);
}

/* ==================== 3. 天空着色器 ==================== */
export function createSkyShader(top = '#1b3a6b', bottom = '#f6ad55') {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(top) },
      uBottom: { value: new THREE.Color(bottom) },
    },
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uBottom;
      varying vec3 vWorld;
      ${NOISE_GLSL}
      void main() {
        vec3 dir = normalize(vWorld);
        float h = dir.y * 0.5 + 0.5;
        vec3 col = mix(uBottom, uTop, smoothstep(0.0, 0.75, h));
        // 流动云层
        vec2 uv = dir.xz / max(dir.y + 0.35, 0.15);
        float cloud = fbm(uv * 0.6 + vec2(uTime * 0.012, uTime * 0.008));
        cloud = smoothstep(0.15, 0.75, cloud) * smoothstep(0.0, 0.4, dir.y);
        col = mix(col, vec3(1.0), cloud * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  return track(mat);
}

/* ==================== 4. 全息投影着色器 ==================== */
export function createHologramShader(color = '#4fd1c5') {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - abs(dot(viewDir, vNormal)), 2.0);
        // 扫描线
        float scan = sin(vWorld.y * 30.0 - uTime * 5.0) * 0.5 + 0.5;
        scan = pow(scan, 6.0);
        // 闪烁
        float flicker = 0.85 + 0.15 * sin(uTime * 18.0);
        vec3 col = uColor * (fres * 2.0 + scan * 0.6 + 0.25) * flicker;
        float alpha = clamp(fres * 1.2 + scan * 0.25 + 0.18, 0.0, 0.9);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return track(mat);
}

/* ==================== 5. 粒子轨迹着色器 ==================== */
export function createParticleShader(color = '#f6ad55') {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: /* glsl */`
      attribute float aLife;
      attribute float aSize;
      varying float vLife;
      void main() {
        vLife = aLife;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (1.0 + aLife) * (200.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      varying float vLife;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.0);
        gl_FragColor = vec4(uColor * (0.6 + vLife), glow * vLife);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return track(mat);
}

/* ==================== 6. 卡通光照着色器 ==================== */
export function createToonShader(color = '#4fd1c5') {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uLightDir: { value: new THREE.Vector3(0.6, 1.0, 0.4).normalize() },
    },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uLightDir;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main() {
        float ndl = dot(normalize(vNormal), normalize(uLightDir));
        // 阶梯漫反射（3 档）
        float steps = ndl > 0.6 ? 1.0 : (ndl > 0.15 ? 0.7 : 0.4);
        vec3 col = uColor * steps;
        // 边缘描边光
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - max(dot(viewDir, normalize(vNormal)), 0.0), 3.0);
        col += rim * uColor * 0.5;
        // 呼吸脉动
        col *= 0.9 + 0.1 * sin(uTime * 2.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return track(mat);
}

/** 每帧更新所有着色器时间 */
export function updateShaders(time) {
  for (const mat of timedMaterials) {
    if (mat.uniforms?.uTime) mat.uniforms.uTime.value = time;
  }
}
