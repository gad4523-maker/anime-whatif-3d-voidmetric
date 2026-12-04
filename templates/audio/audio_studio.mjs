#!/usr/bin/env node
// Voidmetric v4.1 Zero-Dependency Node.js Studio Re-Recording Mixer & Physical Audio Engine
// Usage: node audio_studio.mjs [--cues audio_cues.json] [--events events.json] [--out mix.wav]
// Features:
//   - Conditions a copy of the narrator and carves a 1.9–3.0 kHz clarity pocket out of music and SFX
//   - Synthesizes bespoke physical SFX (`phys_sfx.mjs`) + custom uploaded WAV SFX (`sfx_files`)
//   - Places SFX acoustically inside each scene via parametric synthetic Room IR convolution (`createSpaceIR`)
//   - Auto-ingests picture-locked events from `events.json` (extracted from `story.ts` via `whatif_cli.py extract-events`)
//   - Bark-band perceptual stand-out check lifts masked hits so key impacts never vanish under music
//   - Pre-impact silence / draw-down ramps (`rises`) + <170 Hz punch ducking + transient-preserving de-harshing
//   - Bus glue, lookahead limiting and BS.1770-4 mastering with WAV headroom for AAC
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  SR, ns, clamp, smooth01, dbToLin, linToDb, StereoBuf, mixInto,
  biquadCoef, hp, fadeEnds, createSpaceIR, convolveStereo, measureStandOutDb,
  measureLUFS, measureActiveLUFS, conditionVoice, measureTruePeakDb, truePeakEnvelope, readAudio48k, writeWav,
} from "./dsp_core.mjs";
import { renderPhysicalSfx } from "./phys_sfx.mjs";
import { renderParametricScore } from "./phys_inst.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.dirname(HERE);
const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf("--" + k);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d;
};

const VOICE_WAV = path.join(PROJ, "voice", "voice.wav");
const VOICE_SELECTION = path.join(PROJ, "voice", "take-selection.json");
const WORDS_JSON = path.join(PROJ, "voice", "words.json");
const CUES_JSON = path.resolve(HERE, arg("cues", "audio_cues.json"));
const EVENTS_JSON = path.resolve(HERE, arg("events", "events.json"));
const OUT_MIX = path.resolve(HERE, arg("out", "mix.wav"));

function envelopeFollower(stereo, atkSec = 0.012, relSec = 0.16) {
  const y = new Float32Array(stereo.n);
  const ka = Math.exp(-1 / (atkSec * SR));
  const kr = Math.exp(-1 / (relSec * SR));
  let e = 0;
  for (let i = 0; i < stereo.n; i++) {
    const v = Math.max(Math.abs(stereo.l[i]), Math.abs(stereo.r[i]));
    e = v > e ? ka * e + (1 - ka) * v : kr * e + (1 - kr) * v;
    y[i] = e;
  }
  return y;
}

// Dynamic spectral voice-presence carving (dual-band: de-muds ~340 Hz warmth + opens ~2.4 kHz presence pocket)
function carveVoicePresence(target, voiceEnv, refLin, maxCutDb = 4.5, freqHz = 2350, q = 0.65, mudCutDb = 2.8) {
  const cutHi = 1 - dbToLin(-maxCutDb);
  const cutLo = mudCutDb > 0.05 ? 1 - dbToLin(-mudCutDb) : 0;
  const [bh0, bh1, bh2, ah1, ah2] = biquadCoef("bp", freqHz, q);
  const [bl0, bl1, bl2, al1, al2] = biquadCoef("bp", 340, 0.85);
  for (const ch of [target.l, target.r]) {
    let zh1 = 0, zh2 = 0, zl1 = 0, zl2 = 0;
    for (let i = 0; i < target.n; i++) {
      const v = ch[i];
      const hiVal = bh0 * v + zh1;
      zh1 = bh1 * v - ah1 * hiVal + zh2;
      zh2 = bh2 * v - ah2 * hiVal;
      const loVal = bl0 * v + zl1;
      zl1 = bl1 * v - al1 * loVal + zl2;
      zl2 = bl2 * v - al2 * loVal;
      const amt = smooth01(voiceEnv[i] / Math.max(1e-6, refLin));
      if (amt > 0.001) ch[i] = v - (hiVal * cutHi + loVal * cutLo) * amt;
    }
  }
}

