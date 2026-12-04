/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh
 * Studio 3-Bus Audio Engine synchronized to User's Final Narration Audio:
 *   - Narration Bus (Original ElevenLabs story.mp3 & merry_christmas.mp3, preserved cleanly)
 *   - SFX Bus (Winter Wind, Distant Christmas Bells, Magical Shimmer)
 *   - Music Bus (Delicate Piano, Celesta, Strings, Choir, Pizzicato, French Horns + Dynamic Ducking)
 */

const NOTE = {
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.00, A2: 110.00, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, E6: 1318.51, G6: 1567.98,
};

const MEDLEY_CHORDS = {
  C: [NOTE.C3, NOTE.E4, NOTE.G4],
  F: [NOTE.F3, NOTE.A3, NOTE.C5],
  G: [NOTE.G2, NOTE.B3, NOTE.D4],
  G7: [NOTE.G2, NOTE.B3, NOTE.F4],
  D7: [NOTE.D3, NOTE.Fs4, NOTE.C5],
  Am: [NOTE.A2, NOTE.C4, NOTE.E4],
  Dm: [NOTE.D3, NOTE.F4, NOTE.A4],
};

// Peaceful post-climax Christmas resolution melody
const PEACEFUL_MELODY = [
  [NOTE.G4, 1.5, 'C', false], [NOTE.A4, 0.5, null, false], [NOTE.G4, 1.0, null, false], [NOTE.E4, 3.0, null, true],
  [NOTE.G4, 1.5, 'C', false], [NOTE.A4, 0.5, null, false], [NOTE.G4, 1.0, null, false], [NOTE.E4, 3.0, null, true],
  [NOTE.D5, 2.0, 'G7', false], [NOTE.D5, 1.0, null, false], [NOTE.B4, 3.0, null, true],
  [NOTE.C5, 2.0, 'C', false], [NOTE.C5, 1.0, null, false], [NOTE.G4, 3.0, null, true],
  [NOTE.A4, 2.0, 'F', false], [NOTE.A4, 1.0, null, false], [NOTE.C5, 1.5, null, false], [NOTE.B4, 0.5, null, false], [NOTE.A4, 1.0, null, false],
  [NOTE.G4, 1.5, 'C', false], [NOTE.A4, 0.5, null, false], [NOTE.G4, 1.0, null, false], [NOTE.E4, 3.0, null, true],
  [NOTE.D5, 2.0, 'G7', false], [NOTE.D5, 1.0, null, false], [NOTE.F5, 1.5, null, false], [NOTE.D5, 0.5, null, false], [NOTE.B4, 1.0, null, false],
  [NOTE.C5, 3.0, 'C', true], [NOTE.E5, 3.0, null, false],
  [NOTE.C5, 1.5, 'C', false], [NOTE.G4, 0.5, null, false], [NOTE.E4, 1.0, null, false],
  [NOTE.G4, 1.5, 'G7', false], [NOTE.F4, 0.5, null, false], [NOTE.D4, 1.0, null, false],
  [NOTE.C4, 4.5, 'C', true],
];

function createHallImpulse(ctx, duration = 3.4, decay = 2.3) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
    }
  }
  return impulse;
}

function createPinkNoiseBuffer(ctx, duration = 4.0) {
  const length = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.1) * 0.42;
  }
  return buf;
}

