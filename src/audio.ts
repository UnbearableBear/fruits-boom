import type { Fruit, FruitName } from "./fruits.ts";
import { readNumber, saveNumber } from "./storage.ts";
import { pick, rand } from "./util.ts";

/* Real CC0 recordings only (see CREDITS.md): no synthesized sound, no reverb. */

const files = import.meta.glob<string>("./sounds/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
});
const buffers = new Map<string, AudioBuffer>();

let context: AudioContext | null = null;
let output: GainNode | null = null;
/** All sounds go through it: it makes them softer. */
let softener: BiquadFilterNode | null = null;
const VOLUME = 0.8;
let soundOn = readNumber("sound") !== 0;

export function isSoundOn(): boolean {
  return soundOn;
}

/** Sounds go on silently while they are off, so that the music comes back where it should be. */
export function setSoundOn(on: boolean): void {
  soundOn = on;
  saveNumber("sound", Number(on));
  if (context) output?.gain.setTargetAtTime(on ? VOLUME : 0, context.currentTime, 0.02);
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

async function loadSound(audio: AudioContext, path: string, url: string): Promise<void> {
  try {
    const response = await fetch(url);
    const name = path.replace(/^.*\/|\.mp3$/g, "");
    buffers.set(name, await audio.decodeAudioData(await response.arrayBuffer()));
  } catch {
    // The game stays playable without this sound.
  }
}

/** Creates the audio context, or resumes it: browsers only allow sound after a touch. */
export function startAudio(): void {
  if (context) {
    if (context.state !== "running" && !document.hidden) void context.resume();
    return;
  }
  try {
    context = new AudioContext();
  } catch {
    return;
  }
  output = context.createGain();
  output.gain.value = soundOn ? VOLUME : 0;
  softener = context.createBiquadFilter();
  softener.type = "lowpass";
  softener.frequency.value = 4200;
  softener.Q.value = 0.3;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.ratio.value = 6;
  softener.connect(output).connect(compressor).connect(context.destination);
  for (const [path, url] of Object.entries(files)) void loadSound(context, path, url);
}

export function pauseAudio(paused: boolean): void {
  if (paused) void context?.suspend();
  else void context?.resume();
}

/**
 * Is sound allowed yet? Before the first touch, sounds would wait and then all play at once. A button may still play
 * its own sound: its touch is what allows it.
 */
const isAllowed = () => context?.state === "running";

/** For the tests. */
export function audioStatus() {
  return {
    state: context?.state,
    music: party.length > 0,
    volume: output?.gain.value,
    loaded: buffers.size,
    expected: Object.keys(files).length,
  };
}

export function play(
  names: string | string[],
  delay: number,
  rate: number,
  volume: number,
): Voice | null {
  const name = Array.isArray(names) ? pick(names) : names;
  const buffer = buffers.get(name);
  if (!context || !softener || !buffer) return null;
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain).connect(softener);
  source.start(context.currentTime + delay);
  return { source, gain };
}

/** Plays a sound after a delay, with a fade-in. */
function fadeIn(name: string, delay: number, fade: number, volume: number): Voice | null {
  const voice = play(name, delay, 1, volume);
  if (voice && context) {
    const start = context.currentTime + delay;
    const { gain } = voice.gain;
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(0.0001, context.currentTime);
    gain.setValueAtTime(0.0001, start);
    gain.linearRampToValueAtTime(volume * 0.35, start + fade * 0.5);
    gain.linearRampToValueAtTime(volume, start + fade);
  }
  return voice;
}

/** The music of the first screen, or the music and the cheering of the final party. */
let party: Voice[] = [];

export function stopParty(): void {
  if (context) {
    for (const { source, gain } of party) {
      const volume = gain.gain.value;
      gain.gain.cancelScheduledValues(0);
      gain.gain.setValueAtTime(volume, context.currentTime);
      gain.gain.setTargetAtTime(0, context.currentTime, 0.06);
      source.stop(context.currentTime + 0.4);
    }
  }
  party = [];
}

