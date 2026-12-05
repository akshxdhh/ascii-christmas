/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh
 * Pure ASCII 3D Shaders with Zero-Pass Optical Bloom, Line-Sweep & Particle Tree Construction
 */
import * as THREE from 'three';

export const ZOOM_SCALE_GLSL = /* glsl */ `
float computeZoomScale(float viewDist, float refDist, float maxBoost) {
  float ratio = max(1.0, viewDist / refDist);
  return clamp(mix(1.0, ratio, 0.90), 1.0, maxBoost);
}
`;

export const ATLAS_SAMPLE_GLSL = /* glsl */ `
vec4 sampleAtlasGlyph(sampler2D atlas, float glyphIndex, vec2 quadUv) {
  float idx = clamp(floor(glyphIndex + 0.5), 0.0, 31.0);
  float col = mod(idx, 8.0);
  float row = floor(idx / 8.0);
  vec2 paddedUv = mix(vec2(0.045), vec2(0.955), quadUv);
  vec2 uv = vec2(
    (col + paddedUv.x) * 0.125,
    (3.0 - row + paddedUv.y) * 0.25
  );
  return texture2D(atlas, uv);
}

float computeLineSweep(vec3 worldPos, float time) {
  float cycle = mod(time * 1.55, 11.5) - 1.5;
  float diag = worldPos.y + worldPos.x * 0.28 + worldPos.z * 0.12;
  float dist = diag - cycle;
  return exp(-dist * dist * 4.2);
}
`;

