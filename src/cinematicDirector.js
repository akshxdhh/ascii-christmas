/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh
 * Audio-Synchronized 5-Scene Cinematic Story Director: "The Last Christmas Star"
 */
import * as THREE from 'three';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class CinematicDirector {
  constructor({ subtitleEl, onRevealComplete }) {
    this.subtitleEl = subtitleEl;
    this.onRevealComplete = onRevealComplete;

    this.active = false;
    this.completed = false;
    this.audioStartTime = 0;
    this.timeline = null;
    this.lastCueId = null;

    this.camPos = new THREE.Vector3();
    this.camTarget = new THREE.Vector3();
    this.tmpVecA = new THREE.Vector3();
    this.tmpVecB = new THREE.Vector3();
  }

  start(audioStartTime, timeline) {
    this.active = true;
    this.completed = false;
    this.audioStartTime = audioStartTime;
    this.timeline = timeline;
    this.lastCueId = null;
    if (this.subtitleEl) {
      this.subtitleEl.textContent = '';
      this.subtitleEl.classList.remove('is-visible', 'is-emphasis');
    }
  }

  skip(materials, camera, controls, treeGroup, defaultZ) {
    this.active = false;
    this.completed = true;
    if (this.subtitleEl) {
      this.subtitleEl.textContent = '';
      this.subtitleEl.classList.remove('is-visible', 'is-emphasis');
    }
    this.applyFinalState(materials);
    camera.position.set(0, 4.45, defaultZ);
    controls.target.set(0, 4.42, 0);
    controls.enabled = true;
    controls.update();
    this.onRevealComplete?.();
  }

  applyFinalState(m) {
    m.skyMat.uniforms.uSkyBrightness.value = 1.0;
    m.starfieldMat.uniforms.uStarFieldAlpha.value = 1.0;
    m.snowMat.uniforms.uSnowIntensity.value = 1.0;
    m.starMat.uniforms.uStarAwaken.value = 1.0;
    m.cascadeMat.uniforms.uCascadeProgress.value = 0.0;
    m.cascadeMat.uniforms.uCascadeFade.value = 0.0;
    m.foliageMat.uniforms.uCreation.value = 1.0;
    m.foliageMat.uniforms.uStarWarmthBoost.value = 1.0;
    m.trunkMat.uniforms.uCreation.value = 1.0;
    m.ornamentMat.uniforms.uCreation.value = 1.0;
    m.giftMat.uniforms.uCreation.value = 1.0;
    m.baseMat.uniforms.uCreation.value = 1.0;
    m.fairyMat.uniforms.uLightsProgress.value = 1.0;
    m.groundMat.uniforms.uGroundReveal.value = 1.0;
  }

  update(audioTime, delta, m, camera, controls, treeGroup, defaultZ) {
    if (!this.active || !this.timeline) {
      return { rotSpeed: 0.18, isIntroActive: false };
    }

    const t = Math.max(0, audioTime - this.audioStartTime);
    const s = this.timeline.sceneStarts;
    const cues = this.timeline.cues;
    const silenceStart = this.timeline.climaxSilenceStart;
    const surgeStart = this.timeline.climaxSurgeStart;
    const finalRevealCueStart = this.timeline.merryVisualAt;

    // Update synchronized narration subtitle from exact measured audio cue timestamps
    let activeCue = null;
    for (const cue of cues) {
      if (t >= cue.start - 0.08 && t <= cue.end + 0.18) {
        activeCue = cue;
        break;
      }
    }

    if (this.subtitleEl) {
      if (activeCue) {
        if (this.lastCueId !== activeCue.id) {
          this.subtitleEl.textContent = activeCue.text;
          this.subtitleEl.classList.toggle('is-emphasis', Boolean(activeCue.emphasis));
          this.subtitleEl.classList.add('is-visible');
          this.lastCueId = activeCue.id;
        }
      } else if (this.lastCueId !== null) {
        this.subtitleEl.classList.remove('is-visible');
        this.lastCueId = null;
      }
    }

    // Exact scene progress scalars synced to narration scene timestamps
    const s1FadeIn = smoothstep(0.15, 2.2, t);
    const s2P = smoothstep(s[2], s[3], t);
    const s3P = smoothstep(s[3], s[4], t);
    const s4P = smoothstep(s[4], s[5], t);
    const s5PullbackP = smoothstep(s[5], silenceStart, t);
    const starClimaxPulse =
      smoothstep(silenceStart + 0.1, surgeStart + 0.25, t) *
      (1.0 - smoothstep(finalRevealCueStart + 0.8, finalRevealCueStart + 3.0, t) * 0.65);

    // 1. Atmosphere & Snow (brightens softly during star climax)
    m.skyMat.uniforms.uSkyBrightness.value = lerp(0.0, 0.55, s1FadeIn) + 0.45 * s4P;
    m.starfieldMat.uniforms.uStarFieldAlpha.value = lerp(0.0, 0.85, s1FadeIn) + 0.15 * s4P;
    m.snowMat.uniforms.uSnowIntensity.value =
      lerp(0.0, 0.48, smoothstep(0.6, 2.5, t)) + 0.52 * s4P + 0.30 * starClimaxPulse;

    // 2. Scene 2: The Star awakens -> peaks on "Wonder." (cue 05) -> blazes on Scene 5 Silence/Climax
    const wonderCue = cues[4]; // "Wonder."
    const wonderBoost = wonderCue
      ? smoothstep(wonderCue.start - 0.2, wonderCue.end + 0.15, t) * (1.0 - s4P * 0.65)
      : 0;
    const starAwaken =
      smoothstep(s[2], s[2] + 1.8, t) *
      (1.0 + 0.44 * wonderBoost + 0.25 * Math.sin(s3P * Math.PI) + 0.92 * starClimaxPulse);
    m.starMat.uniforms.uStarAwaken.value = starAwaken;

    // 3. Scene 3: The Awakening golden cascade
    const cascadeP = smoothstep(s[3], s[4] + 0.8, t);
    const cascadeFade = 1.0 - smoothstep(s[4] + 1.2, s[5], t);
    m.cascadeMat.uniforms.uCascadeProgress.value = cascadeP;
    m.cascadeMat.uniforms.uCascadeFade.value = cascadeFade;

    // 4. Scene 4: The Creation — particle construction of the existing 3D ASCII tree
    const creationP = smoothstep(s[4] + 0.15, s[5] - 0.2, t);
    m.foliageMat.uniforms.uCreation.value = creationP;
    m.foliageMat.uniforms.uStarWarmthBoost.value = 0.6 + 0.4 * s4P + 0.72 * starClimaxPulse;
    m.trunkMat.uniforms.uCreation.value = creationP;
    m.ornamentMat.uniforms.uCreation.value = creationP;
    m.giftMat.uniforms.uCreation.value = creationP;
    m.baseMat.uniforms.uCreation.value = creationP;

    const lightsP = smoothstep(s[4] + 0.3, s[5] - 0.35, t);
    m.fairyMat.uniforms.uLightsProgress.value = lightsP;
    m.groundMat.uniforms.uGroundReveal.value = smoothstep(s[4] + 1.4, s[5], t);

    // 5. Smooth Cinematic Camera Choreography across all 5 Scenes
    if (t < s[2]) {
      const p = smoothstep(0, s[2], t);
      this.tmpVecA.set(0, lerp(5.2, 7.2, p), lerp(13.2, 11.4, p));
      this.tmpVecB.set(0, lerp(6.8, 8.0, p), 0);
    } else if (t < s[3]) {
      this.tmpVecA.set(lerp(0, 1.8, s2P), lerp(7.2, 7.9, s2P), lerp(11.4, 9.6, s2P));
      this.tmpVecB.set(0, lerp(8.0, 8.22, s2P), 0);
    } else if (t < s[4]) {
      this.tmpVecA.set(lerp(1.8, 3.6, s3P), lerp(7.9, 6.2, s3P), lerp(9.6, 12.6, s3P));
      this.tmpVecB.set(0, lerp(8.22, 5.2, s3P), 0);
    } else if (t < s[5]) {
      const angle = lerp(0.28, -0.35, s4P);
      const radius = lerp(12.8, 15.6, s4P);
      this.tmpVecA.set(Math.sin(angle) * radius, lerp(6.2, 4.8, s4P), Math.cos(angle) * radius);
      this.tmpVecB.set(0, lerp(5.2, 4.25, s4P), 0);
    } else {
      const startAngle = -0.35;
      const startPos = new THREE.Vector3(Math.sin(startAngle) * 15.6, 4.8, Math.cos(startAngle) * 15.6);
      const endPos = new THREE.Vector3(0, 4.45, defaultZ);
      this.tmpVecA.copy(startPos).lerp(endPos, s5PullbackP);
      this.tmpVecB.set(0, lerp(4.25, 4.42, s5PullbackP), 0);
    }

    const camSmooth = 1.0 - Math.exp(-delta * 3.8);
    camera.position.lerp(this.tmpVecA, camSmooth);
    controls.target.lerp(this.tmpVecB, camSmooth);
    camera.lookAt(controls.target);

    const rotSpeed = 0.04 + 0.14 * s5PullbackP;

    // Trigger MERRY CHRISTMAS visual reveal cleanly synchronized with "Merry Christmas!" audio onset
    if (!this.completed && t >= finalRevealCueStart) {
      this.completed = true;
      this.onRevealComplete?.();
    }

    if (t >= this.timeline.totalDuration + 0.6) {
      this.active = false;
      this.applyFinalState(m);
      controls.enabled = true;
      controls.update();
    }

    return { rotSpeed, isIntroActive: this.active };
  }
}
