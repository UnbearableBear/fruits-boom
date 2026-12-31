import { pick } from "../lib/math.ts";
import { readNumber, saveNumber } from "./storage.ts";

/* Real CC0 recordings only (see CREDITS.md): no synthesized sound, no reverb. */

const files = import.meta.glob<string>("../assets/sounds/*.mp3", {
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

export interface Voice {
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
export const isAllowed = () => context?.state === "running";

/** For the tests. */
export function audioStatus() {
  return {
    state: context?.state,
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

/** The part of a sound to play again and again, in seconds. */
interface Loop {
  start: number;
  end: number;
}

/** Plays a sound after a delay, with a fade-in. With a loop, it goes on until it is stopped. */
export function fadeIn(
  name: string,
  delay: number,
  fade: number,
  volume: number,
  loop?: Loop,
): Voice | null {
  const voice = play(name, delay, 1, volume);
  if (voice && loop)
    Object.assign(voice.source, { loop: true, loopStart: loop.start, loopEnd: loop.end });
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

/** Turns a sound down until it is silent, after a delay. The larger `fade`, the slower. */
export function fadeOut({ gain }: Voice, delay: number, fade: number): void {
  if (context) gain.gain.setTargetAtTime(0, context.currentTime + delay, fade);
}

/** Fades out a sound at once, even in the middle of its fade-in. */
export function stop({ source, gain }: Voice): void {
  if (!context) return;
  const volume = gain.gain.value;
  gain.gain.cancelScheduledValues(0);
  gain.gain.setValueAtTime(volume, context.currentTime);
  gain.gain.setTargetAtTime(0, context.currentTime, 0.06);
  source.stop(context.currentTime + 0.4);
}