// Twist silence automation for BOTH AI music_wav & procedural scores
function collectSilences(acts, durS) {
  const out = [];
  if (Array.isArray(acts?.silences)) {
    for (const s of acts.silences) {
      if (s && s.start_s != null && s.end_s != null && Number(s.end_s) > Number(s.start_s) + 0.04) {
        out.push({
          start_s: clamp(Number(s.start_s), 0, durS),
          end_s: clamp(Number(s.end_s), 0, durS),
          fade_out_s: Number(s.fade_out_s ?? 0.045),
          fade_in_s: Number(s.fade_in_s ?? 0.03),
          depth_db: Number(s.depth_db ?? acts.twist_silence_depth_db ?? -52),
          duck_sfx_db: Number(s.duck_sfx_db ?? -18),
        });
      }
    }
  } else if (acts?.twist_silence_start_s != null && acts?.twist_silence_end_s != null) {
    const a = Number(acts.twist_silence_start_s);
    const b = Number(acts.twist_silence_end_s);
    if (b > a + 0.04 && a < durS) {
      out.push({
        start_s: clamp(a, 0, durS),
        end_s: clamp(b, 0, durS),
        fade_out_s: Number(acts.twist_silence_fade_out_s ?? 0.045),
        fade_in_s: Number(acts.twist_silence_fade_in_s ?? 0.03),
        depth_db: Number(acts.twist_silence_depth_db ?? -52),
        duck_sfx_db: Number(acts.twist_silence_sfx_db ?? -18),
      });
    }
  }
  return out;
}

function applyGainEnvelope(buf, iA, iB, fadeOutN, fadeInN, floorLin) {
  const fStart = Math.max(0, iA - fadeOutN);
  for (let i = fStart; i < iA; i++) {
    const u = smooth01((i - fStart) / Math.max(1, iA - fStart));
    const g = 1 - (1 - floorLin) * u;
    buf.l[i] *= g;
    buf.r[i] *= g;
  }
  for (let i = iA; i < iB; i++) {
    buf.l[i] *= floorLin;
    buf.r[i] *= floorLin;
  }
  const fEnd = Math.min(buf.n, iB + fadeInN);
  for (let i = iB; i < fEnd; i++) {
    const u = smooth01((i - iB) / Math.max(1, fEnd - iB));
    const g = floorLin + (1 - floorLin) * u;
    buf.l[i] *= g;
    buf.r[i] *= g;
  }
}

function applyTwistSilences(music, sfxBeds, silences) {
  for (const s of silences) {
    const iA = Math.max(0, Math.round(s.start_s * SR));
    const end = Math.min(music.n, Math.round(s.end_s * SR));
    if (end <= iA) continue;
    const fOut = Math.max(48, Math.round(s.fade_out_s * SR));
    const fIn = Math.min(end - iA, Math.max(32, Math.round(s.fade_in_s * SR)));
    const iB = end - fIn;
    const floorM = s.depth_db <= -65 ? 0 : dbToLin(s.depth_db);
    applyGainEnvelope(music, iA, iB, fOut, fIn, floorM);
    if (s.duck_sfx_db < -0.5) {
      const floorS = dbToLin(s.duck_sfx_db);
      for (const bed of sfxBeds) applyGainEnvelope(bed, iA, iB, fOut, fIn, floorS);
    }
  }
}

// Broadband + double-depth low-end (<170 Hz) punch ducking on big impacts
function applyImpactDucks(target, ducks, scale = 1.0, duckLow = true) {
  if (!ducks.length) return;
  const gDb = new Float32Array(target.n);
  for (const [t, depthDb, relSec, holdSec] of ducks) {
    const i0 = Math.max(0, Math.round((t - 0.014) * SR));
    const i1 = Math.min(target.n, Math.round((t + holdSec) * SR));
    const i2 = Math.min(target.n, Math.round((t + holdSec + relSec * 3.0) * SR));
    for (let i = i0; i < i2; i++) {
      const v = scale * (i < i1 ? depthDb * smooth01((i - i0) / Math.max(1, ns(0.014))) : depthDb * Math.exp(-(i - i1) / (relSec * SR)));
      if (v > gDb[i]) gDb[i] = v;
    }
  }
  const [b0, b1, b2, a1, a2] = biquadCoef("lp", 170, 0.6);
  for (const ch of [target.l, target.r]) {
    let z1 = 0, z2 = 0;
    for (let i = 0; i < target.n; i++) {
      const v = ch[i];
      const low = b0 * v + z1;
      z1 = b1 * v - a1 * low + z2;
      z2 = b2 * v - a2 * low;
      if (gDb[i] > 0.01) {
        const lowCut = duckLow ? low * (1 - dbToLin(-Math.min(8, gDb[i]))) : 0;
        ch[i] = (v - lowCut) * dbToLin(-gDb[i]);
      }
    }
  }
}