export function createFoliageMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uGlyphScale: { value: 0.126 },
      uStarPos: { value: new THREE.Vector3(0, 8.22, 0) },
      uCreation: { value: 1.0 },
      uStarWarmthBoost: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aNormal;
      attribute vec4 aMeta; // x: exposure, y: radialRatio, z: seed, w: frost

      uniform float uTime;
      uniform float uGlyphScale;
      uniform vec3 uStarPos;
      uniform float uCreation;
      uniform float uStarWarmthBoost;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}
      ${ZOOM_SCALE_GLSL}

      float mapFoliageGlyph(float norm) {
        float stepIdx = floor(clamp(norm, 0.0, 0.999) * 7.0);
        if (stepIdx < 0.5) return 7.0;  // +
        if (stepIdx < 1.5) return 8.0;  // *
        if (stepIdx < 2.5) return 9.0;  // V
        if (stepIdx < 3.5) return 10.0; // X
        if (stepIdx < 4.5) return 21.0; // &
        if (stepIdx < 5.5) return 22.0; // %
        return 23.0;                    // #
      }

      void main() {
        vUv = uv;

        float swayAmp = 0.022 * pow(aMeta.x, 1.35);
        float swayPhase = uTime * 1.1 + aOffset.y * 0.85 + aOffset.x * 1.3 + aMeta.z * 3.14;
        vec3 basePos = aOffset + vec3(
          sin(swayPhase) * swayAmp,
          cos(swayPhase * 0.8) * swayAmp * 0.45,
          cos(swayPhase * 0.95) * swayAmp
        );

        // Gradual particle-to-branch construction (top-down + organic stagger)
        float hOrder = clamp(1.0 - (basePos.y - 0.9) / 7.0, 0.0, 1.0);
        float itemStart = hOrder * 0.56 + aMeta.z * 0.22;
        float buildP = smoothstep(itemStart, itemStart + 0.24, uCreation);
        float invP = 1.0 - buildP;

        float swirlA = invP * 4.2 + aMeta.z * 6.28318;
        float swirlR = invP * (1.4 + 1.5 * aMeta.y);
        vec3 localPos = basePos + vec3(
          cos(swirlA) * swirlR,
          invP * 2.4,
          sin(swirlA) * swirlR
        );

        vec4 worldCenter = modelMatrix * vec4(localPos, 1.0);
        vec3 worldNormal = normalize(mat3(modelMatrix) * aNormal);
        vec3 viewDir = normalize(cameraPosition - worldCenter.xyz);

        vec3 keyDir = normalize(vec3(0.54, 0.72, 0.62));
        vec3 fillDir = normalize(vec3(-0.68, 0.26, 0.45));
        vec3 rimDir = normalize(vec3(-0.42, 0.48, -0.74));

        float keyDiff = max(dot(worldNormal, keyDir), 0.0);
        float fillDiff = max(dot(worldNormal, fillDir), 0.0);
        float rimDiff = max(dot(worldNormal, rimDir), 0.0);
        float fresnel = pow(1.0 - max(dot(worldNormal, viewDir), 0.0), 2.2);

        float radialDepth = smoothstep(0.06, 0.95, aMeta.y);
        float occlusion = mix(0.26, 1.0, radialDepth);

        float distToStar = length(worldCenter.xyz - uStarPos);
        float starWarmth = exp(-distToStar * 0.88) * (0.4 + 0.6 * max(worldNormal.y, 0.0)) * uStarWarmthBoost;

        float hNorm = clamp((basePos.y - 1.22) / 6.44, 0.0, 1.0);
        float spiralAngle = hNorm * 8.5 * 6.2831853;
        float posAngle = atan(basePos.z, basePos.x);
        float angleWave = 0.5 + 0.5 * cos(posAngle - spiralAngle);
        float twinklePulse = 0.78 + 0.22 * sin(uTime * 1.9 + hNorm * 14.0 + aMeta.z * 6.28);
        float fairyBounce = pow(angleWave, 3.2) * smoothstep(0.32, 0.95, aMeta.y) * twinklePulse * 0.36;
        float interiorEmber = (1.0 - smoothstep(0.32, 0.82, aMeta.y)) * (0.14 + 0.1 * sin(uTime * 1.4 + aOffset.y * 2.5));

        float sweep = computeLineSweep(worldCenter.xyz, uTime) * radialDepth * step(0.95, uCreation);

        // Lumen-inspired multi-surface indirect bounce lighting
        float groundBounce = max(-worldNormal.y, 0.0) * exp(-max(0.0, worldCenter.y - 0.5) * 0.42);
        float skyHemi = 0.5 + 0.5 * worldNormal.y;

        float totalLight = clamp(
          (0.15 + keyDiff * 0.54 + fillDiff * 0.22 + rimDiff * 0.18 + fresnel * 0.24 + skyHemi * 0.10) * occlusion
          + fairyBounce * 0.24
          + starWarmth * 0.26
          + sweep * 0.16,
          0.0,
          0.88
        );

        vec3 deepPine = vec3(0.009, 0.058, 0.026);
        vec3 forestGreen = vec3(0.022, 0.175, 0.074);
        vec3 richEmerald = vec3(0.050, 0.380, 0.165);
        vec3 brightNeedle = vec3(0.115, 0.550, 0.245);
        vec3 frostTip = vec3(0.42, 0.76, 0.68);
        vec3 warmGold = vec3(0.96, 0.66, 0.20);

        vec3 col = mix(deepPine, forestGreen, smoothstep(0.06, 0.36, totalLight));
        col = mix(col, richEmerald, smoothstep(0.30, 0.68, totalLight));
        col = mix(col, brightNeedle, smoothstep(0.62, 0.96, totalLight));

        float frostAmount = aMeta.w * smoothstep(0.58, 0.96, totalLight) * 0.12;
        col = mix(col, frostTip, frostAmount);
        col += warmGold * (fairyBounce * 0.30 + interiorEmber * 0.16 + starWarmth * 0.32 + sweep * 0.28);
        col += mix(vec3(0.09, 0.20, 0.34), vec3(0.34, 0.26, 0.12), 0.45) * groundBounce * 0.18;
        col += vec3(0.06, 0.22, 0.25) * fresnel * radialDepth * 0.22;
        col = min(col, vec3(0.80, 0.84, 0.76));

        // Golden spark color while particle is still assembling onto branch
        float sparkBlend = smoothstep(0.25, 0.95, buildP);
        col = mix(vec3(1.22, 0.98, 0.42), col, sparkBlend);

        float glyphValue = clamp(totalLight * 0.85 + (aMeta.z - 0.5) * 0.16, 0.0, 1.0);
        float coreDensify = (1.0 - radialDepth) * 0.42;
        float finalGlyphNorm = clamp(mix(glyphValue, 0.84, coreDensify), 0.0, 1.0);
        vGlyphIdx = sparkBlend < 0.45 ? 8.0 : mapFoliageGlyph(finalGlyphNorm);

        vColor = col;
        vGlow = sweep * 0.22 + starWarmth * 0.15 + (1.0 - sparkBlend) * 0.55;
        vAlpha = mix(0.84, 1.0, radialDepth) * smoothstep(0.02, 0.35, buildP);

        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 14.5, 2.35);
        float size = uGlyphScale * mix(1.12, 0.86, aMeta.x) * (0.88 + 0.24 * aMeta.z) * (0.45 + 0.55 * buildP) * zoomScale;
        mvPosition.xy += position.xy * size;

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.08, 0.44, tex.r);
        float halo = tex.g * max(vGlow, 0.14);
        float alpha = clamp((sharp + halo * 0.65) * vAlpha, 0.0, 1.0);
        if (alpha < 0.02) discard;

        vec3 outCol = vColor * sharp + vColor * 0.95 * halo;
        gl_FragColor = vec4(outCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.02,
  });
}

