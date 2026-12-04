/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh
 */
import { GLYPH_INDEX } from './asciiAtlas.js';

function createRng(seed = 20251225) {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateTreeData(quality = 'high') {
  const rng = createRng(421225);
  const density = quality === 'high' ? 1.0 : quality === 'medium' ? 0.68 : 0.46;

  const foliagePositions = [];
  const foliageNormals = [];
  const foliageMeta = []; // x: exposure, y: radialFactor, z: seed, w: frostFactor

  const trunkPositions = [];
  const trunkNormals = [];
  const trunkMeta = [];

  const ornamentCandidates = [];
  const fairyLights = [];

  const treeBaseY = 1.44;
  const treeTopY = 7.72;
  const treeHeight = treeTopY - treeBaseY;
  const maxRadius = 2.72;
  const tierCount = quality === 'low' ? 16 : 19;

  const pushFoliage = (x, y, z, nx, ny, nz, exposure, radialFactor, frostFactor) => {
    const len = Math.hypot(nx, ny, nz) || 1;
    foliagePositions.push(x, y, z);
    foliageNormals.push(nx / len, ny / len, nz / len);
    foliageMeta.push(exposure, radialFactor, rng(), frostFactor);
  };

  const envelopeRadius = (h) => {
    const baseTaper = Math.pow(Math.max(0, 1 - h), 0.84);
    const tierBreath = 0.94 + 0.07 * Math.sin(h * Math.PI * 7.0);
    return maxRadius * baseTaper * tierBreath + 0.14 * (1 - h);
  };

  // 1. Primary tiered whorls + lateral sub-branches + volumetric needles
  for (let tier = 0; tier < tierCount; tier++) {
    const h = tier / (tierCount - 1);
    const tierY = treeBaseY + Math.pow(h, 0.95) * (treeHeight - 0.35);
    const tierRadius = envelopeRadius(h);

    const branchCount = Math.max(5, Math.round((15 - h * 9.5) * (0.75 + 0.25 * density)));
    const goldenOffset = tier * 2.3999632;

    for (let b = 0; b < branchCount; b++) {
      const baseAngle = goldenOffset + (b / branchCount) * Math.PI * 2 + (rng() - 0.5) * 0.22;
      const cosA = Math.cos(baseAngle);
      const sinA = Math.sin(baseAngle);
      const perpX = -sinA;
      const perpZ = cosA;

      const branchLen = tierRadius * (0.86 + rng() * 0.24);
      const droopAmp = branchLen * (0.22 + 0.08 * (1 - h));
      const tipLift = branchLen * 0.11;

      const primarySteps = Math.max(7, Math.round((9 + branchLen * 5.2) * (0.62 + 0.38 * density)));

      for (let s = 0; s < primarySteps; s++) {
        const t = s / (primarySteps - 1);
        const r = 0.12 + branchLen * t;
        const yCurve = -droopAmp * Math.sin(t * Math.PI * 0.72) + tipLift * Math.pow(t, 2.3);
        const bx = r * cosA;
        const bz = r * sinA;
        const by = tierY + yCurve;

        const baseRings = t > 0.2 ? (t < 0.85 ? 5 : 4) : 3;
        const needleRingCount = Math.max(2, Math.round(baseRings * (0.55 + 0.45 * density)));
        const ringSpread = (0.095 + 0.12 * (1 - h * 0.5)) * (1.0 - 0.32 * t);

        for (let n = 0; n < needleRingCount; n++) {
          const spiralAngle = s * 1.9 + (n * Math.PI * 2) / needleRingCount + rng() * 0.45;
          const offSide = Math.cos(spiralAngle) * ringSpread * (0.65 + rng() * 0.55);
          const offUp = Math.sin(spiralAngle) * ringSpread * 0.72;
          const offAlong = (rng() - 0.5) * 0.09;

          const px = bx + perpX * offSide + cosA * offAlong;
          const pz = bz + perpZ * offSide + sinA * offAlong;
          const py = by + offUp;

          const radialRatio = Math.min(1.0, Math.hypot(px, pz) / (tierRadius + 0.001));
          const nx = px * 0.7 + perpX * offSide * 2.2;
          const ny = 0.32 + Math.max(0, offUp * 2.5);
          const nz = pz * 0.7 + perpZ * offSide * 2.2;

          const frost = Math.max(0, Math.min(1, (t - 0.45) * 1.45 * (offUp > 0 ? 1.0 : 0.35)));
          pushFoliage(px, py, pz, nx, ny, nz, t, radialRatio, frost);
        }

        // Secondary lateral branchlets
        if (s >= 2 && s <= primarySteps - 2 && s % 2 === 0 && branchLen > 0.55) {
          const latLen = branchLen * (0.38 - 0.22 * t) * (0.85 + rng() * 0.3);
          const latSteps = Math.max(4, Math.round(latLen * 7.2 * (0.65 + 0.35 * density)));

          for (const side of [-1, 1]) {
            const yaw = baseAngle + side * (0.62 + rng() * 0.26);
            const lCos = Math.cos(yaw);
            const lSin = Math.sin(yaw);
            const lPerpX = -lSin;
            const lPerpZ = lCos;

            for (let ls = 1; ls < latSteps; ls++) {
              const lt = ls / (latSteps - 1);
              const lr = latLen * lt;
              const lx = bx + lCos * lr;
              const lz = bz + lSin * lr;
              const ly = by - lr * 0.14 + Math.pow(lt, 2.0) * 0.06;

              const needlesPerStep = density < 0.6 ? 2 : lt < 0.75 ? 3 : 2;
              const spread = 0.085 * (1.0 - 0.35 * lt);

              for (let ln = 0; ln < needlesPerStep; ln++) {
                const a2 = ls * 2.2 + (ln * Math.PI * 2) / needlesPerStep + rng() * 0.4;
                const sOff = Math.cos(a2) * spread;
                const uOff = Math.sin(a2) * spread * 0.75;

                const fx = lx + lPerpX * sOff;
                const fz = lz + lPerpZ * sOff;
                const fy = ly + uOff;

                const radialRatio = Math.min(1.0, Math.hypot(fx, fz) / (tierRadius + 0.001));
                const exposure = Math.min(1.0, 0.35 + t * 0.45 + lt * 0.35);
                const frost = Math.max(0, Math.min(1, (exposure - 0.52) * 1.5 * (uOff >= 0 ? 1.0 : 0.3)));

                pushFoliage(
                  fx,
                  fy,
                  fz,
                  fx * 0.65 + lCos * 0.45,
                  0.38 + Math.max(0, uOff * 2.0),
                  fz * 0.65 + lSin * 0.45,
                  exposure,
                  radialRatio,
                  frost
                );
              }

              if (ls === latSteps - 1 && tier >= 1 && tier <= tierCount - 3) {
                ornamentCandidates.push({ x: lx, y: ly - 0.06, z: lz, h });
              }
            }
          }
        }

        if (s === primarySteps - 1 && tier >= 0 && tier <= tierCount - 2) {
          ornamentCandidates.push({ x: bx, y: by - 0.07, z: bz, h });
        }
      }
    }

    // Inner volumetric pine core per tier in pure ASCII
    const coreCount = Math.round((105 * (1 - h * 0.55) + 26) * (0.55 + 0.45 * density));
    for (let c = 0; c < coreCount; c++) {
      const cAngle = rng() * Math.PI * 2;
      const cRadius = (0.08 + rng() * 0.56) * tierRadius;
      const cx = Math.cos(cAngle) * cRadius;
      const cz = Math.sin(cAngle) * cRadius;
      const cy = tierY + (rng() - 0.5) * 0.48;
      pushFoliage(
        cx,
        cy,
        cz,
        Math.cos(cAngle),
        0.18,
        Math.sin(cAngle),
        0.12 + rng() * 0.25,
        cRadius / (tierRadius + 0.001),
        0.0
      );
    }
  }

  // 2. Crown apex spire tuft
  const crownCount = Math.round(380 * (0.65 + 0.35 * density));
  for (let i = 0; i < crownCount; i++) {
    const t = i / crownCount;
    const y = treeTopY - 0.52 + t * 0.72;
    const r = (1 - t) * 0.34 + 0.02;
    const a = i * 2.3999632 + (rng() - 0.5) * 0.3;
    const rr = r * (0.35 + rng() * 0.65);
    const px = Math.cos(a) * rr;
    const pz = Math.sin(a) * rr;
    pushFoliage(px, y, pz, Math.cos(a), 0.6, Math.sin(a), 0.65 + 0.35 * t, 0.85, 0.35 * t);
  }

  // 3. Textured ASCII Bark Trunk (bold & grounded into pedestal stand)
  const trunkTop = treeTopY - 0.4;
  const trunkSteps = 64;
  for (let s = 0; s < trunkSteps; s++) {
    const ht = s / (trunkSteps - 1);
    const y = 0.25 + ht * (trunkTop - 0.25);
    const rBase = 0.34 * (1 - ht * 0.78) + (ht < 0.14 ? (0.14 - ht) * 0.85 : 0);
    const ringCount = Math.max(8, Math.round((ht < 0.18 ? 30 : 22) * (1 - ht * 0.5)));
    for (let k = 0; k < ringCount; k++) {
      const a = (k / ringCount) * Math.PI * 2 + s * 0.27;
      const r = rBase * (0.88 + rng() * 0.16);
      trunkPositions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      trunkNormals.push(Math.cos(a), 0.1, Math.sin(a));
      trunkMeta.push(ht, rng(), k % 2, 0);
    }
  }

  // 4. 3D ASCII Spherical Ornament Clusters (pure ASCII @, O, 0, o, *)
  for (let i = ornamentCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ornamentCandidates[i], ornamentCandidates[j]] = [ornamentCandidates[j], ornamentCandidates[i]];
  }

  const ornamentAnchors = [];
  const minDistSq = 0.48 * 0.48;
  const maxOrnaments = quality === 'low' ? 48 : 66;
  for (const cand of ornamentCandidates) {
    if (ornamentAnchors.length >= maxOrnaments) break;
    if (cand.h < 0.05 || cand.h > 0.9) continue;
    let tooClose = false;
    for (const placed of ornamentAnchors) {
      const dx = cand.x - placed.x;
      const dy = cand.y - placed.y;
      const dz = cand.z - placed.z;
      if (dx * dx + dy * dy + dz * dz < minDistSq) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      const isGold = ornamentAnchors.length % 2 === 0 ? rng() > 0.15 : rng() > 0.78;
      ornamentAnchors.push({
        x: cand.x * 1.07,
        y: cand.y,
        z: cand.z * 1.07,
        radius: (0.135 + rng() * 0.038) * (1.06 - cand.h * 0.28),
        isGold,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  const ornamentPositions = [];
  const ornamentNormals = [];
  const ornamentMeta = []; // x: isGold, y: phase, z: glyphIdx, w: scale

  const sphereSamples = quality === 'low' ? 14 : 18;
  const goldenRatio = (1 + Math.sqrt(5)) / 2;
  for (const bauble of ornamentAnchors) {
    // Small brass cap '+' right above bauble
    ornamentPositions.push(bauble.x, bauble.y + bauble.radius * 1.12, bauble.z);
    ornamentNormals.push(0, 1, 0);
    ornamentMeta.push(1.0, bauble.phase, GLYPH_INDEX.PLUS, 0.075);

    for (let k = 0; k < sphereSamples; k++) {
      const yUnit = 1 - (k / (sphereSamples - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const theta = (2 * Math.PI * k) / goldenRatio + bauble.phase;
      const nx = Math.cos(theta) * radiusAtY;
      const ny = yUnit;
      const nz = Math.sin(theta) * radiusAtY;

      // Pick ASCII character by latitude / specular role
      let gIdx = GLYPH_INDEX.CAP_O;
      if (ny > 0.65) gIdx = GLYPH_INDEX.ASTERISK;
      else if (ny > 0.25) gIdx = GLYPH_INDEX.AT;
      else if (ny > -0.35) gIdx = k % 2 === 0 ? GLYPH_INDEX.ZERO : GLYPH_INDEX.CAP_O;
      else gIdx = GLYPH_INDEX.LOWER_O;

      ornamentPositions.push(
        bauble.x + nx * bauble.radius,
        bauble.y + ny * bauble.radius,
        bauble.z + nz * bauble.radius
      );
      ornamentNormals.push(nx, ny, nz);
      ornamentMeta.push(bauble.isGold ? 1.0 : 0.0, bauble.phase, gIdx, 0.098);
    }
  }

  // 5. Pure 3D ASCII Starburst Lattice at Apex (built from *, +, #, X, /, \, ^, A)
  const apexStarY = treeTopY + 0.56;
  const starPositions = [];
  const starMeta = []; // x: glyphIdx, y: brightness, z: phase, w: scale

  const pushStarGlyph = (x, y, z, gIdx, brightness, scale) => {
    starPositions.push(x, y, z);
    starMeta.push(gIdx, brightness, rng() * Math.PI * 2, scale);
  };

  // Dense core
  pushStarGlyph(0, 0, 0, GLYPH_INDEX.HASH, 1.35, 0.19);
  pushStarGlyph(0, 0, 0.07, GLYPH_INDEX.STAR_CHAR, 1.4, 0.17);
  pushStarGlyph(0, 0, -0.07, GLYPH_INDEX.STAR_CHAR, 1.4, 0.17);

  // 5 main star rays in XY plane + 3D depth ridges along Z
  for (let p = 0; p < 5; p++) {
    const angle = (p * Math.PI * 2) / 5 + Math.PI / 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const armSteps = 6;
    for (let s = 1; s <= armSteps; s++) {
      const frac = s / armSteps;
      const dist = 0.09 + frac * 0.44;
      const x = dx * dist;
      const y = dy * dist;

      let gIdx = GLYPH_INDEX.ASTERISK;
      if (s === 1) gIdx = GLYPH_INDEX.HASH;
      else if (s === 2) gIdx = GLYPH_INDEX.CROSS_X;
      else if (s <= 4) gIdx = GLYPH_INDEX.PLUS;
      else if (p === 0) gIdx = GLYPH_INDEX.CARET;
      else gIdx = GLYPH_INDEX.ASTERISK;

      const bright = 1.32 - frac * 0.28;
      const scale = 0.145 - frac * 0.04;
      pushStarGlyph(x, y, 0, gIdx, bright, scale);

      // Tapered 3D depth bevel glyphs front & back for full 360-degree look
      if (s <= 3) {
        const zOff = (1 - s / 4) * 0.14;
        pushStarGlyph(x * 0.72, y * 0.72, zOff, GLYPH_INDEX.PLUS, 1.12, 0.11);
        pushStarGlyph(x * 0.72, y * 0.72, -zOff, GLYPH_INDEX.PLUS, 1.12, 0.11);
      }
    }

    // Inner valley points between rays
    const vAngle = angle + Math.PI / 5;
    pushStarGlyph(Math.cos(vAngle) * 0.18, Math.sin(vAngle) * 0.18, 0.04, GLYPH_INDEX.PLUS, 1.15, 0.125);
    pushStarGlyph(Math.cos(vAngle) * 0.18, Math.sin(vAngle) * 0.18, -0.04, GLYPH_INDEX.PLUS, 1.15, 0.125);
  }

  // Orthogonal cross-star arms in ZY plane so star stays full when viewed edge-on
  for (const zSign of [-1, 1]) {
    for (let s = 1; s <= 4; s++) {
      const dist = s * 0.09;
      pushStarGlyph(0, 0, zSign * dist, s < 3 ? GLYPH_INDEX.CROSS_X : GLYPH_INDEX.ASTERISK, 1.15, 0.12);
    }
  }

  // 6. Pure ASCII Fairy Lights (*, +)
  const spiralLoops = 8.5;
  const garlandPoints = quality === 'low' ? 190 : 280;
  for (let i = 0; i < garlandPoints; i++) {
    const h = i / (garlandPoints - 1);
    const y = treeBaseY + 0.1 + h * (treeHeight - 0.45);
    const angle = h * spiralLoops * Math.PI * 2;
    const sag = Math.sin(h * spiralLoops * Math.PI * 6) * 0.055;
    const r = envelopeRadius(h) * (1.01 + Math.sin(i * 1.3) * 0.04);

    fairyLights.push({
      x: Math.cos(angle) * r,
      y: y + sag,
      z: Math.sin(angle) * r,
      phase: rng() * Math.PI * 2,
      speed: 1.1 + rng() * 1.8,
      warmth: rng(),
      size: 0.145 + rng() * 0.065,
      glyphIdx: i % 3 === 0 ? GLYPH_INDEX.PLUS : GLYPH_INDEX.ASTERISK,
    });
  }

  const emberCount = quality === 'low' ? 75 : 120;
  for (let i = 0; i < emberCount; i++) {
    const h = 0.06 + rng() * 0.86;
    const y = treeBaseY + h * (treeHeight - 0.35);
    const angle = rng() * Math.PI * 2;
    const r = envelopeRadius(h) * (0.45 + rng() * 0.42);
    fairyLights.push({
      x: Math.cos(angle) * r,
      y,
      z: Math.sin(angle) * r,
      phase: rng() * Math.PI * 2,
      speed: 0.9 + rng() * 1.6,
      warmth: 0.4 + rng() * 0.6,
      size: 0.1 + rng() * 0.055,
      glyphIdx: rng() > 0.45 ? GLYPH_INDEX.ASTERISK : GLYPH_INDEX.PLUS,
    });
  }

  // 7. Pure ASCII Ground Snow Contour Rings (~, -, _, ., ,, *, +)
  const groundPositions = [];
  const groundMeta = []; // x: glyphIdx, y: radialDist, z: seed, w: scale
  const groundGlyphSet = [
    GLYPH_INDEX.TILDE,
    GLYPH_INDEX.MINUS,
    GLYPH_INDEX.UNDERSCORE,
    GLYPH_INDEX.DOT,
    GLYPH_INDEX.COMMA,
    GLYPH_INDEX.ASTERISK,
    GLYPH_INDEX.PLUS,
  ];
  const groundCount = quality === 'high' ? 760 : quality === 'medium' ? 520 : 340;
  for (let i = 0; i < groundCount; i++) {
    const ringBias = Math.pow(rng(), 0.72);
    const r = 0.55 + ringBias * 8.2;
    const a = rng() * Math.PI * 2;
    const rippleY = 0.03 + 0.025 * Math.sin(r * 2.1 + a * 2.0);
    const gIdx =
      r < 3.6 && rng() > 0.72
        ? (rng() > 0.5 ? GLYPH_INDEX.ASTERISK : GLYPH_INDEX.DOT)
        : groundGlyphSet[Math.floor(rng() * 5)];

    groundPositions.push(Math.cos(a) * r, rippleY, Math.sin(a) * r);
    groundMeta.push(gIdx, r, rng(), 0.105 + rng() * 0.065);
  }

  // 8. Pure 3D ASCII Wrapped Gift Boxes with Ribbons & Bows under the tree
  const giftPositions = [];
  const giftNormals = [];
  const giftMeta = []; // x: glyphIdx, y: paletteId (0..3), z: isRibbon (0 or 1), w: scale
  const giftBoxIds = [];

  const giftSpecs = [
    { r: 2.02, a: 0.32, w: 0.78, h: 0.52, d: 0.68, rot: 0.42, pal: 0 },
    { r: 2.38, a: 1.18, w: 0.62, h: 0.60, d: 0.58, rot: -0.35, pal: 1 },
    { r: 2.10, a: 2.05, w: 0.72, h: 0.46, d: 0.72, rot: 0.85, pal: 2 },
    { r: 2.46, a: 2.95, w: 0.68, h: 0.54, d: 0.62, rot: 0.18, pal: 3 },
    { r: 2.04, a: 3.85, w: 0.78, h: 0.48, d: 0.62, rot: -0.62, pal: 0 },
    { r: 2.36, a: 4.72, w: 0.58, h: 0.62, d: 0.56, rot: 0.54, pal: 1 },
    { r: 2.18, a: 5.52, w: 0.70, h: 0.44, d: 0.66, rot: -0.22, pal: 3 },
    { r: 2.74, a: 0.76, w: 0.54, h: 0.40, d: 0.52, rot: 0.68, pal: 2 },
  ];

  const activeGifts = quality === 'low' ? giftSpecs.slice(0, 6) : giftSpecs;
  const giftStep = quality === 'low' ? 0.095 : 0.080;
  const giftBoxes = [];

  for (let boxIndex = 0; boxIndex < activeGifts.length; boxIndex++) {
    const g = activeGifts[boxIndex];
    const cx = Math.cos(g.a) * g.r;
    const cz = Math.sin(g.a) * g.r;
    const cosR = Math.cos(g.rot);
    const sinR = Math.sin(g.rot);

    giftBoxes.push({
      id: boxIndex,
      x: cx,
      y: 0.04,
      z: cz,
      w: g.w,
      h: g.h,
      d: g.d,
      rot: g.rot,
      pal: g.pal,
    });

    const pushBoxGlyph = (lx, ly, lz, lnx, lny, lnz, gIdx, isRibbon, scale = 0.086) => {
      const wx = cx + lx * cosR - lz * sinR;
      const wz = cz + lx * sinR + lz * cosR;
      const wy = 0.04 + ly;

      const wnx = lnx * cosR - lnz * sinR;
      const wnz = lnx * sinR + lnz * cosR;

      giftPositions.push(wx, wy, wz);
      giftNormals.push(wnx, lny, wnz);
      giftMeta.push(gIdx, g.pal, isRibbon ? 1.0 : 0.0, scale);
      giftBoxIds.push(boxIndex);
    };

    const nxCount = Math.max(4, Math.round(g.w / giftStep));
    const nyCount = Math.max(3, Math.round(g.h / giftStep));
    const nzCount = Math.max(4, Math.round(g.d / giftStep));

    // Four vertical walls
    for (let iy = 0; iy <= nyCount; iy++) {
      const fy = iy / nyCount;
      const ly = fy * g.h;
      const isTopEdge = iy === nyCount;

      // Front & Back (+/- Z)
      for (const sz of [-1, 1]) {
        const lz = sz * g.d * 0.5;
        for (let ix = 0; ix <= nxCount; ix++) {
          const fx = ix / nxCount - 0.5;
          const lx = fx * g.w;
          const isCorner = ix === 0 || ix === nxCount;
          const isRibbon = Math.abs(lx) < 0.078;

          let gIdx = GLYPH_INDEX.HASH;
          if (isRibbon) gIdx = isTopEdge ? GLYPH_INDEX.ASTERISK : GLYPH_INDEX.PIPE;
          else if (isCorner) gIdx = isTopEdge ? GLYPH_INDEX.PLUS : GLYPH_INDEX.PIPE;
          else if (isTopEdge) gIdx = GLYPH_INDEX.EQUALS;
          else gIdx = (ix + iy) % 2 === 0 ? GLYPH_INDEX.PERCENT : GLYPH_INDEX.HASH;

          pushBoxGlyph(lx, ly, lz, 0, isTopEdge ? 0.45 : 0, sz, gIdx, isRibbon);
        }
      }

      // Left & Right (+/- X)
      for (const sx of [-1, 1]) {
        const lx = sx * g.w * 0.5;
        for (let iz = 1; iz < nzCount; iz++) {
          const fz = iz / nzCount - 0.5;
          const lz = fz * g.d;
          const isRibbon = Math.abs(lz) < 0.078;

          let gIdx = GLYPH_INDEX.PERCENT;
          if (isRibbon) gIdx = isTopEdge ? GLYPH_INDEX.ASTERISK : GLYPH_INDEX.PIPE;
          else if (isTopEdge) gIdx = GLYPH_INDEX.EQUALS;
          else gIdx = (iz + iy) % 2 === 0 ? GLYPH_INDEX.HASH : GLYPH_INDEX.CROSS_X;

          pushBoxGlyph(lx, ly, lz, sx, isTopEdge ? 0.45 : 0, 0, gIdx, isRibbon);
        }
      }
    }

    // Top lid fill + cross ribbon
    for (let ix = 1; ix < nxCount; ix++) {
      const lx = (ix / nxCount - 0.5) * g.w;
      for (let iz = 1; iz < nzCount; iz++) {
        const lz = (iz / nzCount - 0.5) * g.d;
        const onRibbonX = Math.abs(lx) < 0.082;
        const onRibbonZ = Math.abs(lz) < 0.082;
        const isRibbon = onRibbonX || onRibbonZ;
        const gIdx = isRibbon
          ? (onRibbonX && onRibbonZ ? GLYPH_INDEX.ASTERISK : GLYPH_INDEX.EQUALS)
          : ((ix + iz) % 2 === 0 ? GLYPH_INDEX.HASH : GLYPH_INDEX.PERCENT);
        pushBoxGlyph(lx, g.h, lz, 0, 1, 0, gIdx, isRibbon, 0.084);
      }
    }

    // 3D ASCII Bow on top center
    pushBoxGlyph(0, g.h + 0.07, 0, 0, 1, 0, GLYPH_INDEX.ASTERISK, true, 0.115);
    pushBoxGlyph(-0.085, g.h + 0.08, 0.02, -0.4, 0.9, 0.1, GLYPH_INDEX.AT, true, 0.095);
    pushBoxGlyph(0.085, g.h + 0.08, -0.02, 0.4, 0.9, -0.1, GLYPH_INDEX.AT, true, 0.095);
    pushBoxGlyph(0.02, g.h + 0.08, 0.085, 0.1, 0.9, 0.4, GLYPH_INDEX.EIGHT, true, 0.092);
    pushBoxGlyph(-0.02, g.h + 0.08, -0.085, -0.1, 0.9, -0.4, GLYPH_INDEX.EIGHT, true, 0.092);
  }

  // 9. Sculpted 3D ASCII Tree Base (Wooden/Crimson Pedestal Stand + Snow Mound Skirt)
  const basePositions = [];
  const baseNormals = [];
  const baseMeta = []; // x: glyphIdx, y: type (0=snow mound, 1=stand wood, 2=gold rim), z: radialDist, w: scale

  // Pedestal tree stand / planter pot around trunk (y = 0.06 .. 0.76)
  const standRings = 10;
  for (let iy = 0; iy < standRings; iy++) {
    const fy = iy / (standRings - 1);
    const y = 0.06 + fy * 0.70;
    const r = 0.50 + fy * 0.14;
    const segs = 32;
    const isRim = iy === standRings - 1 || iy === 0;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2 + iy * 0.11;
      const gIdx = isRim
        ? (k % 2 === 0 ? GLYPH_INDEX.EQUALS : GLYPH_INDEX.ASTERISK)
        : (k % 2 === 0 ? GLYPH_INDEX.HASH : GLYPH_INDEX.TRUNK_H);
      basePositions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      baseNormals.push(Math.cos(a), isRim ? 0.45 : 0.12, Math.sin(a));
      baseMeta.push(gIdx, isRim ? 2.0 : 1.0, r, isRim ? 0.105 : 0.114);
    }
  }

  // Sloped 3D ASCII Snow Mound / Skirt grounding the stand and gift boxes (r = 0.56 .. 3.65)
  const snowMoundCount = quality === 'high' ? 1050 : quality === 'medium' ? 740 : 480;
  const moundGlyphs = [
    GLYPH_INDEX.HASH,
    GLYPH_INDEX.PERCENT,
    GLYPH_INDEX.TILDE,
    GLYPH_INDEX.EQUALS,
    GLYPH_INDEX.MINUS,
    GLYPH_INDEX.ASTERISK,
  ];
  for (let i = 0; i < snowMoundCount; i++) {
    const frac = Math.pow(rng(), 0.68);
    const r = 0.58 + frac * 2.85;
    const a = rng() * Math.PI * 2;
    const drift = 0.025 * Math.sin(a * 3.0 + r * 2.2);
    const y = Math.max(0.015, 0.24 * Math.pow(1.0 - frac, 1.35) + drift);
    const gIdx =
      r < 1.8 && rng() > 0.45
        ? (rng() > 0.5 ? GLYPH_INDEX.HASH : GLYPH_INDEX.TILDE)
        : moundGlyphs[Math.floor(rng() * moundGlyphs.length)];

    basePositions.push(Math.cos(a) * r, y, Math.sin(a) * r);
    baseNormals.push(Math.cos(a) * 0.25, 0.96, Math.sin(a) * 0.25);
    baseMeta.push(gIdx, 0.0, r, 0.105 + rng() * 0.045);
  }

  return {
    foliage: {
      count: foliagePositions.length / 3,
      positions: new Float32Array(foliagePositions),
      normals: new Float32Array(foliageNormals),
      meta: new Float32Array(foliageMeta),
    },
    trunk: {
      count: trunkPositions.length / 3,
      positions: new Float32Array(trunkPositions),
      normals: new Float32Array(trunkNormals),
      meta: new Float32Array(trunkMeta),
    },
    ornamentCloud: {
      count: ornamentPositions.length / 3,
      positions: new Float32Array(ornamentPositions),
      normals: new Float32Array(ornamentNormals),
      meta: new Float32Array(ornamentMeta),
    },
    starCloud: {
      count: starPositions.length / 3,
      positions: new Float32Array(starPositions),
      meta: new Float32Array(starMeta),
    },
    groundCloud: {
      count: groundPositions.length / 3,
      positions: new Float32Array(groundPositions),
      meta: new Float32Array(groundMeta),
    },
    giftCloud: {
      count: giftPositions.length / 3,
      positions: new Float32Array(giftPositions),
      normals: new Float32Array(giftNormals),
      meta: new Float32Array(giftMeta),
      boxIds: new Float32Array(giftBoxIds),
    },
    giftBoxes,
    baseCloud: {
      count: basePositions.length / 3,
      positions: new Float32Array(basePositions),
      normals: new Float32Array(baseNormals),
      meta: new Float32Array(baseMeta),
    },
    fairyLights,
    apexStarY,
    treeBaseY,
    treeTopY,
  };
}
