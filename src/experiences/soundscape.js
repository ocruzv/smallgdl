import { viewport, clamp } from "../core/viewport.js";
import { cameraPoint } from "../render/geometry.js";
import { places } from "../places/catalog.js";
import { world } from "./calendar.js";
import { transitHits } from "../mobility/transit.js";
import { clockState } from "../mobility/animation.js";
let audio,
  master,
  rain,
  next = 0;
export let enabled = false;
// No microphone, files, network or autoplay. Create the graph on a user gesture.
export function toggleSound() {
  try {
    if (!audio) {
      audio = new AudioContext();
      master = audio.createGain();
      master.gain.value = 0;
      master.connect(audio.destination);
      const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const wind = audio.createBufferSource(),
        filter = audio.createBiquadFilter();
      wind.buffer = buffer;
      wind.loop = true;
      filter.type = "lowpass";
      filter.frequency.value = 2200;
      rain = audio.createGain();
      rain.gain.value = 0;
      wind.connect(filter).connect(rain).connect(master);
      wind.start();
    }
    enabled = !enabled;
    syncAudio();
    if (enabled) bell(0);
  } catch {
    enabled = false;
  }
  return enabled;
}
export function syncAudio() {
  if (!audio) return;
  if (enabled && !document.hidden) {
    audio.resume().catch(() => {});
    master.gain.setTargetAtTime(0.24, audio.currentTime, 0.03);
  } else audio.suspend().catch(() => {});
  if (!clockState.playing) rain.gain.setTargetAtTime(0, audio.currentTime, 0.1);
}
export function note(hz, length, volume, pan = 0, delay = 0, end = hz) {
  if (!enabled || document.hidden) return;
  const t = audio.currentTime + delay,
    osc = audio.createOscillator(),
    env = audio.createGain(),
    pos = audio.createStereoPanner();
  pos.pan.value = clamp(pan, -1, 1);
  osc.frequency.setValueAtTime(hz, t);
  osc.frequency.exponentialRampToValueAtTime(end, t + length);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(volume, t + 0.011);
  env.gain.exponentialRampToValueAtTime(0.00004, t + length);
  osc.connect(env).connect(pos).connect(master);
  osc.start(t);
  osc.stop(t + length + 0.02);
}
export function bell(side) {
  for (const [ratio, gain, life] of [
    [0.5, 0.15, 3.6],
    [1, 0.35, 3.15],
    [1.004, 0.13, 2.45],
    [1.198, 0.12, 1.65],
    [1.5, 0.08, 1.4],
    [2.003, 0.13, 2.25],
    [2.74, 0.054, 0.56],
    [3.018, 0.05, 0.68],
    [4.17, 0.049, 0.31],
    [5.48, 0.031, 0.18],
  ])
    note((side ? 392 : 261.63) * ratio, life, gain, side ? 0.42 : -0.42);
}
export function soundscape(t) {
  if (!enabled || !clockState.playing) return;
  const now = audio.currentTime;
  if (now < next) return;
  next = now + 2.5 + Math.random() * 2;
  const z = viewport.camera.z;
  rain.gain.setTargetAtTime(world.rain ? 0.12 : 0, now, 0.6);
  if (z < 0.55) return;
  const located = (x, y) => {
    const a = (2 * x) / viewport.width - 1,
      b = (2 * y) / viewport.height - 1;
    return [clamp(1 - Math.hypot(a, b) * 0.8, 0, 1) * Math.min(1, z / 3), a];
  };
  const [v, p] = located(...cameraPoint(places.cathedral.point));
  const unit = !viewport.plate && transitHits.find((u) => u.t.rail);
  const id = world.event?.id;
  if (id === "tejuino" || id === "mercado" || id === "torta") {
    for (const [i, f] of [740, 988, 880, 1108].entries())
      note(f, 0.28, 0.16, Math.sin(t), i * 0.14, f * 1.04);
  } else if (id === "prisa" || id === "festejo") {
    for (const f of [365, 466]) note(f, 0.52, 0.19, Math.cos(t));
  } else if (unit) {
    const [a, b] = located(unit.x, unit.y);
    note(204, 1.7, 0.34 * a, b, 0, 154);
    note(856, 1.4, 0.12 * a, b, 0.3, 628);
  } else if (v > 0.5 && Math.random() < 0.26) note(523, 2, 0.21 * v, p);
  else if (world.night < 0.45 && !world.rain) {
    note(2300, 0.16, 0.075, p * 0.4, 0, 3280);
    note(2790, 0.22, 0.06, p * 0.4, 0.22, 2110);
  }
}