export class CinematicAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.narrationBus = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicDuckGain = null;

    this.reverbNode = null;
    this.noiseBuffer = null;

    this.volumes = {
      master: 0.92,
      narration: 1.0,
      sfx: 0.46,
      music: 0.56,
    };
    this.muted = false;

    this.manifest = null;
    this.rawStory = null;
    this.rawGreeting = null;
    this.storyBuffer = null;
    this.greetingBuffer = null;
    this.timeline = null;

    this.activeNodes = new Set();
    this.windNodes = null;
    this.medleyTimer = null;
    this.medleyActive = false;
    this.medleyIndex = 0;
    this.nextMedleyTime = 0;
    this.beatSeconds = 0.52;
  }

  async preloadAssets(onProgress) {
    const basePageUrl = new URL(window.location.href);
    basePageUrl.search = '';
    basePageUrl.hash = '';
    if (!basePageUrl.pathname.endsWith('/') && !basePageUrl.pathname.split('/').pop().includes('.')) {
      basePageUrl.pathname += '/';
    }
    const dirUrl = new URL('.', basePageUrl);
    const resolveAsset = (p) => new URL(p.replace(/^\//, ''), dirUrl).toString();

    const resp = await fetch(resolveAsset('audio/narration/manifest.json'));
    if (!resp.ok) throw new Error('Failed to load narration manifest');
    this.manifest = await resp.json();

    onProgress?.(0.15);
    const [storyRes, greetRes] = await Promise.all([
      fetch(resolveAsset(this.manifest.story.file)),
      fetch(resolveAsset(this.manifest.greeting.file)),
    ]);
    if (!storyRes.ok || !greetRes.ok) {
      throw new Error('Failed to load narration audio assets');
    }

    this.rawStory = await storyRes.arrayBuffer();
    onProgress?.(0.7);
    this.rawGreeting = await greetRes.arrayBuffer();
    onProgress?.(1.0);
  }

  async ensureContextAndDecode() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volumes.master;

      const masterLimiter = this.ctx.createDynamicsCompressor();
      masterLimiter.threshold.value = -2.0;
      masterLimiter.knee.value = 6.0;
      masterLimiter.ratio.value = 8.0;
      masterLimiter.attack.value = 0.003;
      masterLimiter.release.value = 0.12;
      this.masterGain.connect(masterLimiter);
      masterLimiter.connect(this.ctx.destination);

      // Narration bus: transparent signal path preserving original voice quality
      this.narrationBus = this.ctx.createGain();
      this.narrationBus.gain.value = this.volumes.narration;
      this.narrationBus.connect(this.masterGain);

      // SFX bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.volumes.sfx;
      this.sfxGain.connect(this.masterGain);

      // Music bus with automatic ducking
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.volumes.music;

      this.musicDuckGain = this.ctx.createGain();
      this.musicDuckGain.gain.value = 1.0;

      this.musicDuckGain.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);

      // Hall reverb
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = createHallImpulse(this.ctx, 3.4, 2.3);

      const sfxVerb = this.ctx.createGain();
      sfxVerb.gain.value = 0.44;
      this.reverbNode.connect(sfxVerb);
      sfxVerb.connect(this.sfxGain);

      const musicVerb = this.ctx.createGain();
      musicVerb.gain.value = 0.46;
      this.reverbNode.connect(musicVerb);
      musicVerb.connect(this.musicDuckGain);

      this.noiseBuffer = createPinkNoiseBuffer(this.ctx, 4.0);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.storyBuffer) {
      this.storyBuffer = await this.ctx.decodeAudioData(this.rawStory.slice(0));
    }
    if (!this.greetingBuffer) {
      this.greetingBuffer = await this.ctx.decodeAudioData(this.rawGreeting.slice(0));
    }

    this.timeline = this.buildExactTimeline();
    return this.timeline;
  }

  buildExactTimeline() {
    const sMeta = this.manifest.story;
    const gMeta = this.manifest.greeting;

    const storyDuration = this.storyBuffer ? this.storyBuffer.duration : sMeta.duration;
    const greetDuration = this.greetingBuffer ? this.greetingBuffer.duration : gMeta.duration;
    const leadIn = sMeta.leadIn ?? 1.2;

    const storyEnd = leadIn + storyDuration;
    const climaxSilenceStart = Math.max(storyEnd - 0.1, sMeta.climaxSilenceStart);
    const climaxSurgeStart = Math.max(climaxSilenceStart + 1.15, sMeta.climaxSurgeStart);
    const merryPlayAt = Math.max(climaxSurgeStart + 0.55, sMeta.merryPlayAt);
    const merryVisualAt = merryPlayAt + (gMeta.onset ?? 0.22);
    const totalDuration = merryPlayAt + greetDuration + 2.5;

    return {
      leadIn,
      storyDuration,
      greetDuration,
      sceneStarts: sMeta.sceneStarts,
      cues: sMeta.cues,
      climaxSilenceStart,
      climaxSurgeStart,
      merryPlayAt,
      merryVisualAt,
      totalDuration,
    };
  }

  trackNode(node) {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
    };
    return node;
  }

  stopAllStoryAudio() {
    this.stopMedley();
    for (const node of this.activeNodes) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already stopped
      }
    }
    this.activeNodes.clear();

    if (this.windNodes) {
      try {
        this.windNodes.src.stop();
        this.windNodes.lfo.stop();
      } catch {
        // Ignore
      }
      this.windNodes = null;
    }

    if (this.musicDuckGain && this.ctx) {
      this.musicDuckGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicDuckGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    }
  }

  startWinterWind(baseTime, totalDuration, silenceStart) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, baseTime);
    filter.Q.setValueAtTime(1.9, baseTime);

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.setValueAtTime(0.14, baseTime);
    lfoGain.gain.setValueAtTime(135, baseTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, baseTime);
    env.gain.linearRampToValueAtTime(0.18, baseTime + 1.2);
    env.gain.linearRampToValueAtTime(0.10, baseTime + silenceStart - 0.5);
    env.gain.linearRampToValueAtTime(0.012, baseTime + silenceStart + 0.3);
    env.gain.linearRampToValueAtTime(0.025, baseTime + totalDuration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    src.start(baseTime);
    lfo.start(baseTime);
    this.windNodes = { src, lfo, env };
  }

  scheduleBell(time, rootFreq = NOTE.C3, gainLevel = 0.13, decaySec = 4.5) {
    const partials = [
      { mult: 0.5, amp: 0.52 },
      { mult: 1.0, amp: 1.0 },
      { mult: 1.2, amp: 0.44 },
      { mult: 1.5, amp: 0.32 },
      { mult: 2.0, amp: 0.40 },
      { mult: 2.75, amp: 0.16 },
    ];
    partials.forEach((p) => {
      const osc = this.trackNode(this.ctx.createOscillator());
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(rootFreq * p.mult, time);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(gainLevel * p.amp, time + 0.016);
      env.gain.exponentialRampToValueAtTime(0.0002, time + decaySec / Math.sqrt(p.mult));
      osc.connect(env);
      env.connect(this.sfxGain);
      env.connect(this.reverbNode);
      osc.start(time);
      osc.stop(time + decaySec + 0.1);
    });
  }

  scheduleShimmer(time, freqs, step = 0.13, vol = 0.045) {
    freqs.forEach((f, idx) => {
      const t = time + idx * step;
      const osc = this.trackNode(this.ctx.createOscillator());
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vol, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0003, t + 1.8);
      osc.connect(env);
      env.connect(this.sfxGain);
      env.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  schedulePianoNote(time, freq, duration = 2.2, peak = 0.055) {
    const osc1 = this.trackNode(this.ctx.createOscillator());
    const osc2 = this.trackNode(this.ctx.createOscillator());
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, time);

    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.24, time);
    hGain.gain.exponentialRampToValueAtTime(0.01, time + 0.45);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + duration);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0003, time + duration);

    osc1.connect(filter);
    osc2.connect(hGain);
    hGain.connect(filter);
    filter.connect(env);
    env.connect(this.musicDuckGain);
    env.connect(this.reverbNode);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.08);
    osc2.stop(time + duration + 0.08);
  }

  scheduleCelesta(time, freq, duration = 1.6, peak = 0.052) {
    const osc = this.trackNode(this.ctx.createOscillator());
    const over = this.trackNode(this.ctx.createOscillator());
    const env = this.ctx.createGain();
    const overEnv = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 4.0, time);

    overEnv.gain.setValueAtTime(0.14, time);
    overEnv.gain.exponentialRampToValueAtTime(0.001, time + 0.25);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0003, time + duration);

    osc.connect(env);
    over.connect(overEnv);
    overEnv.connect(env);
    env.connect(this.musicDuckGain);
    env.connect(this.reverbNode);

    osc.start(time);
    over.start(time);
    osc.stop(time + duration + 0.06);
    over.stop(time + duration + 0.06);
  }

  scheduleStrings(time, freqs, duration, peak = 0.055, cutoff = 950) {
    freqs.forEach((f, idx) => {
      for (const detune of [-5, 5]) {
        const osc = this.trackNode(this.ctx.createOscillator());
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = idx === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(f, time);
        osc.detune.setValueAtTime(detune, time);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cutoff * 0.5, time);
        filter.frequency.linearRampToValueAtTime(cutoff, time + duration * 0.42);
        filter.frequency.linearRampToValueAtTime(cutoff * 0.65, time + duration);

        const amp = idx === 0 ? peak * 0.75 : peak * 0.28;
        env.gain.setValueAtTime(0.0001, time);
        env.gain.linearRampToValueAtTime(amp, time + Math.min(1.5, duration * 0.35));
        env.gain.setValueAtTime(amp * 0.88, time + duration * 0.72);
        env.gain.exponentialRampToValueAtTime(0.0003, time + duration);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.musicDuckGain);
        env.connect(this.reverbNode);

        osc.start(time);
        osc.stop(time + duration + 0.1);
      }
    });
  }

  scheduleChoirPad(time, freqs, duration, peak = 0.036) {
    freqs.forEach((f) => {
      const osc = this.trackNode(this.ctx.createOscillator());
      const f1 = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, time);

      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(620, time);
      f1.Q.setValueAtTime(2.6, time);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, time + Math.min(1.4, duration * 0.4));
      env.gain.exponentialRampToValueAtTime(0.0003, time + duration);

      osc.connect(f1);
      f1.connect(env);
      env.connect(this.musicDuckGain);
      env.connect(this.reverbNode);

      osc.start(time);
      osc.stop(time + duration + 0.1);
    });
  }

  scheduleFrenchHorn(time, freq, duration, peak = 0.068) {
    const osc = this.trackNode(this.ctx.createOscillator());
    const sub = this.trackNode(this.ctx.createOscillator());
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq * 0.5, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, time);
    filter.frequency.linearRampToValueAtTime(1180, time + Math.min(0.6, duration * 0.35));
    filter.frequency.linearRampToValueAtTime(680, time + duration);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.28);
    env.gain.setValueAtTime(peak * 0.85, time + duration * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0003, time + duration);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(env);
    env.connect(this.musicDuckGain);
    env.connect(this.reverbNode);

    osc.start(time);
    sub.start(time);
    osc.stop(time + duration + 0.1);
    sub.stop(time + duration + 0.1);
  }

  schedulePizzicato(time, freq, peak = 0.044) {
    const osc = this.trackNode(this.ctx.createOscillator());
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, time);
    filter.frequency.exponentialRampToValueAtTime(240, time + 0.24);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0004, time + 0.28);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.musicDuckGain);
    env.connect(this.reverbNode);

    osc.start(time);
    osc.stop(time + 0.32);
  }

  scheduleTimpaniSwell(time, freq = NOTE.C2, duration = 2.4, peak = 0.075) {
    const osc = this.trackNode(this.ctx.createOscillator());
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + duration * 0.78);
    env.gain.exponentialRampToValueAtTime(0.0004, time + duration);

    osc.connect(env);
    env.connect(this.musicDuckGain);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  scheduleScoreAndDucking(baseTime, timeline) {
    const s = timeline.sceneStarts;
    const silenceStart = timeline.climaxSilenceStart;
    const surgeStart = timeline.climaxSurgeStart;
    const merryPlayAt = timeline.merryPlayAt;

    // 1. Dynamic Ducking synced to exact narration cues + brief silence before climax
    const duck = this.musicDuckGain.gain;
    duck.cancelScheduledValues(baseTime);
    duck.setValueAtTime(0.92, baseTime);

    for (const cue of timeline.cues) {
      const start = baseTime + cue.start;
      const end = baseTime + cue.end;
      duck.linearRampToValueAtTime(0.38, start + 0.22);
      duck.setValueAtTime(0.38, Math.max(start + 0.25, end - 0.05));
      if (cue.id !== '14') {
        duck.linearRampToValueAtTime(0.92, end + 0.38);
      }
    }

    // After final sentence ("May your world always have a little magic."), settle into silence -> crescendo!
    duck.linearRampToValueAtTime(0.05, baseTime + silenceStart + 0.25);
    duck.setValueAtTime(0.05, baseTime + surgeStart - 0.04);
    duck.linearRampToValueAtTime(0.95, baseTime + surgeStart + 0.65);
    // Gentle dip right during "Merry Christmas!" greeting, then resolve warmly
    duck.linearRampToValueAtTime(0.58, baseTime + merryPlayAt + 0.18);
    duck.setValueAtTime(0.58, baseTime + merryPlayAt + timeline.greetDuration - 0.2);
    duck.linearRampToValueAtTime(1.0, baseTime + merryPlayAt + timeline.greetDuration + 0.7);

    // 2. Scene 1 (0.0 -> 9.15s): Sparse delicate piano + ambient pad
    const d1 = s[2] - s[1] + 0.8;
    this.scheduleStrings(baseTime + 0.25, [NOTE.C2, NOTE.G3], d1, 0.026, 360);
    this.schedulePianoNote(baseTime + 0.85, NOTE.G4, 2.8, 0.045);
    this.schedulePianoNote(baseTime + 4.15, NOTE.E4, 2.8, 0.042);
    this.schedulePianoNote(baseTime + 7.90, NOTE.C4, 3.0, 0.042);

    // 3. Scene 2 (9.15 -> 20.05s): Celesta high notes + gentle strings + star awakening shimmer
    const d2 = s[3] - s[2] + 0.8;
    this.scheduleStrings(baseTime + s[2], [NOTE.C3, NOTE.E4, NOTE.G4], d2, 0.044, 660);
    this.scheduleCelesta(baseTime + s[2] + 0.15, NOTE.G5, 2.0, 0.050);
    this.scheduleCelesta(baseTime + 14.2, NOTE.B5, 1.8, 0.045);
    this.scheduleCelesta(baseTime + 18.8, NOTE.E6, 2.2, 0.046);
    this.scheduleShimmer(baseTime + s[2] + 0.05, [NOTE.G5, NOTE.C6, NOTE.E6], 0.18, 0.04);

    // 4. Scene 3 (20.05 -> 28.95s): Warm strings + soft choir + sparkle sounds
    const d3 = s[4] - s[3] + 0.8;
    this.scheduleStrings(baseTime + s[3], [NOTE.A2, NOTE.E3, NOTE.C4, NOTE.E4], d3 * 0.56, 0.056, 860);
    this.scheduleStrings(baseTime + s[3] + d3 * 0.48, [NOTE.F2, NOTE.C3, NOTE.A3, NOTE.E4], d3 * 0.62, 0.064, 960);
    this.scheduleChoirPad(baseTime + s[3] + 0.3, [NOTE.C4, NOTE.E4, NOTE.A4], d3 * 0.85, 0.034);
    this.scheduleShimmer(baseTime + s[3] + 0.25, [NOTE.E5, NOTE.C5, NOTE.A4, NOTE.G5, NOTE.C6], 0.16, 0.042);

    // 5. Scene 4 (28.95 -> 39.75s): Orchestral build + pizzicato + bells + timpani
    const d4 = s[5] - s[4] + 0.8;
    this.scheduleStrings(baseTime + s[4], [NOTE.D2, NOTE.A3, NOTE.F4, NOTE.C5], d4 * 0.52, 0.072, 1150);
    this.scheduleStrings(baseTime + s[4] + d4 * 0.46, [NOTE.G2, NOTE.B3, NOTE.D4, NOTE.G4], d4 * 0.62, 0.084, 1340);
    this.scheduleChoirPad(baseTime + s[4] + 0.4, [NOTE.D4, NOTE.F4, NOTE.A4, NOTE.D5], d4 * 0.85, 0.042);

    const pizzNotes = [NOTE.D3, NOTE.A3, NOTE.F4, NOTE.A3, NOTE.G3, NOTE.D4, NOTE.B4, NOTE.G4];
    const pizzCount = Math.floor(d4 / 0.46);
    for (let i = 0; i < pizzCount; i++) {
      this.schedulePizzicato(baseTime + s[4] + 0.3 + i * 0.46, pizzNotes[i % pizzNotes.length], 0.042);
    }
    this.scheduleTimpaniSwell(baseTime + s[4] + d4 * 0.45, NOTE.G2, d4 * 0.5, 0.062);

    // 6. Scene 5 Opening (39.75 -> climaxSilenceStart): Warm reflective strings & piano
    const d5Pre = Math.max(4.0, silenceStart - s[5]);
    this.scheduleStrings(baseTime + s[5], [NOTE.F2, NOTE.C4, NOTE.E4, NOTE.A4], d5Pre * 0.55, 0.056, 860);
    this.scheduleStrings(baseTime + s[5] + d5Pre * 0.48, [NOTE.C3, NOTE.G3, NOTE.E4, NOTE.G4], d5Pre * 0.55, 0.048, 740);
    this.schedulePianoNote(baseTime + s[5] + 0.4, NOTE.A4, 2.4, 0.046);
    this.schedulePianoNote(baseTime + 48.2, NOTE.G4, 2.5, 0.044);

    // 7. THE FINAL MOMENT:
    //    Near-silence -> star shimmer + gentle bell -> orchestral crescendo + "Merry Christmas!" -> peaceful resolution!
    this.scheduleShimmer(baseTime + silenceStart + 0.35, [NOTE.C6, NOTE.G5, NOTE.E5, NOTE.C6], 0.13, 0.052);
    this.scheduleBell(baseTime + silenceStart + 0.45, NOTE.C4, 0.12, 4.8);

    this.scheduleTimpaniSwell(baseTime + surgeStart - 0.3, NOTE.C2, 1.6, 0.09);
    this.scheduleStrings(baseTime + surgeStart, [NOTE.F2, NOTE.C3, NOTE.A3, NOTE.E4, NOTE.C5], 2.4, 0.105, 1650);
    this.scheduleStrings(baseTime + surgeStart + 1.8, [NOTE.G2, NOTE.D3, NOTE.B3, NOTE.F4, NOTE.D5], 2.4, 0.112, 1780);
    this.scheduleStrings(baseTime + surgeStart + 3.6, [NOTE.C2, NOTE.G2, NOTE.E3, NOTE.C4, NOTE.G4, NOTE.E5], 5.0, 0.095, 1420);

    this.scheduleFrenchHorn(baseTime + surgeStart + 0.08, NOTE.C4, 2.2, 0.072);
    this.scheduleFrenchHorn(baseTime + surgeStart + 1.8, NOTE.D4, 2.2, 0.076);
    this.scheduleFrenchHorn(baseTime + surgeStart + 3.6, NOTE.E4, 4.4, 0.068);
    this.scheduleChoirPad(baseTime + surgeStart + 0.15, [NOTE.C4, NOTE.E4, NOTE.G4, NOTE.C5], 7.0, 0.052);

    this.scheduleBell(baseTime + merryPlayAt + 0.18, NOTE.C5, 0.11, 5.2);
    this.scheduleCelesta(baseTime + merryPlayAt + 0.25, NOTE.E5, 2.2, 0.056);
    this.scheduleCelesta(baseTime + merryPlayAt + 0.50, NOTE.G5, 2.4, 0.058);
    this.scheduleCelesta(baseTime + merryPlayAt + 0.78, NOTE.C6, 3.0, 0.062);
  }

  startStoryPlayback() {
    this.stopAllStoryAudio();
    const baseTime = this.ctx.currentTime + 0.05;
    const timeline = this.timeline;

    // 1. Play exact original user ElevenLabs narration recordings
    const storySrc = this.trackNode(this.ctx.createBufferSource());
    storySrc.buffer = this.storyBuffer;
    storySrc.connect(this.narrationBus);
    storySrc.start(baseTime + timeline.leadIn);

    const greetSrc = this.trackNode(this.ctx.createBufferSource());
    greetSrc.buffer = this.greetingBuffer;
    greetSrc.connect(this.narrationBus);
    greetSrc.start(baseTime + timeline.merryPlayAt);

    // 2. Schedule SFX: gentle winter wind & distant bells
    this.startWinterWind(baseTime, timeline.totalDuration, timeline.climaxSilenceStart);
    this.scheduleBell(baseTime + 0.55, NOTE.C3, 0.15, 4.8);
    this.scheduleBell(baseTime + timeline.sceneStarts[2] + 0.08, NOTE.G4, 0.09, 3.8);
    this.scheduleBell(baseTime + timeline.sceneStarts[4] + 0.12, NOTE.C4, 0.10, 4.0);

    // 3. Schedule Orchestral Score + Automatic Narration Ducking
    this.scheduleScoreAndDucking(baseTime, timeline);

    return {
      audioStartTime: baseTime,
      timeline,
    };
  }

  startContinuousMedley() {
    if (this.medleyActive || !this.ctx) return;
    this.medleyActive = true;
    this.medleyIndex = 0;
    this.nextMedleyTime = this.ctx.currentTime + 2.8;
    this.scheduleMedleyLoop();
  }

  stopMedley() {
    this.medleyActive = false;
    if (this.medleyTimer) {
      clearTimeout(this.medleyTimer);
      this.medleyTimer = null;
    }
  }

  scheduleMedleyLoop() {
    if (!this.medleyActive || !this.ctx) return;
    while (this.nextMedleyTime < this.ctx.currentTime + 0.4) {
      const [freq, beats, chord, bell] = PEACEFUL_MELODY[this.medleyIndex % PEACEFUL_MELODY.length];
      const dur = beats * this.beatSeconds;

      this.scheduleCelesta(this.nextMedleyTime, freq, Math.max(1.2, dur * 1.4), 0.052);
      if (chord && MEDLEY_CHORDS[chord]) {
        this.scheduleStrings(this.nextMedleyTime, MEDLEY_CHORDS[chord], Math.max(1.4, dur * 2.2), 0.042, 720);
      }
      if (bell) {
        this.schedulePianoNote(this.nextMedleyTime, freq * 0.5, 2.2, 0.034);
      }

      this.nextMedleyTime += dur;
      this.medleyIndex = (this.medleyIndex + 1) % PEACEFUL_MELODY.length;
    }
    this.medleyTimer = window.setTimeout(() => this.scheduleMedleyLoop(), 140);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(this.muted ? 0 : this.volumes.master, now + 0.14);
    }
    return this.muted;
  }

  setVolume(channel, value) {
    const v = Math.max(0, Math.min(1, Number(value)));
    this.volumes[channel] = v;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const targetNode =
      channel === 'master'
        ? this.masterGain
        : channel === 'narration'
          ? this.narrationBus
          : channel === 'sfx'
            ? this.sfxGain
            : this.musicGain;
    if (!targetNode) return;
    const applied = channel === 'master' && this.muted ? 0 : v;
    targetNode.gain.cancelScheduledValues(now);
    targetNode.gain.setValueAtTime(targetNode.gain.value, now);
    targetNode.gain.linearRampToValueAtTime(applied, now + 0.08);
  }

  playGiftTap(isMatch) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + 0.01;
    if (isMatch) {
      this.scheduleShimmer(now, [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.B5, NOTE.C6], 0.08, 0.068);
      this.scheduleBell(now + 0.04, NOTE.C5, 0.11, 4.0);
    } else {
      this.scheduleCelesta(now, NOTE.G5, 0.9, 0.042);
      this.scheduleCelesta(now + 0.09, NOTE.E5, 0.9, 0.036);
    }
  }

  getAudioTime() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  dispose() {
    this.stopAllStoryAudio();
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
  }
}