// Pre-impact silence / draw-down ramp so climactic blows land with theatrical weight!
function applyPreImpactRises(music, sfx, rises, fps) {
  if (!rises.length) return;
  for (const r of rises) {
    const tHit = r.t ?? (r.f / fps);
    const rampSec = (r.rampFrames ?? 10) / fps;
    const shutSec = (r.shutFrames ?? 2.5) / fps;
    const holdDb = r.holdDb ?? -9.5;
    const shutDb = r.shutDb ?? -19.0;
    const liftDb = r.liftDb ?? 2.5;
    const a = Math.max(0, Math.round((tHit - rampSec) * SR));
    const aMid = Math.max(a + 1, Math.round((tHit - rampSec * 0.55) * SR));
    const s0 = Math.max(0, Math.round((tHit - shutSec - 0.015) * SR));
    const s1 = Math.max(s0 + 1, Math.round((tHit - shutSec) * SR));
    const e0 = Math.max(s1 + 1, Math.round((tHit - 0.004) * SR));
    const e1 = Math.min(music.n, Math.round(tHit * SR));
    for (let i = Math.min(a, s0); i < e1; i++) {
      const h = rampSec > 0 ? holdDb * smooth01((i - a) / Math.max(1, aMid - a)) : 0;
      const q = i < s0 ? 0 : i < s1 ? smooth01((i - s0) / Math.max(1, s1 - s0)) : 1;
      const dB = (h + (shutDb - holdDb) * q) * (i < e0 ? 1 : smooth01((e1 - i) / Math.max(1, e1 - e0)));
      const g = dbToLin(dB);
      music.l[i] *= g; music.r[i] *= g;
    }
    if (liftDb > 0.1) {
      const b1 = Math.min(sfx.n, Math.round((tHit + 0.18) * SR));
      const b2 = Math.min(sfx.n, Math.round((tHit + 0.34) * SR));
      for (let i = e1; i < b2; i++) {
        const u = i < b1 ? 1 : smooth01((b2 - i) / Math.max(1, b2 - b1));
        const g = dbToLin(liftDb * u);
        sfx.l[i] *= g; sfx.r[i] *= g;
      }
    }
  }
}

// Transient-preserving sustained 2.2-5.5 kHz harshness control (keeps sharp attacks, softens fatiguing hiss)
function tameSustainHarsh(stereo, maxCutDb = 4.5) {
  const [b0, b1, b2, a1, a2] = biquadCoef("bp", 3200, 0.75);
  let zl1 = 0, zl2 = 0, zr1 = 0, zr2 = 0;
  let fast = 0, slow = 0;
  const kf = 1 - Math.exp(-1 / (0.0018 * SR));
  const ks = 1 - Math.exp(-1 / (0.055 * SR));
  for (let i = 0; i < stereo.n; i++) {
    const ul = stereo.l[i], ur = stereo.r[i];
    const bl = b0 * ul + zl1; zl1 = b1 * ul - a1 * bl + zl2; zl2 = b2 * ul - a2 * bl;
    const br = b0 * ur + zr1; zr1 = b1 * ur - a1 * br + zr2; zr2 = b2 * ur - a2 * br;
    const m = Math.max(Math.abs(bl), Math.abs(br));
    fast += (m - fast) * kf;
    slow += (m - slow) * ks;
    const sustain = clamp((slow / (fast + 1e-6)) * 1.15 - 0.15, 0, 1);
    const k = 1 - dbToLin(-maxCutDb * smooth01(sustain));
    stereo.l[i] = ul - bl * k;
    stereo.r[i] = ur - br * k;
  }
}

// Gentle sidechain-HPF stereo bus glue compressor
function busGlue(stereo, { thrDb = -15, ratio = 1.55, atk = 0.025, rel = 0.2 } = {}) {
  const [b0, b1, b2, a1, a2] = biquadCoef("hp", 110, 0.707);
  let zl1 = 0, zl2 = 0, zr1 = 0, zr2 = 0;
  let p = 0, envDb = 0, maxGr = 0;
  const ka = Math.exp(-1 / (atk * SR));
  const kr = Math.exp(-1 / (rel * SR));
  for (let i = 0; i < stereo.n; i++) {
    const ul = stereo.l[i], ur = stereo.r[i];
    const hl = b0 * ul + zl1; zl1 = b1 * ul - a1 * hl + zl2; zl2 = b2 * ul - a2 * hl;
    const hr = b0 * ur + zr1; zr1 = b1 * ur - a1 * hr + zr2; zr2 = b2 * ur - a2 * hr;
    p += (0.5 * (hl * hl + hr * hr) - p) * 0.0018;
    const lvlDb = 10 * Math.log10(p + 1e-9);
    const over = Math.max(0, lvlDb - thrDb) * (1 - 1 / ratio);
    envDb = over > envDb ? ka * envDb + (1 - ka) * over : kr * envDb + (1 - kr) * over;
    if (envDb > maxGr) maxGr = envDb;
    const g = dbToLin(-envDb);
    stereo.l[i] *= g;
    stereo.r[i] *= g;
  }
  return maxGr;
}

