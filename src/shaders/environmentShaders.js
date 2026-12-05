/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh
 */
import * as THREE from 'three';
import { ATLAS_SAMPLE_GLSL, ZOOM_SCALE_GLSL } from './treeShaders.js';

export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSkyBrightness: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSkyBrightness;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

        vec3 nadir = vec3(0.004, 0.008, 0.018);
        vec3 horizon = vec3(0.014, 0.036, 0.078);
        vec3 midSky = vec3(0.006, 0.016, 0.040);
        vec3 zenith = vec3(0.002, 0.004, 0.012);

        vec3 col = mix(nadir, horizon, smoothstep(0.32, 0.52, y));
        col = mix(col, midSky, smoothstep(0.52, 0.72, y));
        col = mix(col, zenith, smoothstep(0.72, 0.98, y));

        float auroraBand = exp(-pow((dir.y - 0.14) * 5.0, 2.0));
        float wave = 0.5 + 0.5 * sin(dir.x * 3.4 + uTime * 0.12) * cos(dir.z * 2.8 - uTime * 0.09);
        col += vec3(0.006, 0.028, 0.030) * auroraBand * wave * 0.55;

        gl_FragColor = vec4(col * uSkyBrightness, 1.0);
      }
    `,
  });
}

export function createStarfieldMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uStarFieldAlpha: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec4 aMeta; // x: glyphIdx, y: brightness, z: phase, w: scale

      uniform float uTime;
      uniform float uStarFieldAlpha;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vAlpha;

      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        vGlyphIdx = aMeta.x;

        float twinkle = 0.55 + 0.45 * sin(uTime * 1.4 + aMeta.z);
        vec3 coolStar = vec3(0.72, 0.85, 1.0);
        vec3 warmStar = vec3(1.0, 0.88, 0.65);
        vColor = mix(coolStar, warmStar, fract(aMeta.z * 3.17));
        vAlpha = aMeta.y * twinkle * uStarFieldAlpha;

        vec4 worldCenter = modelMatrix * vec4(aOffset, 1.0);
        vec4 mvPosition = viewMatrix * worldCenter;
        mvPosition.xy += position.xy * aMeta.w;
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
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.18, 0.55, tex.r);
        float halo = tex.g * 0.45;
        float alpha = clamp((sharp + halo) * vAlpha, 0.0, 1.0);
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(vColor * (sharp + halo * 0.7), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createGroundAsciiMaterial(atlasTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uTime: { value: 0 },
      uGroundReveal: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec4 aMeta; // x: glyphIdx, y: radialDist, z: seed, w: scale

      uniform float uTime;
      uniform float uGroundReveal;

      varying vec2 vUv;
      varying float vGlyphIdx;
      varying vec3 vColor;
      varying float vAlpha;

      ${ZOOM_SCALE_GLSL}

      void main() {
        vUv = uv;
        vGlyphIdx = aMeta.x;

        float dist = aMeta.y;
        float treeGlow = exp(-dist * 0.48);
        float warmPool = exp(-pow((dist - 1.45) * 0.65, 2.0));
        float edgeFade = 1.0 - smoothstep(4.2, 8.6, dist);
        float shimmer = 0.72 + 0.28 * sin(uTime * 1.3 + aMeta.z * 18.8 + dist * 0.9);

        vec3 snowSlate = vec3(0.28, 0.44, 0.65);
        vec3 emeraldRef = vec3(0.16, 0.66, 0.38);
        vec3 goldRef = vec3(0.98, 0.76, 0.32);

        vec3 col = mix(snowSlate, emeraldRef, treeGlow * 0.65);
        col = mix(col, goldRef, (warmPool * 0.58 + treeGlow * 0.30) * 0.85);
        vColor = col;
        vAlpha = edgeFade * shimmer * mix(0.55, 0.98, treeGlow) * uGroundReveal;

        vec4 worldCenter = modelMatrix * vec4(aOffset, 1.0);
        vec4 mvPosition = viewMatrix * worldCenter;
        float zoomScale = computeZoomScale(max(1.0, -mvPosition.z), 15.0, 2.15);
        mvPosition.xy += position.xy * aMeta.w * zoomScale;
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
        vec4 tex = sampleAtlasGlyph(uAtlas, vGlyphIdx, vUv);
        float sharp = smoothstep(0.08, 0.44, tex.r);
        float halo = tex.g * 0.38;
        float alpha = clamp((sharp + halo) * vAlpha, 0.0, 1.0);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vColor * (sharp + halo * 0.65), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