export function createTrunkMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uGlyphScale: { value: 0.14 },
      uCreation: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aNormal;
      attribute vec4 aMeta;

      uniform float uGlyphScale;
      uniform float uCreation;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vAlpha;

      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        float p = smoothstep(0.32 + (1.0 - aMeta.x) * 0.35, 0.68 + (1.0 - aMeta.x) * 0.30, uCreation);
        vAlpha = p;

        vec4 worldCenter = modelMatrix * vec4(aOffset, 1.0);
        vec3 worldNormal = normalize(mat3(modelMatrix) * aNormal);

        vec3 keyDir = normalize(vec3(0.55, 0.6, 0.6));
        float diff = max(dot(worldNormal, keyDir), 0.0);
        float heightShade = mix(1.0, 0.34, smoothstep(0.0, 0.45, aMeta.x));

        vec3 darkBark = vec3(0.16, 0.09, 0.05);
        vec3 warmBark = vec3(0.58, 0.35, 0.18);
        vColor = mix(darkBark, warmBark, clamp(diff * 0.8 + 0.22, 0.0, 1.0)) * heightShade;

        vGlyphIdx = aMeta.z > 0.5 ? 15.0 : (aMeta.y > 0.42 ? 16.0 : 6.0);

        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 14.5, 2.35);
        mvPosition.xy += position.xy * uGlyphScale * (0.9 + 0.2 * aMeta.y) * (0.5 + 0.5 * p) * zoomScale;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.03) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float alpha = smoothstep(0.08, 0.46, tex.r) * vAlpha;
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.03,
  });
}

export function createOrnamentClusterMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uCreation: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aNormal;
      attribute vec4 aMeta; // x: isGold, y: phase, z: glyphIdx, w: scale

      uniform float uTime;
      uniform float uCreation;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}
      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        vGlyphIdx = aMeta.z;

        float hOrder = clamp(1.0 - (aOffset.y - 1.0) / 6.5, 0.0, 1.0);
        float startT = 0.44 + hOrder * 0.34;
        float p = smoothstep(startT, startT + 0.18, uCreation);
        vAlpha = p;

        vec3 localPos = aOffset + vec3(0.0, (1.0 - p) * 0.45, 0.0);
        vec4 worldCenter = modelMatrix * vec4(localPos, 1.0);

        vec3 N = normalize(mat3(modelMatrix) * aNormal);
        vec3 V = normalize(cameraPosition - worldCenter.xyz);

        vec3 keyDir = normalize(vec3(0.55, 0.78, 0.65));
        vec3 H = normalize(keyDir + V);
        float diff = max(dot(N, keyDir), 0.0);
        float spec = pow(max(dot(N, H), 0.0), 18.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
        float pulse = 0.90 + 0.14 * sin(uTime * 1.9 + aMeta.y);
        float sweep = computeLineSweep(worldCenter.xyz, uTime) * step(0.95, uCreation);

        vec3 goldShadow = vec3(0.52, 0.28, 0.04);
        vec3 goldBright = vec3(1.0, 0.80, 0.24);
        vec3 goldSpec = vec3(1.0, 0.96, 0.78);

        vec3 redShadow = vec3(0.42, 0.03, 0.05);
        vec3 redBright = vec3(1.0, 0.18, 0.26);
        vec3 redSpec = vec3(1.0, 0.80, 0.76);

        float isGold = aMeta.x;
        vec3 baseCol = mix(redShadow, goldShadow, isGold);
        vec3 litCol = mix(redBright, goldBright, isGold);
        vec3 specCol = mix(redSpec, goldSpec, isGold);

        vec3 col = mix(baseCol, litCol, 0.28 + diff * 0.72);
        col += specCol * (spec * 1.24 + sweep * 0.64) * pulse;
        col += vec3(0.05, 0.24, 0.12) * max(N.y, 0.0) * 0.28;
        col += litCol * fresnel * 0.42;

        vColor = col;
        vGlow = 0.24 + spec * 0.55 + sweep * 0.58;

        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 14.5, 2.25);
        mvPosition.xy += position.xy * aMeta.w * (0.4 + 0.6 * p) * zoomScale;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.08, 0.44, tex.r);
        float halo = tex.g * vGlow;
        float alpha = clamp((sharp + halo * 0.55) * vAlpha, 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vColor * sharp + vColor * 0.75 * halo, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.02,
  });
}