// Lookahead true-peak brickwall limiter (clean, zero distortion)
function lookaheadLimit(stereo, { ceilDb = -1.1, lookSec = 0.005, relSec = 0.1 } = {}) {
  const n = stereo.n;
  const ceil = dbToLin(ceilDb);
  const pl = truePeakEnvelope(stereo.l);
  const pr = truePeakEnvelope(stereo.r);
  const req = new Float32Array(n);
  for (let i = 0; i < n; i++) req[i] = Math.min(1, ceil / Math.max(1e-9, pl[i], pr[i]));
  const L = Math.max(1, ns(lookSec));
  const minG = new Float32Array(n);
  const dq = new Int32Array(n);
  let head = 0, tail = 0;
  for (let i = n - 1; i >= 0; i--) {
    while (tail > head && req[dq[tail - 1]] >= req[i]) tail--;
    dq[tail++] = i;
    while (dq[head] > i + L - 1) head++;
    minG[i] = req[dq[head]];
  }
  const kr = 1 - Math.exp(-1 / (relSec * SR));
  let cur = 1, acc = 0, worst = 1;
  for (let i = 0; i < n; i++) {
    cur = Math.min(minG[i], cur + (1 - cur) * kr);
    req[i] = cur;
  }
  for (let i = 0; i < n; i++) {
    acc += req[i];
    if (i >= L) acc -= req[i - L];
    const g = acc / Math.min(L, i + 1);
    if (g < worst) worst = g;
    stereo.l[i] *= g;
    stereo.r[i] *= g;
  }
  return linToDb(worst);
}

function buildSpeechDuckCurve(words, n) {
  const spans = [];
  for (const w of words) {
    const s = Number(w.start), e = Number(w.end);
    if (spans.length && s - spans[spans.length - 1][1] < 0.22) {
      spans[spans.length - 1][1] = Math.max(spans[spans.length - 1][1], e);
    } else {
      spans.push([s, e]);
    }
  }
  const ctrlHz = 500;
  const durS = n / SR;
  const nc = Math.ceil(durS * ctrlHz) + 4;
  const va = new Float32Array(nc);
  for (const [s, e] of spans) {
    const a = Math.max(0, Math.floor((s - 0.06) * ctrlHz));
    const b = Math.min(nc, Math.ceil((e + 0.10) * ctrlHz));
    for (let i = a; i < b; i++) va[i] = 1;
  }
  const ka = 1 - Math.exp(-1 / (0.05 * ctrlHz));
  const kr = 1 - Math.exp(-1 / (0.32 * ctrlHz));
  const env = new Float32Array(nc);
  let cur = 0;
  for (let i = 0; i < nc; i++) {
    cur += (va[i] - cur) * (va[i] > cur ? ka : kr);
    env[i] = cur;
  }
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const pos = (i / SR) * ctrlHz;
    const i0 = Math.min(nc - 1, Math.floor(pos));
    const i1 = Math.min(nc - 1, i0 + 1);
    const e = env[i0] + (env[i1] - env[i0]) * (pos - i0);
    curve[i] = dbToLin(-3.2 * e);
  }
  return curve;
}