/** Plays the music of the first screen, again and again, as soon as sound is allowed. */
export function keepMusicOn(): void {
  if (party.length || !isAllowed()) return;
  const voice = fadeIn("finale", 0, 1.5, 0.5);
  if (!voice) return;
  party = [voice];
  voice.source.onended = () => {
    party = party.filter((other) => other !== voice);
  };
}

const CHOP = ["chop1", "chop2", "chop3"];
const PULP = ["pulp1", "pulp2"];
const CRUNCH = ["crunch1", "crunch2", "crunch3"];
const CRACKLE = ["crackle1", "crackle2"];
const CRUNCHINESS: Partial<Record<FruitName, number>> = {
  apple: 1.35,
  pear: 1.2,
  pineapple: 1,
  lemon: 1.45,
  watermelon: 0.85,
};

export const sfx = {
  swish: () => {
    if (!isAllowed()) return;
    play(["whoosh1", "whoosh2"], 0, rand(0.85, 1.1), 0.3);
  },
  cut: (fruit: Fruit) => {
    if (!isAllowed()) return;
    const pitch = 1 / Math.max(0.9, fruit.scale);
    const crunch = CRUNCHINESS[fruit.name];
    play(CHOP, 0, pitch * rand(0.92, 1.08), 0.75);
    if (crunch) play(CRUNCH, 0.015, crunch * rand(0.94, 1.06), 0.8);
    play(PULP, 0.03, pitch * rand(0.85, 1.02), crunch ? 0.4 : 0.75);
  },
  launch: () => {
    play("whoosh1", 0, rand(0.7, 0.85), 0.12);
  },
  party: () => {
    stopParty();
    const voices = [fadeIn("finale", 1, 2.6, 0.8), fadeIn("cheer", 0.5, 1.4, 0.18)];
    party = voices.filter((voice) => voice !== null);
  },
  drip: () => {
    play("pop3", 0, rand(0.75, 1.05), 0.3);
  },
  parasol: () => {
    play("whoosh2", 0, 1.1, 0.35);
    play("tap", 0.3, 1.2, 0.5);
  },
  yuck: () => {
    play("pulp2", 0, 0.95, 0.7);
    play("splash", 0.03, 0.8, 0.6);
  },
  wipe: () => {
    play("cloth", 0, rand(1.1, 1.4), 0.4);
  },
  burstWave: () => {
    play("drum", 0, 1, 0.4);
  },
  countdown: (digit: number) => {
    play("tap", 0, digit === 1 ? 1.25 : 1, 0.9);
    play("pop3", 0, 0.8, 0.5);
  },
  go: () => {
    play("thud", 0, 1, 0.7);
    play("whoosh1", 0, 0.8, 0.6);
  },
  giantArrives: () => {
    play("thud", 0, 0.8, 0.8);
    play("bounce", 0.35, 0.8, 0.6);
  },
  slit: () => {
    play(PULP, 0, rand(0.6, 0.8), 0.45);
  },
  /** Slowed twigs, while the cracks spread for `duration` seconds. */
  crackle: (duration: number) => {
    if (!isAllowed()) return;
    const snaps = Math.max(2, Math.round(duration * 4.4));
    for (let i = 0; i < snaps; i++)
      play(CRACKLE, (i / snaps) * duration * 0.57, rand(0.5, 0.65), 0.45 + i * 0.08);
  },
  /** A real shot, slowed until it sounds like a cannon, with its long echo cut short. Lighter for a small fruit. */
  explode: (small: boolean) => {
    if (!context || !isAllowed()) return;
    const voice = play("boom", 0, small ? 0.75 : 0.6, small ? 1 : 1.8);
    const end = context.currentTime + (small ? 0.15 : 0.4);
    voice?.gain.gain.setTargetAtTime(0, end, small ? 0.1 : 0.25);
  },
  castStars: () => {
    play("whoosh1", 0.15, 0.55, 0.4);
    play("splash", 0.68, 1.1, 0.6);
    play("whoosh2", 0.68, 0.7, 0.8);
  },
};
