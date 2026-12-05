/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh — Cinematic 3D ASCII Christmas
 * Pure Monospace 32-Glyph ASCII Atlas with Pre-Baked Character Optical Bloom
 */
import * as THREE from 'three';

export const GLYPH_INDEX = {
  DOT: 0,       // .
  COMMA: 1,     // ,
  APOS: 2,      // '
  MINUS: 3,     // -
  TILDE: 4,     // ~
  UNDERSCORE: 5,// _
  COLON: 6,     // :
  PLUS: 7,      // +
  ASTERISK: 8,  // *
  VEE: 9,       // V
  CROSS_X: 10,  // X
  SLASH: 11,    // /
  BSLASH: 12,   // \
  CARET: 13,    // ^
  CAP_A: 14,    // A
  PIPE: 15,     // |
  TRUNK_H: 16,  // H
  LOWER_O: 17,  // o
  ZERO: 18,     // 0
  CAP_O: 19,    // O
  AT: 20,       // @
  AMP: 21,      // &
  PERCENT: 22,  // %
  HASH: 23,     // #
  DOLLAR: 24,   // $
  EIGHT: 25,    // 8
  EQUALS: 26,   // =
  SEMI: 27,     // ;
  BACKTICK: 28, // `
  QUOTE: 29,    // "
  CAP_M: 30,    // M
  STAR_CHAR: 31 // * (bold accent)
};

const ATLAS_CHARS = [
  '.', ',', "'", '-', '~', '_', ':', '+',
  '*', 'V', 'X', '/', '\\', '^', 'A', '|',
  'H', 'o', '0', 'O', '@', '&', '%', '#',
  '$', '8', '=', ';', '`', '"', 'M', '*',
];

export function createAsciiAtlasTexture(maxAnisotropy = 4) {
  const cols = 8;
  const rows = 4;
  const cellSize = 128;
  const width = cols * cellSize;   // 1024
  const height = rows * cellSize;  // 512

  // Layer 1: Crisp unblurred ASCII character strokes
  const sharpCanvas = document.createElement('canvas');
  sharpCanvas.width = width;
  sharpCanvas.height = height;
  const sCtx = sharpCanvas.getContext('2d');

  // Layer 2: Soft pre-baked Gaussian character bloom halo
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = width;
  glowCanvas.height = height;
  const gCtx = glowCanvas.getContext('2d');

  const fontSize = 78;
  const setupCtx = (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fontSize}px "JetBrains Mono", "Cascadia Mono", "Consolas", "Courier New", monospace`;
  };
  setupCtx(sCtx);
  setupCtx(gCtx);
  sCtx.lineWidth = 1.4;

  gCtx.shadowColor = '#ffffff';
  gCtx.shadowBlur = 14;

  for (let i = 0; i < ATLAS_CHARS.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = col * cellSize + cellSize * 0.5;
    const cy = row * cellSize + cellSize * 0.52;
    const char = ATLAS_CHARS[i];

    if (i === GLYPH_INDEX.STAR_CHAR) {
      sCtx.save();
      sCtx.font = `800 ${fontSize + 8}px "JetBrains Mono", "Cascadia Mono", "Consolas", "Courier New", monospace`;
      sCtx.fillText(char, cx, cy);
      sCtx.strokeText(char, cx, cy);
      sCtx.restore();

      gCtx.save();
      gCtx.font = `800 ${fontSize + 8}px "JetBrains Mono", "Cascadia Mono", "Consolas", "Courier New", monospace`;
      gCtx.fillText(char, cx, cy);
      gCtx.fillText(char, cx, cy);
      gCtx.restore();
    } else {
      sCtx.fillText(char, cx, cy);
      sCtx.strokeText(char, cx, cy);
      // Draw twice into glow buffer for rich optical falloff without hard edges
      gCtx.fillText(char, cx, cy);
      gCtx.fillText(char, cx, cy);
    }
  }

  // Pack crisp stroke into Alpha channel & soft character bloom halo into Red/Green/Blue channels
  const sharpData = sCtx.getImageData(0, 0, width, height).data;
  const glowData = gCtx.getImageData(0, 0, width, height).data;
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = width;
  finalCanvas.height = height;
  const fCtx = finalCanvas.getContext('2d');
  const outImg = fCtx.createImageData(width, height);
  const out = outImg.data;

  for (let p = 0; p < out.length; p += 4) {
    const sharpAlpha = sharpData[p + 3];
    const glowAlpha = glowData[p + 3];
    // R = pre-baked soft bloom halo, G = core boost, A = crisp character stroke
    out[p + 0] = glowAlpha;
    out[p + 1] = Math.min(255, Math.round(sharpAlpha * 0.65 + glowAlpha * 0.35));
    out[p + 2] = 255;
    out[p + 3] = Math.max(sharpAlpha, Math.min(255, glowAlpha));
  }
  // Keep sharp glyph separately in B? Wait: premultiplied or standard RGBA:
  // Even cleaner: R = sharp glyph mask, G = soft bloom halo, B = 255, A = max(sharp, glow)
  for (let p = 0; p < out.length; p += 4) {
    const sharp = sharpData[p + 3];
    const glow = glowData[p + 3];
    out[p + 0] = sharp;
    out[p + 1] = glow;
    out[p + 2] = 255;
    out[p + 3] = Math.max(sharp, glow);
  }
  fCtx.putImageData(outImg, 0, 0);

  const texture = new THREE.CanvasTexture(finalCanvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  return texture;
}