export function createGiftBoxMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uCreation: { value: 1.0 },
      uPulseBoxId: { value: -1.0 },
      uPulseStrength: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aNormal;
      attribute vec4 aMeta; // x: glyphIdx, y: paletteId (0..3), z: isRibbon, w: scale
      attribute float aBoxId;

      uniform float uTime;
      uniform float uCreation;
      uniform float uPulseBoxId;
      uniform float uPulseStrength;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}
      ${ZOOM_SCALE_GLSL}

      vec3 paletteWrapColor(float id) {
        if (id < 0.5) return vec3(0.92, 0.14, 0.22);
        if (id < 1.5) return vec3(0.20, 0.48, 0.96);
        if (id < 2.5) return vec3(0.12, 0.72, 0.42);
        return vec3(0.92, 0.68, 0.18);
      }

      vec3 paletteRibbonColor(float id) {
        if (id < 0.5) return vec3(1.0, 0.84, 0.34);
        if (id < 1.5) return vec3(0.92, 0.96, 1.0);
        if (id < 2.5) return vec3(1.0, 0.24, 0.30);
        return vec3(0.98, 0.16, 0.24);
      }

      void main() {
        vUv = uv;
        vGlyphIdx = aMeta.x;

        float p = smoothstep(0.66, 0.98, uCreation);
        vAlpha = p;

        float isPulsed = 1.0 - step(0.35, abs(aBoxId - uPulseBoxId));
        float pulseLift = isPulsed * uPulseStrength * 0.14;

        vec3 localPos = aOffset + vec3(0.0, (1.0 - p) * 0.35 + pulseLift, 0.0);
        vec4 worldCenter = modelMatrix * vec4(localPos, 1.0);

        vec3 N = normalize(mat3(modelMatrix) * aNormal);
        vec3 keyDir = normalize(vec3(0.55, 0.85, 0.62));
        float diff = max(dot(N, keyDir), 0.0);
        float topLight = max(N.y, 0.0) * 0.35;
        float sweep = computeLineSweep(worldCenter.xyz, uTime) * step(0.95, uCreation);

        vec3 wrap = paletteWrapColor(aMeta.y);
        vec3 ribbon = paletteRibbonColor(aMeta.y);
        vec3 base = mix(wrap, ribbon, aMeta.z);

        vec3 shaded = base * (0.72 + diff * 0.72 + topLight);
        shaded += vec3(0.06, 0.30, 0.16) * max(N.y, 0.0) * 0.28;
        shaded += vec3(1.12, 0.95, 0.62) * (sweep * 0.54 + aMeta.z * 0.42 + isPulsed * uPulseStrength * 0.90);

        vColor = shaded;
        vGlow = 0.26 + aMeta.z * 0.66 + sweep * 0.58 + isPulsed * uPulseStrength * 0.95;

        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 14.0, 2.55);
        mvPosition.xy += position.xy * (aMeta.w * 1.14) * (0.5 + 0.5 * p) * (1.0 + isPulsed * uPulseStrength * 0.22) * zoomScale;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.08, 0.44, tex.r);
        float halo = tex.g * vGlow;
        float alpha = clamp((sharp + halo * 0.60) * vAlpha, 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vColor * sharp + vColor * 0.85 * halo, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.02,
  });
}

