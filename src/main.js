/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh — The Last Christmas Star (3D ASCII Experience)
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createAsciiAtlasTexture, GLYPH_INDEX } from './asciiAtlas.js';
import { generateTreeData } from './treeGenerator.js';
import {
  createFoliageMaterial,
  createTrunkMaterial,
  createOrnamentClusterMaterial,
  createGiftBoxMaterial,
  createTreeBaseMaterial,
  createStarClusterMaterial,
  createFairyLightMaterial,
  createAwakeningCascadeMaterial,
  createInteractiveSnowMaterial,
} from './shaders/treeShaders.js';
import {
  createSkyMaterial,
  createStarfieldMaterial,
  createGroundAsciiMaterial,
} from './shaders/environmentShaders.js';
import { CinematicAudioEngine } from './audioEngine.js';
import { CinematicDirector } from './cinematicDirector.js';
import { initWatermarkProtection } from './watermark.js';

function detectDeviceTier(renderer) {
  const isNarrow = window.innerWidth < 768;
  const isTouch = navigator.maxTouchPoints > 0;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;

  let gpuName = '';
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      gpuName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    }
  } catch {
    // Restricted debug extension
  }

  if (gpuName.includes('swiftshader') || gpuName.includes('llvmpipe') || cores <= 2 || memory <= 2) {
    return 'low';
  }
  if (isNarrow || (isTouch && window.innerWidth < 1024) || cores <= 4 || memory <= 4) {
    return 'medium';
  }
  return 'high';
}

function sanitizeText(raw, maxLen = 40) {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const TOKEN_TEXT_ENCODER = new TextEncoder();
const TOKEN_TEXT_DECODER = new TextDecoder();

function nextKeystreamByte(state) {
  const s = (Math.imul(state ^ (state >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
  return { state: s, byte: (s >>> 16) & 0xff };
}

function encodeGreetingToken(name, note) {
  const plainBytes = TOKEN_TEXT_ENCODER.encode(JSON.stringify([name, note]));
  const salt = new Uint8Array(2);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(salt);
  } else {
    salt[0] = Math.floor(Math.random() * 256);
    salt[1] = Math.floor(Math.random() * 256);
  }

  let state = (0x811c9dc5 ^ (salt[0] << 16) ^ (salt[1] << 8) ^ 0x4b6a5368) >>> 0;
  const out = new Uint8Array(2 + plainBytes.length + 1);
  out[0] = salt[0];
  out[1] = salt[1];

  let checksum = 0x5a;
  for (let i = 0; i < plainBytes.length; i++) {
    checksum = (checksum + plainBytes[i] * (i + 1)) & 0xff;
    const step = nextKeystreamByte(state);
    state = step.state;
    out[2 + i] = plainBytes[i] ^ step.byte;
  }
  const chkStep = nextKeystreamByte(state);
  out[2 + plainBytes.length] = checksum ^ chkStep.byte;

  let bin = '';
  for (let i = 0; i < out.length; i++) {
    bin += String.fromCharCode(out[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeGreetingToken(token) {
  if (!token || typeof token !== 'string' || !/^[A-Za-z0-9_-]{4,320}$/.test(token)) {
    return { name: '', note: '' };
  }
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const bin = atob(padded);
    if (bin.length < 4) return { name: '', note: '' };
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }

    let state = (0x811c9dc5 ^ (bytes[0] << 16) ^ (bytes[1] << 8) ^ 0x4b6a5368) >>> 0;
    const plainLen = bytes.length - 3;
    const plain = new Uint8Array(plainLen);
    let checksum = 0x5a;
    for (let i = 0; i < plainLen; i++) {
      const step = nextKeystreamByte(state);
      state = step.state;
      plain[i] = bytes[2 + i] ^ step.byte;
      checksum = (checksum + plain[i] * (i + 1)) & 0xff;
    }
    const chkStep = nextKeystreamByte(state);
    if ((bytes[bytes.length - 1] ^ chkStep.byte) !== checksum) {
      return { name: '', note: '' };
    }

    const parsed = JSON.parse(TOKEN_TEXT_DECODER.decode(plain));
    if (!Array.isArray(parsed)) return { name: '', note: '' };
    return {
      name: sanitizeText(parsed[0], 32),
      note: sanitizeText(parsed[1], 64),
    };
  } catch {
    return { name: '', note: '' };
  }
}

const CHRISTMAS_WISHES = [
  (n) => `May the quiet magic of this winter night wrap your days in warmth, ${n}, and fill every corner of your year with joy.`,
  (n) => `Wishing you starlit evenings, warm laughter, and moments worth treasuring forever, ${n}.`,
  (n) => `No matter how bright the season shines, ${n}, may the warmest light always be the love waiting inside your home.`,
  (n) => `Here's to peaceful mornings, glowing memories, and every small wonder finding its way to you, ${n}.`,
  (n) => `May your heart stay light, your days stay bright, and a little Christmas magic follow you all year long, ${n}.`,
  (n) => `Sending you the warmest wishes under the winter stars, ${n} — may this season bring peace and quiet happiness.`,
  (n) => `From twinkling branches to snowy skies, may every spark of tonight's magic stay with you, ${n}.`,
  (n) => `Wishing you comfort, hope, and joyful surprises around every corner of the coming year, ${n}.`,
];

const GIFT_CLUE_MESSAGES = [
  'Not this one — try another ribbon beneath the boughs!',
  'This one is wrapped for the reindeer — keep searching!',
  'Getting warmer! Check another gift under the tree.',
  'Close, but yours is still waiting under the emerald branches!',
];

function buildInstancedCloud(positions, normals, meta, count, material, hasNormal = true) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const instGeom = new THREE.InstancedBufferGeometry();
  instGeom.index = quad.index;
  instGeom.attributes.position = quad.attributes.position;
  instGeom.attributes.uv = quad.attributes.uv;

  instGeom.setAttribute('aOffset', new THREE.InstancedBufferAttribute(positions, 3));
  if (hasNormal && normals) {
    instGeom.setAttribute('aNormal', new THREE.InstancedBufferAttribute(normals, 3));
  }
  instGeom.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
  instGeom.instanceCount = count;

  const mesh = new THREE.Mesh(instGeom, material);
  mesh.frustumCulled = false;
  quad.dispose();
  return mesh;
}

function buildFairyLights(lights, material) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const instGeom = new THREE.InstancedBufferGeometry();
  instGeom.index = quad.index;
  instGeom.attributes.position = quad.attributes.position;
  instGeom.attributes.uv = quad.attributes.uv;

  const offsets = new Float32Array(lights.length * 3);
  const params = new Float32Array(lights.length * 4);
  const glyphs = new Float32Array(lights.length);

  lights.forEach((l, i) => {
    offsets[i * 3 + 0] = l.x;
    offsets[i * 3 + 1] = l.y;
    offsets[i * 3 + 2] = l.z;

    params[i * 4 + 0] = l.phase;
    params[i * 4 + 1] = l.speed;
    params[i * 4 + 2] = l.warmth;
    params[i * 4 + 3] = l.size;
    glyphs[i] = l.glyphIdx;
  });

  instGeom.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  instGeom.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
  instGeom.setAttribute('aGlyphIdx', new THREE.InstancedBufferAttribute(glyphs, 1));
  instGeom.instanceCount = lights.length;

  const mesh = new THREE.Mesh(instGeom, material);
  mesh.frustumCulled = false;
  quad.dispose();
  return mesh;
}

function buildAwakeningCascade(atlasTexture, count = 820) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const instGeom = new THREE.InstancedBufferGeometry();
  instGeom.index = quad.index;
  instGeom.attributes.position = quad.attributes.position;
  instGeom.attributes.uv = quad.attributes.uv;

  const seeds = new Float32Array(count * 3);
  const glyphs = [GLYPH_INDEX.ASTERISK, GLYPH_INDEX.PLUS, GLYPH_INDEX.DOT];
  for (let i = 0; i < count; i++) {
    seeds[i * 3 + 0] = Math.random();
    seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
    seeds[i * 3 + 2] = glyphs[i % glyphs.length];
  }

  instGeom.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 3));
  instGeom.instanceCount = count;

  const material = createAwakeningCascadeMaterial(atlasTexture);
  const mesh = new THREE.Mesh(instGeom, material);
  mesh.frustumCulled = false;
  quad.dispose();
  return { mesh, material };
}