function fileDigest(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function readVoiceSelection() {
  if (!fs.existsSync(VOICE_SELECTION)) return null;
  const take = JSON.parse(fs.readFileSync(VOICE_SELECTION, "utf8"));
  const present = (v) => typeof v === "string" && v.trim().length > 0;
  if (take?.version !== 1 || !["take_id", "performance_note", "rights_evidence", "decision_ref"].every((key) => present(take[key]))) {
    throw new Error("Voice take selection needs a take ID, performance note, rights evidence and decision reference");
  }
  if (!fs.existsSync(VOICE_WAV) || !fs.existsSync(WORDS_JSON) ||
      take.voice_sha256 !== fileDigest(VOICE_WAV) || take.words_sha256 !== fileDigest(WORDS_JSON)) {
    throw new Error("Selected take or alignment has changed; install the selected voice and its word alignment, then refresh the selection receipt");
  }
  return take;
}

function main() {
  const selectedTake = readVoiceSelection();
  const voiceInputHash = fs.existsSync(VOICE_WAV) ? fileDigest(VOICE_WAV) : null;
  const wordsInputHash = fs.existsSync(WORDS_JSON) ? fileDigest(WORDS_JSON) : null;
  const cueHash = fs.existsSync(CUES_JSON) ? fileDigest(CUES_JSON) : null;
  const eventsHash = fs.existsSync(EVENTS_JSON) ? fileDigest(EVENTS_JSON) : null;
  const cfg = fs.existsSync(CUES_JSON) ? JSON.parse(fs.readFileSync(CUES_JSON, "utf-8")) : {};
  const aligned = fs.existsSync(WORDS_JSON) ? JSON.parse(fs.readFileSync(WORDS_JSON, "utf-8")) : [];
  const words = (Array.isArray(aligned) ? aligned : aligned.words ?? []).map((word) => ({
    start: Number(word.start ?? word.s), end: Number(word.end ?? word.e),
  }));
  if (words.some(({ start, end }, i) => !Number.isFinite(start) || !Number.isFinite(end)
      || start < 0 || end < start || (i > 0 && start < words[i - 1].start))) {
    throw new Error("Aligned words contain invalid or unordered timing");
  }
  const picEvents = fs.existsSync(EVENTS_JSON) ? (JSON.parse(fs.readFileSync(EVENTS_JSON, "utf-8")).events ?? []) : [];
  const fps = Number(cfg.fps ?? 30);

  const hasVoice = fs.existsSync(VOICE_WAV);
  const rawVoice = hasVoice ? readAudio48k(VOICE_WAV) : null;
  const durS = cfg.total_frames
    ? Number(cfg.total_frames) / fps
    : rawVoice
      ? Math.ceil((rawVoice.n / SR) * fps) / fps
      : Number(cfg.duration_s ?? 13.0);
  const n = ns(durS);

  const voice = new StereoBuf(n);
  if (rawVoice) voice.addStereo(rawVoice, { at: 0, g: 1.0 });
  const voiceUntouched = cfg.voice_untouched === true || cfg.voice_conditioning === false;
  let voiceCrestGr = 0;
  if (hasVoice && !voiceUntouched) {
    const vc = typeof cfg.voice_conditioning === "object" && cfg.voice_conditioning ? cfg.voice_conditioning : {};
    conditionVoice(voice, {
      hpfHz: Number(vc.hpfHz ?? 68),
      deEssDb: Number(vc.deEssDb ?? 2.4),
      softKneeDb: Number(vc.softKneeDb ?? -9.0),
      ceilDb: Number(vc.ceilDb ?? -5.5),
    });
    const loudness = measureLUFS(voice);
    if (loudness > -65) {
      const crestDb = Number(vc.crestDb ?? 12.25);
      if (!Number.isFinite(crestDb) || crestDb <= 0) throw new Error("voice_conditioning.crestDb must be positive");
      voiceCrestGr = -lookaheadLimit(voice, { ceilDb: loudness + crestDb, lookSec: 0.004, relSec: 0.025 });
    }
  }

  // 1. Music stem: custom WAV (with boundary smoothing) if supplied, else procedural physical-instrument score!
  let music = new StereoBuf(n);
  let musicSource = "procedural_phys_inst";
  if (cfg.music_wav) {
    const mp = path.isAbsolute(cfg.music_wav) ? cfg.music_wav : path.join(HERE, cfg.music_wav);
    if (fs.existsSync(mp)) {
      const rawMusic = readAudio48k(mp);
      music.addStereo(rawMusic, { at: 0, g: 1.0 });
      // If supplied track is slightly shorter than episode, fill remainder cleanly via crossfaded tail repeat
      if (rawMusic.n > SR * 2 && rawMusic.n < n - SR * 0.25) {
        const xf = Math.min(ns(0.8), Math.floor(rawMusic.n * 0.25));
        let pos = rawMusic.n - xf;
        while (pos < n) {
          const sliceN = Math.min(rawMusic.n, n - pos);
          for (let i = 0; i < sliceN; i++) {
            const w = i < xf ? smooth01(i / xf) : 1;
            const prevFade = i < xf && pos + i < rawMusic.n ? 1 - w : 1;
            music.l[pos + i] = music.l[pos + i] * prevFade + rawMusic.l[i] * w;
            music.r[pos + i] = music.r[pos + i] * prevFade + rawMusic.r[i] * w;
          }
          pos += rawMusic.n - xf;
        }
      }
      fadeEnds(music.l, 0.012, 0.14);
      fadeEnds(music.r, 0.012, 0.14);
      musicSource = path.basename(mp);
    } else {
      music = renderParametricScore(cfg, durS);
    }
  } else {
    music = renderParametricScore(cfg, durS);
  }

  // 1b. Pre-level music stem against narrator loudness so Bark-band stand-out checks match final balance!
  const voiceLufs = hasVoice ? measureLUFS(voice) : -18.0;
  const targetMusicOffset = Number(cfg.music_offset_db ?? -10.5);
  if (words.length) {
    const duck = buildSpeechDuckCurve(words, n);
    for (let i = 0; i < n; i++) { music.l[i] *= duck[i]; music.r[i] *= duck[i]; }
  }
  const mLufs = measureLUFS(music);
  if (mLufs > -65) music.gain(dbToLin((voiceLufs + targetMusicOffset) - mLufs));

  // 2. Merge explicit audio_cues.json cues + auto-extracted picture events from story.ts!
  const allCues = [];
  for (const c of (cfg.cues ?? [])) allCues.push({ source: "cues_json", ...c });
  for (const ev of picEvents) {
    const t = ev.t ?? (Number(ev.f ?? 0) / fps);
    const dup = allCues.some((c) => Math.abs((c.t ?? 0) - t) < 2.2 / fps && (c.kind === ev.kind || c.file === ev.kind));
    if (!dup) {
      allCues.push({
        source: "story_event",
        t,
        f: ev.f,
        kind: ev.kind,
        gain: ev.gain ?? 0.72,
        dur: ev.dur,
        pan: ev.pan,
        lane: ev.lane ?? "hits",
        duckDb: ev.duckDb,
        riseFrames: ev.riseFrames,
        space: ev.space,
        params: ev.params ?? {},
        label: ev.label ?? `${ev.kind} (auto f${ev.f})`,
      });
    }
  }
  allCues.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));

  // 3. Render SFX cues into lane buses (hero, hits, amb) + room IR convolution + Bark stand-out check!
  const sfxHero = new StereoBuf(n);
  const sfxHits = new StereoBuf(n);
  const sfxAmb = new StereoBuf(n);
  const sfxMap = cfg.sfx_files ?? {};
  const loadedFiles = new Map();
  const irCache = new Map();
  const defaultSpace = cfg.default_space ?? null;
  const ducks = [];
  const heroDucks = [];
  const rises = Array.isArray(cfg.rises) ? [...cfg.rises] : [];
  const cueLog = [];

  const getSpaceIR = (spec) => {
    if (!spec) return null;
    const key = JSON.stringify(spec);
    if (!irCache.has(key)) irCache.set(key, createSpaceIR(spec));
    return irCache.get(key);
  };

  for (let idx = 0; idx < allCues.length; idx++) {
    const c = allCues[idx];
    const t0 = Number(c.t ?? (Number(c.f ?? 0) / fps));
    const kind = String(c.kind ?? "whoosh");
    const lane = String(c.lane ?? "hits");
    let gain = Number(c.gain ?? 0.65);

    let sig;
    if (kind === "file" || sfxMap[kind]) {
      const fKey = c.file ?? kind;
      const fname = sfxMap[fKey] ?? fKey;
      const fp = path.isAbsolute(fname) ? fname : path.join(HERE, fname);
      if (fs.existsSync(fp)) {
        if (!loadedFiles.has(fp)) loadedFiles.set(fp, readAudio48k(fp));
        const raw = loadedFiles.get(fp);
        const durCap = Number(c.dur ?? Math.min(3.5, raw.n / SR));
        const maxN = Math.min(raw.n, ns(durCap));
        sig = raw.slice(0, maxN / SR);
        const fOut = Math.min(0.18, Math.max(0.02, (sig.n / SR) * 0.14));
        fadeEnds(sig.l, 0.003, fOut);
        fadeEnds(sig.r, 0.003, fOut);
      } else {
        sig = renderPhysicalSfx(fKey.includes("boom") ? "boom" : "whoosh", { dur: c.dur ?? 1.1, pan: c.pan ?? 0 }, 300 + idx);
      }
    } else {
      sig = renderPhysicalSfx(kind, { dur: c.dur, pan: c.pan ?? 0, ...(c.params ?? {}) }, 500 + idx * 17);
    }

    // Optional parametric synthetic room reverb IR convolution
    const spSpec = c.space === false ? null : (c.space ?? defaultSpace);
    const wet = Number(c.wet ?? (spSpec?.wet ?? 0.24));
    if (spSpec && wet > 0.01 && lane !== "amb") {
      const ir = getSpaceIR(spSpec);
      const conv = convolveStereo(sig, ir);
      const dryWet = new StereoBuf(Math.max(sig.n, conv.n));
      dryWet.addStereo(sig, { at: 0, g: 1.0 });
      dryWet.addStereo(conv, { at: 0, g: wet });
      sig = dryWet;
    }

    // Bark-band perceptual stand-out check against music (lifts buried impacts gently)
    let liftDb = 0;
    if (lane !== "amb" && music.peak() > 1e-4) {
      const needDb = lane === "hero" ? 4.5 : lane === "hits" ? 1.5 : -1.5;
      const so = measureStandOutDb(sig, gain, Math.round(t0 * SR), music);
      liftDb = clamp(needDb - so, 0, lane === "hero" ? 5.5 : 3.5);
      gain *= dbToLin(liftDb);
    }

    // Soft per-cue peak safety
    const pk = sig.peak() * gain;
    if (pk > 0.92) gain *= 0.92 / pk;

    const targetBus = lane === "hero" ? sfxHero : lane === "amb" ? sfxAmb : sfxHits;
    targetBus.addStereo(sig, { at: t0, g: gain });

    if (c.duckDb || lane === "hero") {
      const dk = Number(c.duckDb ?? (lane === "hero" ? 4.5 : 0));
      if (dk > 0.2) ducks.push([t0, dk, dk >= 4 ? 0.24 : 0.15, 0.06]);
    }
    if (lane === "hero" || Number(c.duckDb ?? 0) >= 4.0) {
      heroDucks.push([t0, 3.6, 0.16, 0.04]);
    }
    if (c.riseFrames && Number(c.riseFrames) > 0) {
      rises.push({ t: t0, rampFrames: Number(c.riseFrames), shutFrames: 2.5, holdDb: -10, shutDb: -19, liftDb: 2.5 });
    }
    cueLog.push(
      `- \`${t0.toFixed(2).padStart(5)}s\` (f${String(Math.round(t0 * fps)).padStart(4)}) | \`${(c.file ?? kind).padEnd(18)}\` | lane \`${lane.padEnd(4)}\` | lift \`+${liftDb.toFixed(1)} dB\` | ${c.label ?? c.source}`
    );
  }

  // Hero-to-bed sidechain ducking so climax hits cut clean through ambience & layered impacts
  if (heroDucks.length) {
    applyImpactDucks(sfxAmb, heroDucks, 1.15, true);
    applyImpactDucks(sfxHits, heroDucks, 0.8, false);
  }
  // 4. Active-block SFX Leveling, Dual-Band Voice Clarity Carving, Twist Silence & Pre-Impact Rises
  const silences = collectSilences(cfg.acts ?? {}, durS);
  applyTwistSilences(music, [sfxAmb, sfxHits], silences);
  const sfx = new StereoBuf(n);
  sfx.addStereo(sfxAmb);
  sfx.addStereo(sfxHits);
  sfx.addStereo(sfxHero);
  const sActLufs = measureActiveLUFS(sfx, -44);
  if (sActLufs > -60) {
    const sfxOffset = Number(cfg.sfx_offset_db ?? -8.0);
    let sfxTrimDb = clamp((voiceLufs + sfxOffset) - sActLufs, -8.5, 5.0);
    // Keep high-crest SFX transients clean relative to voice headroom before master limiter
    const maxSfxPk = dbToLin(voiceLufs + 10.5);
    const curPk = sfx.peak() * dbToLin(sfxTrimDb);
    if (curPk > maxSfxPk && curPk > 1e-6) sfxTrimDb += linToDb(maxSfxPk / curPk);
    sfx.gain(dbToLin(sfxTrimDb));
  }

  if (hasVoice) {
    const vEnv = envelopeFollower(voice, 0.012, 0.16);
    const vRef = dbToLin(voiceLufs + 2.5);
    carveVoicePresence(music, vEnv, vRef, 4.5, 2350, 0.68, 3.2);
    carveVoicePresence(sfx, vEnv, vRef, 5.2, 2750, 0.58, 2.4);
  }
  tameSustainHarsh(sfx, 4.5);
  applyImpactDucks(music, ducks, 1.0, true);
  applyPreImpactRises(music, sfx, rises, fps);

  // 5. Master Bus Sum, Subsonic HPF, Glue Compression & Iterative BS.1770-4 LUFS Mastering
  const master = new StereoBuf(n);
  master.addStereo(voice);
  master.addStereo(music);
  master.addStereo(sfx);
  hp(master.l, 26);
  hp(master.r, 26);

  const targetLufs = Number(cfg.target_lufs ?? -14.5);
  const ceilDb = Math.min(-1.55, Number(cfg.true_peak_db ?? -1.55));
  const preLufs = measureLUFS(master);
  const preGain = preLufs > -65 ? dbToLin(targetLufs - preLufs) : 1.0;
  master.gain(preGain);
  const glueGr = busGlue(master, { thrDb: targetLufs - 0.5, ratio: 1.5 });

  let trim = 1.0, limWorst = 0;
  const baseCopy = master.clone();
  for (let it = 0; it < 4; it++) {
    master.l.set(baseCopy.l);
    master.r.set(baseCopy.r);
    master.gain(trim);
    limWorst = lookaheadLimit(master, { ceilDb, lookSec: 0.005, relSec: 0.1 });
    const cur = measureLUFS(master);
    if (cur <= -65 || Math.abs(cur - targetLufs) < 0.08) break;
    trim *= dbToLin(targetLufs - cur);
  }
  const tpCheck = measureTruePeakDb(master);
  if (tpCheck > ceilDb) master.gain(dbToLin(ceilDb - 0.02 - tpCheck));

  // Smooth 20ms tail fade-out
  const tailN = Math.min(n, ns(0.02));
  for (let i = 0; i < tailN; i++) {
    const g = i / tailN;
    master.l[n - 1 - i] *= g;
    master.r[n - 1 - i] *= g;
  }

  if (voiceInputHash !== (fs.existsSync(VOICE_WAV) ? fileDigest(VOICE_WAV) : null) ||
      wordsInputHash !== (fs.existsSync(WORDS_JSON) ? fileDigest(WORDS_JSON) : null) ||
      cueHash !== (fs.existsSync(CUES_JSON) ? fileDigest(CUES_JSON) : null) ||
      eventsHash !== (fs.existsSync(EVENTS_JSON) ? fileDigest(EVENTS_JSON) : null)) {
    throw new Error("Voice, alignment or cue inputs changed during mixing; retry with frozen inputs");
  }
  writeWav(OUT_MIX, master, 24);
  const stemScale = preGain * trim;
  if (hasVoice) writeWav(path.join(HERE, "stem_voice.wav"), voice.clone().gain(stemScale), 24);
  writeWav(path.join(HERE, "stem_music.wav"), music.clone().gain(stemScale), 24);
  writeWav(path.join(HERE, "stem_sfx.wav"), sfx.clone().gain(stemScale), 24);

  const finalLufs = measureLUFS(master);
  const finalTp = measureTruePeakDb(master);
  fs.writeFileSync(path.join(path.dirname(OUT_MIX), "mastering.json"), JSON.stringify({
    schema_version: 1, lufs: finalLufs, true_peak_estimate_dbtp: finalTp,
    mix_sha256: createHash("sha256").update(fs.readFileSync(OUT_MIX)).digest("hex"),
    voice_sha256: voiceInputHash,
    words_sha256: wordsInputHash,
    cues_sha256: cueHash, events_sha256: eventsHash,
    selected_take: selectedTake ? {
      take_id: selectedTake.take_id,
      performance_note: selectedTake.performance_note,
      rights_evidence: selectedTake.rights_evidence,
      decision_ref: selectedTake.decision_ref,
      voice_sha256: voiceInputHash,
      words_sha256: wordsInputHash,
    } : null,
    twist_silence_windows: silences,
    limiter_peak_gr_db: -limWorst, glue_peak_gr_db: glueGr, voice_crest_peak_gr_db: voiceCrestGr,
    duration_s: durS, has_voice: hasVoice,
  }, null, 2) + "\n");
  const finalMusicLufs = measureLUFS(music.clone().gain(stemScale));
  const finalSfxAct = measureActiveLUFS(sfx.clone().gain(stemScale), -44);
  const finalVoiceLufs = hasVoice ? measureLUFS(voice.clone().gain(stemScale)) : -70;
  const silenceDesc = silences.length
    ? silences.map((s) => `${s.start_s.toFixed(2)}s–${s.end_s.toFixed(2)}s (${s.depth_db} dB)`).join(", ")
    : "none";
  const report = [
    `# Voidmetric v4.2 Physical Audio Studio Report`,
    ``,
    `- **Master Mix:** \`${finalLufs.toFixed(2)} LUFS\` | True Peak: \`${finalTp.toFixed(2)} dBTP\` | Duration: \`${durS.toFixed(3)} s\``,
    `- **Bus Glue Max GR:** \`-${glueGr.toFixed(2)} dB\` | **Limiter Max GR:** \`${limWorst.toFixed(2)} dB\``,
    `- **Music Source:** \`${musicSource}\` (\`${finalMusicLufs.toFixed(2)} LUFS\`) | **Twist Silences:** \`${silenceDesc}\``,
    `- **SFX Stem (Active):** \`${finalSfxAct.toFixed(2)} LUFS\` | **Cues Placed:** \`${allCues.length}\` (auto-snapped from \`events.json\`: \`${picEvents.length}\`) | **Pre-Impact Rises:** \`${rises.length}\``,
    `- **Voiceover Stem:** ${hasVoice ? `\`${finalVoiceLufs.toFixed(2)} LUFS\` (${voiceUntouched ? "untouched" : "subsonic HPF + gentle sibilance/crest guard"} + dual-band 340Hz/2.4kHz bed carve)` : "*(instrumental / SFX test render — no voice.wav)*"}`,
    ``,
    `## Cue Sheet`,
    ...(cueLog.length ? cueLog : ["- *(no SFX cues configured yet)*"]),
    ``,
  ].join("\n");
  fs.writeFileSync(path.join(HERE, "cues_report.md"), report, "utf-8");
  console.log(`Mastered ${OUT_MIX} | ${finalLufs.toFixed(2)} LUFS | ${finalTp.toFixed(2)} dBTP | lim=${limWorst.toFixed(2)}dB | silences=${silences.length} | cues=${allCues.length}`);
}

main();