export function createTreeBaseMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uCreation: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aNormal;
      attribute vec4 aMeta; // x: glyphIdx, y: type (0=snow, 1=crimson-wood stand, 2=gold rim), z: radialDist, w: scale

      uniform float uTime;
      uniform float uCreation;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}
      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        vGlyphIdx = aMeta.x;

        float p = smoothstep(0.55, 0.94, uCreation);
        vec4 worldCenter = modelMatrix * vec4(aOffset, 1.0);
        vec3 N = normalize(mat3(modelMatrix) * aNormal);

        vec3 keyDir = normalize(vec3(0.55, 0.85, 0.62));
        float diff = max(dot(N, keyDir), 0.0);
        float sweep = computeLineSweep(worldCenter.xyz, uTime) * step(0.95, uCreation);

        float dist = aMeta.z;
        float warmPool = exp(-dist * 0.42);
        float edgeFade = 1.0 - smoothstep(2.4, 3.45, dist);

        vec3 col;
        float glow = 0.0;
        float alpha = p;

        if (aMeta.y > 1.5) {
          // Gold pedestal rim
          col = vec3(0.96, 0.72, 0.22) * (0.58 + diff * 0.65) + vec3(1.0, 0.92, 0.6) * sweep * 0.45;
          glow = 0.55 + sweep * 0.5;
        } else if (aMeta.y > 0.5) {
          // Rich crimson-mahogany tree stand pot
          vec3 darkStand = vec3(0.28, 0.04, 0.05);
          vec3 litStand = vec3(0.72, 0.14, 0.16);
          col = mix(darkStand, litStand, 0.25 + diff * 0.75) + vec3(0.85, 0.55, 0.18) * sweep * 0.35;
          glow = 0.18 + sweep * 0.35;
        } else {
          // Illuminated 3D ASCII snow mound grounding the stand and gift boxes
          vec3 coolSnow = vec3(0.58, 0.74, 0.95);
          vec3 warmSnow = vec3(1.0, 0.93, 0.72);
          col = mix(coolSnow, warmSnow, warmPool * 0.65) * (0.68 + diff * 0.45);
          col += vec3(1.0, 0.90, 0.58) * sweep * 0.38;
          glow = 0.35 * warmPool + sweep * 0.42;
          alpha *= edgeFade * mix(0.58, 0.98, warmPool);
        }

        vColor = col;
        vGlow = glow;
        vAlpha = alpha;

        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 14.5, 2.30);
        mvPosition.xy += position.xy * aMeta.w * (0.5 + 0.5 * p) * zoomScale;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.08, 0.44, tex.r);
        float halo = tex.g * vGlow;
        float alpha = clamp((sharp + halo * 0.5) * vAlpha, 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vColor * sharp + vColor * 0.75 * halo, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.02,
  });
}

export function createStarClusterMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uStarAwaken: { value: 1.0 }, // 0 = hidden, 0..1 = awaken, >1 = radiant pulse
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec4 aMeta; // x: glyphIdx, y: brightness, z: phase, w: scale

      uniform float uTime;
      uniform float uStarAwaken;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        vGlyphIdx = aMeta.x;
        vAlpha = clamp(uStarAwaken, 0.0, 1.0);

        float scaleAwaken = smoothstep(0.0, 0.85, uStarAwaken);
        float shimmer = 0.88 + 0.18 * sin(uTime * 2.8 + aMeta.z);
        float awakenBoost = 1.0 + max(0.0, uStarAwaken - 1.0) * 0.6;

        vec3 deepGold = vec3(1.18, 0.80, 0.20);
        vec3 brightGold = vec3(1.58, 1.34, 0.70);
        vColor = mix(deepGold, brightGold, clamp((aMeta.y - 0.9) * 1.4, 0.0, 1.0)) * shimmer * awakenBoost;
        vGlow = (0.76 + max(0.0, uStarAwaken - 1.0) * 0.72) * shimmer;

        vec3 expanded = aOffset * (0.18 + 0.82 * scaleAwaken);
        vec4 worldCenter = modelMatrix * vec4(expanded, 1.0);
        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 14.5, 2.25);
        mvPosition.xy += position.xy * aMeta.w * (0.94 + 0.10 * shimmer) * (0.25 + 0.75 * scaleAwaken) * zoomScale;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vGlow;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.08, 0.44, tex.r);
        float halo = tex.g * vGlow;
        float alpha = clamp((sharp + halo * 0.72) * vAlpha, 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vColor * sharp + vec3(1.0, 0.85, 0.36) * halo * 0.95, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.02,
  });
}