function buildAsciiStarfield(atlasTexture, count) {
  const positions = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);
  const starGlyphs = [
    GLYPH_INDEX.DOT,
    GLYPH_INDEX.DOT,
    GLYPH_INDEX.COMMA,
    GLYPH_INDEX.APOS,
    GLYPH_INDEX.PLUS,
    GLYPH_INDEX.ASTERISK,
  ];

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.06 + v * 0.94);
    const r = 38 + Math.random() * 18;

    positions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const glyph = starGlyphs[Math.floor(Math.random() * starGlyphs.length)];
    const brightness = 0.34 + Math.pow(Math.random(), 1.7) * 0.66;
    meta[i * 4 + 0] = glyph;
    meta[i * 4 + 1] = brightness;
    meta[i * 4 + 2] = Math.random() * Math.PI * 2;
    meta[i * 4 + 3] = glyph === GLYPH_INDEX.ASTERISK || glyph === GLYPH_INDEX.PLUS ? 0.34 : 0.25;
  }

  const mat = createStarfieldMaterial(atlasTexture);
  return {
    mesh: buildInstancedCloud(positions, null, meta, count, mat, false),
    material: mat,
  };
}

function createInteractiveSnowSystem(atlasTexture, count) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const instGeom = new THREE.InstancedBufferGeometry();
  instGeom.index = quad.index;
  instGeom.attributes.position = quad.attributes.position;
  instGeom.attributes.uv = quad.attributes.uv;

  const offsets = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);

  const offsetAttr = new THREE.InstancedBufferAttribute(offsets, 3);
  offsetAttr.setUsage(THREE.DynamicDrawUsage);
  const metaAttr = new THREE.InstancedBufferAttribute(meta, 4);
  metaAttr.setUsage(THREE.DynamicDrawUsage);

  instGeom.setAttribute('aOffset', offsetAttr);
  instGeom.setAttribute('aMeta', metaAttr);
  instGeom.instanceCount = count;

  const snowGlyphs = [
    GLYPH_INDEX.ASTERISK,
    GLYPH_INDEX.ASTERISK,
    GLYPH_INDEX.PLUS,
    GLYPH_INDEX.DOT,
    GLYPH_INDEX.COMMA,
    GLYPH_INDEX.APOS,
  ];

  const basePos = new Float32Array(count * 3);
  const disp = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  const swayAmp = new Float32Array(count);
  const phase = new Float32Array(count);
  const baseAlpha = new Float32Array(count);
  const sparkle = new Float32Array(count);

  const fallSpan = 14.5;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.6 + Math.pow(Math.random(), 0.65) * 12.5;
    basePos[i * 3 + 0] = Math.cos(angle) * radius;
    basePos[i * 3 + 1] = Math.random() * fallSpan - 0.5;
    basePos[i * 3 + 2] = Math.sin(angle) * radius;

    speed[i] = 0.45 + Math.random() * 0.72;
    swayAmp[i] = 0.16 + Math.random() * 0.34;
    phase[i] = Math.random() * Math.PI * 2;

    const glyph = snowGlyphs[Math.floor(Math.random() * snowGlyphs.length)];
    const isStar = glyph === GLYPH_INDEX.ASTERISK || glyph === GLYPH_INDEX.PLUS;
    meta[i * 4 + 0] = glyph;
    meta[i * 4 + 1] = isStar ? 0.11 + Math.random() * 0.065 : 0.085 + Math.random() * 0.05;
    baseAlpha[i] = 0.52 + Math.random() * 0.44;
    meta[i * 4 + 2] = baseAlpha[i];
    meta[i * 4 + 3] = 0;
  }

  const material = createInteractiveSnowMaterial(atlasTexture);
  const mesh = new THREE.Mesh(instGeom, material);
  mesh.frustumCulled = false;
  quad.dispose();

  const gusts = [];
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(99, 99);
  const pointerVel = new THREE.Vector2(0, 0);
  let pointerActive = false;

  const clientToNdc = (clientX, clientY, domElement) => {
    const rect = domElement?.getBoundingClientRect?.();
    const w = rect && rect.width > 0 ? rect.width : window.innerWidth;
    const h = rect && rect.height > 0 ? rect.height : window.innerHeight;
    const left = rect ? rect.left : 0;
    const top = rect ? rect.top : 0;
    return {
      x: ((clientX - left) / w) * 2 - 1,
      y: -((clientY - top) / h) * 2 + 1,
    };
  };

  const updatePointer = (clientX, clientY, domElement) => {
    const { x: nx, y: ny } = clientToNdc(clientX, clientY, domElement);
    if (pointerActive) {
      pointerVel.set(nx - pointerNdc.x, ny - pointerNdc.y);
    }
    pointerNdc.set(nx, ny);
    pointerActive = true;
  };

  const triggerGust = (clientX, clientY, camera, target, domElement) => {
    const { x: nx, y: ny } = clientToNdc(clientX, clientY, domElement);
    raycaster.setFromCamera({ x: nx, y: ny }, camera);
    const depthDist = camera.position.distanceTo(target);
    const hitPoint = raycaster.ray.origin
      .clone()
      .addScaledVector(raycaster.ray.direction, depthDist * 0.85);
    gusts.push({
      point: hitPoint,
      age: 0,
      maxAge: 1.25,
    });
    if (gusts.length > 5) gusts.shift();
  };

  const triggerBurstAtWorld = (worldPos) => {
    gusts.push({
      point: worldPos.clone(),
      age: 0,
      maxAge: 1.4,
    });
    if (gusts.length > 5) gusts.shift();
  };

  const update = (dt, elapsed, camera) => {
    const damping = Math.exp(-3.2 * dt);
    const spring = 1.65;

    let rayOx = 0;
    let rayOy = 0;
    let rayOz = 0;
    let rayDx = 0;
    let rayDy = 0;
    let rayDz = 1;

    if (pointerActive) {
      raycaster.setFromCamera(pointerNdc, camera);
      rayOx = raycaster.ray.origin.x;
      rayOy = raycaster.ray.origin.y;
      rayOz = raycaster.ray.origin.z;
      rayDx = raycaster.ray.direction.x;
      rayDy = raycaster.ray.direction.y;
      rayDz = raycaster.ray.direction.z;
    }

    const windSpeedFactor = Math.min(2.6, Math.hypot(pointerVel.x, pointerVel.y) * 28.0);

    for (let g = gusts.length - 1; g >= 0; g--) {
      gusts[g].age += dt;
      if (gusts[g].age >= gusts[g].maxAge) {
        gusts.splice(g, 1);
      }
    }

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;

      basePos[i3 + 1] -= speed[i] * dt;
      if (basePos[i3 + 1] < -0.5) {
        basePos[i3 + 1] += fallSpan;
      }

      const sway = elapsed * (0.45 + speed[i] * 0.25) + phase[i];
      const natX = basePos[i3 + 0] + Math.sin(sway) * swayAmp[i];
      const natY = basePos[i3 + 1];
      const natZ = basePos[i3 + 2] + Math.cos(sway * 0.83 + 1.2) * swayAmp[i];

      const wx = natX + disp[i3 + 0];
      const wy = natY + disp[i3 + 1];
      const wz = natZ + disp[i3 + 2];

      if (pointerActive) {
        const px = wx - rayOx;
        const py = wy - rayOy;
        const pz = wz - rayOz;
        const t = Math.max(2.0, Math.min(26.0, px * rayDx + py * rayDy + pz * rayDz));
        const cx = rayOx + rayDx * t;
        const cy = rayOy + rayDy * t;
        const cz = rayOz + rayDz * t;

        const rx = wx - cx;
        const ry = wy - cy;
        const rz = wz - cz;
        const distSq = rx * rx + ry * ry + rz * rz;
        const hoverRadius = 2.45;
        if (distSq < hoverRadius * hoverRadius && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const falloff = 1.0 - dist / hoverRadius;
          const force = falloff * (2.6 + windSpeedFactor * 4.5) * dt;
          const invD = 1.0 / dist;
          vel[i3 + 0] += (rx * invD * 0.85 - rz * invD * 0.55) * force;
          vel[i3 + 1] += (ry * invD * 0.65 + 0.35) * force;
          vel[i3 + 2] += (rz * invD * 0.85 + rx * invD * 0.55) * force;
          sparkle[i] = Math.min(1.0, sparkle[i] + falloff * 0.38);
        }
      }

      for (let g = 0; g < gusts.length; g++) {
        const gust = gusts[g];
        const progress = gust.age / gust.maxAge;
        const waveR = 0.4 + progress * 4.6;
        const gx = wx - gust.point.x;
        const gy = wy - gust.point.y;
        const gz = wz - gust.point.z;
        const distSq = gx * gx + gy * gy + gz * gz;
        if (distSq < 28.0 && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const shell = Math.exp(-Math.pow((dist - waveR) * 1.1, 2.0));
          const env = (1.0 - progress) * shell;
          if (env > 0.02) {
            const invD = 1.0 / dist;
            const impulse = env * 18.0 * dt;
            vel[i3 + 0] += (gx * invD - gz * invD * 0.5) * impulse;
            vel[i3 + 1] += (gy * invD + 0.48) * impulse;
            vel[i3 + 2] += (gz * invD + gx * invD * 0.5) * impulse;
            sparkle[i] = Math.min(1.0, sparkle[i] + env * 0.88);
          }
        }
      }

      vel[i3 + 0] = (vel[i3 + 0] - disp[i3 + 0] * spring * dt) * damping;
      vel[i3 + 1] = (vel[i3 + 1] - disp[i3 + 1] * spring * dt) * damping;
      vel[i3 + 2] = (vel[i3 + 2] - disp[i3 + 2] * spring * dt) * damping;

      disp[i3 + 0] += vel[i3 + 0] * dt;
      disp[i3 + 1] += vel[i3 + 1] * dt;
      disp[i3 + 2] += vel[i3 + 2] * dt;

      const yFade =
        Math.min(1.0, Math.max(0.0, (natY + 0.4) / 1.4)) *
        Math.min(1.0, Math.max(0.0, (14.0 - natY) / 2.2));

      sparkle[i] = Math.max(0.0, sparkle[i] - dt * 1.1);

      offsets[i3 + 0] = natX + disp[i3 + 0];
      offsets[i3 + 1] = natY + disp[i3 + 1];
      offsets[i3 + 2] = natZ + disp[i3 + 2];
      meta[i4 + 2] = baseAlpha[i] * yFade;
      meta[i4 + 3] = sparkle[i];
    }

    pointerVel.multiplyScalar(0.75);
    offsetAttr.needsUpdate = true;
    metaAttr.needsUpdate = true;
  };

  return {
    mesh,
    material,
    update,
    updatePointer,
    triggerGust,
    triggerBurstAtWorld,
    clearPointer: () => {
      pointerActive = false;
    },
  };
}