export function createFairyLightMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uLightsProgress: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec4 aParams; // x: phase, y: speed, z: warmth, w: size
      attribute float aGlyphIdx;

      uniform float uTime;
      uniform float uLightsProgress;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying float vTwinkle;
      varying float vWarmth;
      varying float vLit;

      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        // Flicker on one by one organically across the tree
        float order = fract(aParams.x * 0.1591549 + aParams.z * 0.37);
        vLit = smoothstep(order * 0.86, order * 0.86 + 0.12, uLightsProgress);

        float t = uTime * aParams.y + aParams.x;
        float twinkle = 0.45 + 0.55 * (0.65 * sin(t) + 0.35 * sin(t * 2.13 + 1.1));
        vTwinkle = clamp(twinkle, 0.28, 1.0);
        vWarmth = aParams.z;
        vGlyphIdx = (twinkle > 0.76) ? 8.0 : aGlyphIdx;

        vec4 worldCenter = modelMatrix * vec4(aOffset, 1.0);
        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 14.5, 2.20);
        float size = aParams.w * (0.9 + 0.38 * vTwinkle) * vLit * zoomScale;
        mvPosition.xy += position.xy * size;

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying float vTwinkle;
      varying float vWarmth;
      varying float vLit;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vLit < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.08, 0.44, tex.r);
        float halo = tex.g * 0.62;
        float alpha = clamp((sharp + halo * 0.62) * vTwinkle * vLit, 0.0, 1.0);
        if (alpha < 0.02) discard;

        vec3 amber = vec3(1.26, 0.72, 0.18);
        vec3 champagne = vec3(1.46, 1.24, 0.74);
        vec3 tint = mix(amber, champagne, vWarmth);

        gl_FragColor = vec4(tint * (sharp * 1.20 + halo * 0.76), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createAwakeningCascadeMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uCascadeProgress: { value: 0 }, // 0 = off, 0..1 = golden stardust falling from star
      uCascadeFade: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed; // x: radialFrac, y: angle, z: glyphIdx
      uniform float uTime;
      uniform float uCascadeProgress;
      uniform float uCascadeFade;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying float vAlpha;

      void main() {
        vUv = uv;
        vGlyphIdx = aSeed.z;

        float travel = clamp((uCascadeProgress - aSeed.x * 0.35) / 0.65, 0.0, 1.0);
        float y = mix(8.22, 0.4 + aSeed.x * 2.5, travel);
        float coneR = (8.22 - y) * 0.34 * (0.25 + 0.75 * fract(aSeed.y * 1.7));
        float angle = aSeed.y + uTime * 0.55 + travel * 4.2;

        vec3 pos = vec3(cos(angle) * coneR, y, sin(angle) * coneR);
        float lifeEnv = smoothstep(0.0, 0.12, travel) * (1.0 - smoothstep(0.85, 1.0, travel));
        vAlpha = lifeEnv * uCascadeFade * 0.92;

        vec4 mvPosition = viewMatrix * modelMatrix * vec4(pos, 1.0);
        mvPosition.xy += position.xy * (0.09 + 0.06 * fract(aSeed.x * 3.1));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying float vGlyphIdx;
      varying float vAlpha;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.18, 0.54, tex.r);
        float halo = tex.g * 0.95;
        float alpha = clamp((sharp + halo * 0.75) * vAlpha, 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.38) * (sharp + halo), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createInteractiveSnowMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uSnowIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec4 aMeta; // x: glyphIdx, y: scale, z: alpha, w: sparkle

      uniform float uSnowIntensity;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying float vAlpha;
      varying float vSparkle;

      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        vGlyphIdx = aMeta.x;
        vSparkle = aMeta.w;

        vec4 mvPosition = viewMatrix * vec4(aOffset, 1.0);
        float dist = max(1.0, -mvPosition.z);
        float distFade = smoothstep(38.0, 8.5, dist) * smoothstep(1.2, 3.4, dist);
        float zoomScale = computeZoomScale(dist, 16.0, 2.0);

        vAlpha = aMeta.z * distFade * uSnowIntensity;
        float scaleBoost = 1.0 + aMeta.w * 0.52;
        mvPosition.xy += position.xy * (aMeta.y * scaleBoost * zoomScale);

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying float vAlpha;
      varying float vSparkle;

      ${ATLAS_SAMPLE_GLSL}

      void main() {
        if (vAlpha < 0.02) discard;
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.10, 0.48, tex.r);
        float halo = tex.g * (0.08 + vSparkle * 0.42);
        float alpha = clamp((sharp + halo * 0.35) * vAlpha, 0.0, 1.0);
        if (alpha < 0.03) discard;

        vec3 snowCool = vec3(0.74, 0.86, 0.98);
        vec3 snowSpark = vec3(1.0, 0.92, 0.68);
        vec3 col = mix(snowCool, snowSpark, clamp(vSparkle, 0.0, 1.0));

        gl_FragColor = vec4(col * (sharp + halo * 0.45), clamp(alpha * (1.0 + vSparkle * 0.35), 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