function initScene() {
  const disposeWatermark = initWatermarkProtection();

  const canvas = document.getElementById('scene-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });

  const quality = detectDeviceTier(renderer);
  const maxDpr = quality === 'high' ? 2.0 : quality === 'medium' ? 1.75 : 1.35;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x020611, 0.018);

  const camera = new THREE.PerspectiveCamera(
    40,
    window.innerWidth / window.innerHeight,
    0.1,
    120
  );

  const defaultTarget = new THREE.Vector3(0, 4.42, 0);
  const computeCameraZ = () => {
    const aspect = window.innerWidth / window.innerHeight;
    if (aspect < 0.72) return 19.8;
    if (aspect < 1.0) return 18.0 / Math.max(0.68, aspect * 0.96);
    return 18.6;
  };
  camera.position.set(0, 5.2, 13.2);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 6.8, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.enablePan = false;
  controls.minDistance = 6.5;
  controls.maxDistance = 28.0;
  controls.minPolarAngle = Math.PI * 0.16;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.enabled = false;
  controls.update();

  // Selective HDR Bloom Post-Processing on High/Medium GPUs (zero-overhead direct fallback on Low)
  let composer = null;
  let bloomPass = null;
  let renderTarget = null;
  if (quality !== 'low') {
    const maxSamples = renderer.capabilities.maxSamples || 4;
    renderTarget = new THREE.WebGLRenderTarget(
      window.innerWidth,
      window.innerHeight,
      {
        type: THREE.HalfFloatType,
        samples: quality === 'high' ? Math.min(4, maxSamples) : 0,
      }
    );
    composer = new EffectComposer(renderer, renderTarget);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.42, // strength: balanced medium-level glow and bloom
      0.48, // radius
      0.90  // threshold: keeps emerald ASCII sharp while blooming star, fairy lights, ribbons & sweep
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

  // Midnight Sky Dome
  const skyMat = createSkyMaterial();
  skyMat.uniforms.uSkyBrightness.value = 0.35;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(65, 24, 18), skyMat));

  // Pure 32-glyph ASCII Atlas
  const atlasTexture = createAsciiAtlasTexture(renderer.capabilities.getMaxAnisotropy());

  // Pure ASCII Starfield
  const starCount = quality === 'high' ? 900 : quality === 'medium' ? 620 : 400;
  const starfield = buildAsciiStarfield(atlasTexture, starCount);
  starfield.material.uniforms.uStarFieldAlpha.value = 0.45;
  scene.add(starfield.mesh);

  // Tree Data
  const treeData = generateTreeData(quality);

  // Ground Snow Contours
  const groundMat = createGroundAsciiMaterial(atlasTexture);
  groundMat.uniforms.uGroundReveal.value = 0.0;
  scene.add(
    buildInstancedCloud(
      treeData.groundCloud.positions,
      null,
      treeData.groundCloud.meta,
      treeData.groundCloud.count,
      groundMat,
      false
    )
  );

  // Awakening Stardust Cascade (Scene 3)
  const cascade = buildAwakeningCascade(atlasTexture, quality === 'low' ? 420 : 780);
  scene.add(cascade.mesh);

  // Rotating Tree Group (preserved & progressively constructed in Scene 4)
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  const trunkMat = createTrunkMaterial(atlasTexture);
  trunkMat.uniforms.uCreation.value = 0.0;
  treeGroup.add(
    buildInstancedCloud(
      treeData.trunk.positions,
      treeData.trunk.normals,
      treeData.trunk.meta,
      treeData.trunk.count,
      trunkMat,
      true
    )
  );

  const foliageMat = createFoliageMaterial(atlasTexture);
  foliageMat.uniforms.uStarPos.value.set(0, treeData.apexStarY, 0);
  foliageMat.uniforms.uCreation.value = 0.0;
  treeGroup.add(
    buildInstancedCloud(
      treeData.foliage.positions,
      treeData.foliage.normals,
      treeData.foliage.meta,
      treeData.foliage.count,
      foliageMat,
      true
    )
  );

  const ornamentMat = createOrnamentClusterMaterial(atlasTexture);
  ornamentMat.uniforms.uCreation.value = 0.0;
  treeGroup.add(
    buildInstancedCloud(
      treeData.ornamentCloud.positions,
      treeData.ornamentCloud.normals,
      treeData.ornamentCloud.meta,
      treeData.ornamentCloud.count,
      ornamentMat,
      true
    )
  );

  const giftMat = createGiftBoxMaterial(atlasTexture);
  giftMat.uniforms.uCreation.value = 0.0;
  const giftMesh = buildInstancedCloud(
    treeData.giftCloud.positions,
    treeData.giftCloud.normals,
    treeData.giftCloud.meta,
    treeData.giftCloud.count,
    giftMat,
    true
  );
  giftMesh.geometry.setAttribute(
    'aBoxId',
    new THREE.InstancedBufferAttribute(treeData.giftCloud.boxIds, 1)
  );
  treeGroup.add(giftMesh);

  // Sculpted 3D ASCII Tree Stand & Snow Mound Base
  const baseMat = createTreeBaseMaterial(atlasTexture);
  baseMat.uniforms.uCreation.value = 0.0;
  treeGroup.add(
    buildInstancedCloud(
      treeData.baseCloud.positions,
      treeData.baseCloud.normals,
      treeData.baseCloud.meta,
      treeData.baseCloud.count,
      baseMat,
      true
    )
  );

  const fairyMat = createFairyLightMaterial(atlasTexture);
  fairyMat.uniforms.uLightsProgress.value = 0.0;
  treeGroup.add(buildFairyLights(treeData.fairyLights, fairyMat));

  // Pure ASCII 3D Starburst at Apex
  const starGroup = new THREE.Group();
  starGroup.position.set(0, treeData.apexStarY, 0);
  treeGroup.add(starGroup);

  const starMat = createStarClusterMaterial(atlasTexture);
  starMat.uniforms.uStarAwaken.value = 0.0;
  starGroup.add(
    buildInstancedCloud(
      treeData.starCloud.positions,
      null,
      treeData.starCloud.meta,
      treeData.starCloud.count,
      starMat,
      false
    )
  );

  // Interactive Snowfall
  const snowCount = quality === 'high' ? 1050 : quality === 'medium' ? 720 : 460;
  const snow = createInteractiveSnowSystem(atlasTexture, snowCount);
  snow.material.uniforms.uSnowIntensity.value = 0.35;
  scene.add(snow.mesh);

  const directorMaterials = {
    skyMat,
    starfieldMat: starfield.material,
    snowMat: snow.material,
    starMat,
    cascadeMat: cascade.material,
    foliageMat,
    trunkMat,
    ornamentMat,
    giftMat,
    baseMat,
    fairyMat,
    groundMat,
  };

  // Gift Box Raycasting & Personalized Greeting Hunt
  const giftRaycaster = new THREE.Raycaster();
  const invTreeMatrix = new THREE.Matrix4();
  const localRay = new THREE.Ray();
  const giftHuntHint = document.getElementById('gift-hunt-hint');
  const giftToast = document.getElementById('gift-toast');
  const giftCardModal = document.getElementById('gift-card-modal');
  const giftCardHeading = document.getElementById('gift-card-heading');
  const giftCardMessage = document.getElementById('gift-card-message');
  const giftCardCustom = document.getElementById('gift-card-custom');
  const btnCloseGift = document.getElementById('btn-close-gift');
  const btnDoneGift = document.getElementById('btn-done-gift');

  let specialGiftId = Math.floor(Math.random() * treeData.giftBoxes.length);
  let giftPulseStrength = 0;
  let toastTimer = 0;
  let clueIndex = 0;
  let lastWishIndex = -1;

  const pickRandomWish = (recipient) => {
    let idx = Math.floor(Math.random() * CHRISTMAS_WISHES.length);
    if (idx === lastWishIndex && CHRISTMAS_WISHES.length > 1) {
      idx = (idx + 1) % CHRISTMAS_WISHES.length;
    }
    lastWishIndex = idx;
    const displayName = recipient || 'Friend';
    return CHRISTMAS_WISHES[idx](displayName);
  };

  const showGiftToast = (msg) => {
    giftToast.textContent = msg;
    giftToast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      giftToast.hidden = true;
    }, 2600);
  };

  const openGiftCardModal = () => {
    const recipient = activeRecipient;
    giftCardHeading.textContent = recipient ? `Dear ${recipient},` : 'Season’s Greetings';
    giftCardMessage.textContent = pickRandomWish(recipient);
    if (activeNote) {
      giftCardCustom.textContent = `“${activeNote}”`;
      giftCardCustom.hidden = false;
    } else {
      giftCardCustom.textContent = '';
      giftCardCustom.hidden = true;
    }
    giftToast.hidden = true;
    giftCardModal.hidden = false;
  };

  btnCloseGift.addEventListener('click', () => {
    giftCardModal.hidden = true;
  });
  btnDoneGift.addEventListener('click', () => {
    giftCardModal.hidden = true;
  });
  giftCardModal.addEventListener('click', (e) => {
    if (e.target === giftCardModal) giftCardModal.hidden = true;
  });

  const intersectGiftBox = (clientX, clientY, isTouchInput = navigator.maxTouchPoints > 0) => {
    if (!document.body.classList.contains('experience-revealed')) return null;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width > 0 ? rect.width : window.innerWidth;
    const h = rect.height > 0 ? rect.height : window.innerHeight;
    const nx = ((clientX - rect.left) / w) * 2 - 1;
    const ny = -((clientY - rect.top) / h) * 2 + 1;

    camera.updateMatrixWorld();
    giftRaycaster.setFromCamera({ x: nx, y: ny }, camera);

    treeGroup.updateMatrixWorld(true);
    invTreeMatrix.copy(treeGroup.matrixWorld).invert();
    localRay.copy(giftRaycaster.ray).applyMatrix4(invTreeMatrix);

    let bestBox = null;
    let bestDistSq = Infinity;
    const hitPoint = new THREE.Vector3();
    const boxBounds = new THREE.Box3();
    const localOrigin = new THREE.Vector3();
    const localDir = new THREE.Ray().direction;
    const rotatedRay = new THREE.Ray();

    for (const g of treeData.giftBoxes) {
      const cosR = Math.cos(-g.rot);
      const sinR = Math.sin(-g.rot);

      const ox = localRay.origin.x - g.x;
      const oy = localRay.origin.y - g.y;
      const oz = localRay.origin.z - g.z;
      localOrigin.set(ox * cosR - oz * sinR, oy, ox * sinR + oz * cosR);

      const dx = localRay.direction.x;
      const dy = localRay.direction.y;
      const dz = localRay.direction.z;
      localDir.set(dx * cosR - dz * sinR, dy, dx * sinR + dz * cosR).normalize();

      rotatedRay.set(localOrigin, localDir);
      const pad = isTouchInput ? 0.42 : 0.24;
      boxBounds.min.set(-g.w * 0.5 - pad, -0.10, -g.d * 0.5 - pad);
      boxBounds.max.set(g.w * 0.5 + pad, g.h + 0.26, g.d * 0.5 + pad);

      if (rotatedRay.intersectBox(boxBounds, hitPoint)) {
        const dSq = localOrigin.distanceToSquared(hitPoint);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestBox = g;
        }
      }
    }
    if (bestBox) return bestBox;

    // Screen-space projected fallback so taps on small/rotating gifts on mobile always register
    const projCenter = new THREE.Vector3();
    const tapX = clientX - rect.left;
    const tapY = clientY - rect.top;
    const hitRadiusPx = isTouchInput ? 52 : 30;
    let bestScreenBox = null;
    let bestScreenScore = Infinity;

    for (const g of treeData.giftBoxes) {
      projCenter.set(g.x, g.y + g.h * 0.5, g.z).applyMatrix4(treeGroup.matrixWorld).project(camera);
      if (projCenter.z < -1 || projCenter.z > 1) continue;
      const sx = (projCenter.x * 0.5 + 0.5) * w;
      const sy = (-projCenter.y * 0.5 + 0.5) * h;
      const pxDist = Math.hypot(tapX - sx, tapY - sy);
      if (pxDist <= hitRadiusPx) {
        const score = pxDist + projCenter.z * 8;
        if (score < bestScreenScore) {
          bestScreenScore = score;
          bestScreenBox = g;
        }
      }
    }
    return bestScreenBox;
  };

  // Pointer & Touch Snow Physics + Gift Box Taps
  let downX = 0;
  let downY = 0;
  let downTime = 0;
  let activePointerId = null;
  let multiTouchUsed = false;

  canvas.addEventListener('pointerdown', (e) => {
    if (activePointerId === null) {
      activePointerId = e.pointerId;
      multiTouchUsed = false;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    } else if (e.pointerId !== activePointerId) {
      multiTouchUsed = true;
    }
    snow.updatePointer(e.clientX, e.clientY, canvas);
  });

  canvas.addEventListener('pointermove', (e) => {
    snow.updatePointer(e.clientX, e.clientY, canvas);
    if (e.pointerType !== 'touch') {
      const hoveredBox = intersectGiftBox(e.clientX, e.clientY, false);
      canvas.style.cursor = hoveredBox ? 'pointer' : '';
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    const isPrimaryTap = !multiTouchUsed && (activePointerId === null || e.pointerId === activePointerId);
    if (e.pointerId === activePointerId) {
      activePointerId = null;
    }
    if (!isPrimaryTap) {
      multiTouchUsed = false;
      return;
    }

    const isTouchInput = e.pointerType === 'touch' || navigator.maxTouchPoints > 0;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    const elapsed = performance.now() - downTime;
    const maxDist = isTouchInput ? 32 : 16;
    const maxMs = isTouchInput ? 680 : 450;

    if (dist <= maxDist && elapsed <= maxMs) {
      const hitBox = intersectGiftBox(e.clientX, e.clientY, isTouchInput);
      if (hitBox) {
        giftMat.uniforms.uPulseBoxId.value = hitBox.id;
        giftPulseStrength = 1.0;

        const worldCenter = new THREE.Vector3(hitBox.x, hitBox.y + hitBox.h * 0.5, hitBox.z)
          .applyMatrix4(treeGroup.matrixWorld);
        snow.triggerBurstAtWorld(worldCenter);

        const foundByTrying = clueIndex >= 2;
        if (!activeRecipient || hitBox.id === specialGiftId || foundByTrying) {
          audioEngine.playGiftTap(true);
          openGiftCardModal();
          if (giftHuntHint) giftHuntHint.hidden = true;
        } else {
          audioEngine.playGiftTap(false);
          showGiftToast(GIFT_CLUE_MESSAGES[clueIndex % GIFT_CLUE_MESSAGES.length]);
          clueIndex += 1;
        }
      } else {
        snow.triggerGust(e.clientX, e.clientY, camera, controls.target, canvas);
      }
    }
  });

  canvas.addEventListener('pointercancel', () => {
    activePointerId = null;
    multiTouchUsed = false;
    snow.clearPointer();
  });

  canvas.addEventListener('pointerleave', () => {
    snow.clearPointer();
    canvas.style.cursor = '';
  });

  // Personalized Greeting (?to=...&msg=...)
  const greetingEl = document.getElementById('personal-greeting');
  const enterPersonalEl = document.getElementById('enter-personal');
  let activeRecipient = '';
  let activeNote = '';

  const applyGreeting = (name, note) => {
    activeRecipient = sanitizeText(name, 32);
    activeNote = sanitizeText(note, 64);

    if (activeRecipient || activeNote) {
      const display = activeRecipient && activeNote
        ? `For ${activeRecipient} — ${activeNote}`
        : activeRecipient
          ? `For ${activeRecipient}, wishing you warmth & wonder`
          : activeNote;
      greetingEl.textContent = display;
      greetingEl.classList.remove('is-empty');
      if (activeRecipient) {
        enterPersonalEl.textContent = `For ${activeRecipient}`;
        enterPersonalEl.hidden = false;
        if (giftHuntHint) giftHuntHint.hidden = false;
      } else {
        enterPersonalEl.hidden = true;
        if (giftHuntHint) giftHuntHint.hidden = true;
      }
    } else {
      greetingEl.textContent = '';
      greetingEl.classList.add('is-empty');
      enterPersonalEl.hidden = true;
      if (giftHuntHint) giftHuntHint.hidden = true;
    }
  };

  const urlParams = new URLSearchParams(window.location.search);
  const encodedGreeting = urlParams.get('c');
  if (encodedGreeting) {
    const decoded = decodeGreetingToken(encodedGreeting);
    applyGreeting(decoded.name, decoded.note);
  } else {
    applyGreeting('', '');
  }

  // Audio Engine & Preload
  const audioEngine = new CinematicAudioEngine();
  const enterGate = document.getElementById('enter-gate');
  const btnEnter = document.getElementById('btn-enter');
  const enterBtnLabel = document.getElementById('enter-btn-label');
  const storyHud = document.getElementById('story-hud');
  const subtitleEl = document.getElementById('narration-subtitle');
  const btnSkipStory = document.getElementById('btn-skip-story');

  const director = new CinematicDirector({
    subtitleEl,
    onRevealComplete: () => {
      document.body.classList.add('experience-revealed');
      storyHud.hidden = true;
      controls.enabled = true;
      audioEngine.startContinuousMedley();
    },
  });

  let assetsReady = false;
  audioEngine
    .preloadAssets((progress) => {
      const pct = Math.round(progress * 100);
      if (pct < 100) {
        enterBtnLabel.textContent = `LOADING ${pct}%`;
      }
    })
    .then(() => {
      assetsReady = true;
      enterBtnLabel.textContent = 'ENTER EXPERIENCE';
      btnEnter.disabled = false;
    })
    .catch(() => {
      assetsReady = true;
      enterBtnLabel.textContent = 'ENTER EXPERIENCE';
      btnEnter.disabled = false;
    });

  const beginCinematicExperience = async () => {
    if (!assetsReady) return;
    btnEnter.disabled = true;
    document.body.classList.remove('experience-revealed');
    audioMixer.hidden = true;
    giftCardModal.hidden = true;
    giftToast.hidden = true;
    specialGiftId = Math.floor(Math.random() * treeData.giftBoxes.length);
    clueIndex = 0;
    if (giftHuntHint) giftHuntHint.hidden = !activeRecipient;
    btnMixer.setAttribute('aria-expanded', 'false');
    controls.enabled = false;
    treeGroup.rotation.y = 0;

    enterGate.classList.add('is-hidden');
    enterGate.setAttribute('aria-hidden', 'true');
    storyHud.hidden = false;

    await audioEngine.ensureContextAndDecode();
    const { audioStartTime, timeline } = audioEngine.startStoryPlayback();
    director.start(audioStartTime, timeline);
  };

  btnEnter.addEventListener('click', beginCinematicExperience);

  btnSkipStory.addEventListener('click', () => {
    audioEngine.stopAllStoryAudio();
    storyHud.hidden = true;
    director.skip(directorMaterials, camera, controls, treeGroup, computeCameraZ());
  });

  // UI Controls & Independent Audio Mixer
  const btnMute = document.getElementById('btn-mute');
  const muteIcon = document.getElementById('mute-icon');
  const btnMixer = document.getElementById('btn-mixer');
  const audioMixer = document.getElementById('audio-mixer');
  const btnRotate = document.getElementById('btn-rotate');
  const btnReset = document.getElementById('btn-reset');
  const btnShare = document.getElementById('btn-share');
  const btnReplay = document.getElementById('btn-replay');
  const btnHud = document.getElementById('btn-hud');
  const btnRestoreHud = document.getElementById('btn-restore-hud');

  let autoRotate = true;
  let resettingCamera = false;

  btnMute.addEventListener('click', () => {
    const isMuted = audioEngine.setMuted(!audioEngine.muted);
    btnMute.classList.toggle('is-active', !isMuted);
    btnMute.setAttribute('aria-pressed', String(isMuted));
    muteIcon.textContent = isMuted ? '🔇' : '♫';
  });

  btnMixer.addEventListener('click', () => {
    const opening = audioMixer.hidden;
    audioMixer.hidden = !opening;
    btnMixer.classList.toggle('is-active', opening);
    btnMixer.setAttribute('aria-expanded', String(opening));
  });

  document.getElementById('vol-master').addEventListener('input', (e) => {
    audioEngine.setVolume('master', e.target.value);
  });
  document.getElementById('vol-narration').addEventListener('input', (e) => {
    audioEngine.setVolume('narration', e.target.value);
  });
  document.getElementById('vol-sfx').addEventListener('input', (e) => {
    audioEngine.setVolume('sfx', e.target.value);
  });
  document.getElementById('vol-music').addEventListener('input', (e) => {
    audioEngine.setVolume('music', e.target.value);
  });

  btnRotate.addEventListener('click', () => {
    autoRotate = !autoRotate;
    btnRotate.classList.toggle('is-active', autoRotate);
    btnRotate.setAttribute('aria-pressed', String(autoRotate));
  });

  btnReset.addEventListener('click', () => {
    resettingCamera = true;
  });

  btnReplay.addEventListener('click', () => {
    beginCinematicExperience();
  });

  const toggleHud = (hide) => {
    document.body.classList.toggle('hud-hidden', hide);
    if (hide) {
      audioMixer.hidden = true;
      btnMixer.classList.remove('is-active');
      btnMixer.setAttribute('aria-expanded', 'false');
    }
    btnRestoreHud.setAttribute('aria-hidden', String(!hide));
  };

  btnHud.addEventListener('click', () => toggleHud(true));
  btnRestoreHud.addEventListener('click', () => toggleHud(false));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!giftCardModal.hidden) giftCardModal.hidden = true;
      if (!shareModal.hidden) shareModal.hidden = true;
      if (!audioMixer.hidden) {
        audioMixer.hidden = true;
        btnMixer.classList.remove('is-active');
        btnMixer.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    if ((e.key === 'h' || e.key === 'H') && document.activeElement?.tagName !== 'INPUT') {
      toggleHud(!document.body.classList.contains('hud-hidden'));
    }
  });

  // Personalized Share Modal
  const shareModal = document.getElementById('share-modal');
  const shareClose = document.getElementById('btn-close-share');
  const nameInput = document.getElementById('share-name-input');
  const msgInput = document.getElementById('share-msg-input');
  const urlPreview = document.getElementById('share-url-preview');
  const btnCopy = document.getElementById('btn-copy-link');
  const btnNativeShare = document.getElementById('btn-native-share');
  const btnPreviewGreeting = document.getElementById('btn-preview-greeting');

  const buildShareUrl = () => {
    const base = new URL(window.location.href);
    base.search = '';
    base.hash = '';
    base.pathname = base.pathname.replace(/index\.html$/i, '');
    if (!base.pathname.endsWith('/')) {
      base.pathname += '/';
    }
    const n = sanitizeText(nameInput.value, 32);
    const m = sanitizeText(msgInput.value, 64);
    if (n || m) {
      base.searchParams.set('c', encodeGreetingToken(n, m));
    }
    return base.toString();
  };

  const refreshSharePreview = () => {
    urlPreview.textContent = buildShareUrl();
  };

  nameInput.value = activeRecipient;
  msgInput.value = activeNote;
  refreshSharePreview();

  nameInput.addEventListener('input', refreshSharePreview);
  msgInput.addEventListener('input', refreshSharePreview);

  btnShare.addEventListener('click', () => {
    refreshSharePreview();
    audioMixer.hidden = true;
    shareModal.hidden = false;
    nameInput.focus();
  });

  shareClose.addEventListener('click', () => {
    shareModal.hidden = true;
  });

  shareModal.addEventListener('click', (e) => {
    if (e.target === shareModal) shareModal.hidden = true;
  });

  btnCopy.addEventListener('click', async () => {
    const url = buildShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      btnCopy.textContent = 'Copied ✓';
      setTimeout(() => {
        btnCopy.textContent = 'Copy Link';
      }, 1800);
    } catch {
      btnCopy.textContent = 'Select URL';
    }
  });

  if (!navigator.share) {
    btnNativeShare.style.display = 'none';
  }
  btnNativeShare.addEventListener('click', async () => {
    const url = buildShareUrl();
    try {
      await navigator.share({
        title: 'The Last Christmas Star · 3D ASCII',
        text: 'A 3D ASCII Christmas experience for you',
        url,
      });
    } catch {
      // Dismissed
    }
  });

  btnPreviewGreeting.addEventListener('click', () => {
    const n = sanitizeText(nameInput.value, 32);
    const m = sanitizeText(msgInput.value, 64);
    applyGreeting(n, m);
    window.history.replaceState(null, '', buildShareUrl());
    shareModal.hidden = true;
    beginCinematicExperience();
  });

  controls.addEventListener('start', () => {
    resettingCamera = false;
  });

  const onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    }
  };
  window.addEventListener('resize', onResize);

  // Main Animation Loop
  const clock = new THREE.Clock();
  let animId = 0;

  const animate = () => {
    animId = requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    const dirState = director.update(
      audioEngine.getAudioTime(),
      delta,
      directorMaterials,
      camera,
      controls,
      treeGroup,
      computeCameraZ()
    );

    if (autoRotate && enterGate.classList.contains('is-hidden')) {
      treeGroup.rotation.y += delta * dirState.rotSpeed;
    }

    starGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.25;
    starGroup.position.y = treeData.apexStarY + Math.sin(elapsed * 1.4) * 0.025;
    starfield.mesh.rotation.y = elapsed * 0.004;

    foliageMat.uniforms.uTime.value = elapsed;
    ornamentMat.uniforms.uTime.value = elapsed;
    giftMat.uniforms.uTime.value = elapsed;
    if (giftPulseStrength > 0.001) {
      giftPulseStrength = Math.max(0, giftPulseStrength - delta * 1.8);
      giftMat.uniforms.uPulseStrength.value = giftPulseStrength;
    }
    baseMat.uniforms.uTime.value = elapsed;
    fairyMat.uniforms.uTime.value = elapsed;
    starMat.uniforms.uTime.value = elapsed;
    cascade.material.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uTime.value = elapsed;
    starfield.material.uniforms.uTime.value = elapsed;
    groundMat.uniforms.uTime.value = elapsed;

    snow.update(delta, elapsed, camera);

    if (!dirState.isIntroActive) {
      if (resettingCamera) {
        const targetPos = new THREE.Vector3(0, 4.45, computeCameraZ());
        camera.position.lerp(targetPos, 0.08);
        controls.target.lerp(defaultTarget, 0.09);
        if (camera.position.distanceTo(targetPos) < 0.04) {
          camera.position.copy(targetPos);
          controls.target.copy(defaultTarget);
          resettingCamera = false;
        }
      }
      controls.update();
    }

    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  animate();

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(animId);
    window.removeEventListener('resize', onResize);
    if (composer) composer.dispose();
    if (renderTarget) renderTarget.dispose();
    disposeWatermark();
    audioEngine.dispose();
    controls.dispose();
    atlasTexture.dispose();
    renderer.dispose();
  });
}

initScene();
