/**
 * One 30-second check: collects skin colour and shoulder movement from each video
 * frame, and reads the pulse and breathing from them.
 *
 * A reading is null whenever the signal is not clear enough. It is never guessed.
 */

import { OVAL, canFindFaces, findFace } from './face-finder.js';
import { breathRate, pulseRate, pulseWave, removeDrift, resample, smooth } from './signal.js';

export const CHECK_SECONDS = 30;
export const LONGEST_CHECK = 45; // a noisy camera gets this much longer before giving up

const LIVE_SECONDS = 12; // the live pulse uses the most recent part only
const LIVE_CLEARNESS = 35;
const FINAL_CLEARNESS = 40;
const AGREED_CLEARNESS = 30; // enough when most parts of the face show the same pulse
const BREATH_CLEARNESS = 0.4;

const WIDTH = 320;
const HEIGHT = 240;
const FACE_DETAIL = 2; // the face is drawn at twice the size, because more pixels average out more noise
const WHOLE_PICTURE = [[0, 0, WIDTH, HEIGHT]];
const SKIN_PATCHES = [
  // x, y, width, height when the face fills the oval
  [130, 42, 60, 20], // forehead
  [112, 102, 32, 34], // one cheek
  [176, 102, 32, 34], // other cheek
];

const FACE_SEARCH_GAP = 0.2; // seconds between searches
const FACE_LOST_AFTER = 0.6; // seconds
const FACE_SIGHTINGS = 5; // the middle one of these is used, because each search wobbles a little
const FACE_MOVED = 6; // smaller shifts are ignored, so a still face gives a still picture
const FACE_RESIZED = 0.08;
const FACE_JUMPED = 20; // a real movement, to follow at once
const FACE_REPLACED = 90; // a jump this big is another person
const MOVES_ALLOWED = 6; // more than this and body movement would be read as breathing
const WARN_AFTER = 12; // bad frames in a row
const RESTART_AFTER = 60; // about 2 seconds, so a laugh or a wobble does not lose the check
const WAVE_SAMPLES = 150;
const WAVE_FADE = 24; // the newest samples are still building up

const scenePicture = newPicture(1);
const facePicture = newPicture(FACE_DETAIL);

export class Check {
  constructor(mode) {
    this.mode = mode;
    this.patches = mode === 'face' ? SKIN_PATCHES : WHOLE_PICTURE;
    this.followsFace = mode === 'face' && canFindFaces();
    this.face = null;
    this.faceTarget = null;
    this.faceSightings = [];
    this.faceSearchedAt = -Infinity;
    this.faceSeenAt = -Infinity;
    this.badFrames = 0;
    this.problem = null; // what is wrong with the picture right now
    this.clearSamples();
  }

  clearSamples() {
    this.times = [];
    this.colours = this.patches.map(() => [[], [], []]); // patch, then red, green, blue
    this.shoulderY = 0;
    this.shoulderHeights = [];
    this.previousShoulders = null;
    this.recentPulses = [];
    this.faceMoves = 0;
    this.movedAt = -Infinity;
    this.wave = [];
    this.pulse = null;
    this.breaths = null;
  }

  get seconds() {
    return this.times.length ? this.times.at(-1) - this.times[0] : 0;
  }

  get justMoved() {
    return this.times.length > 0 && this.times.at(-1) - this.movedAt < 1.5;
  }

  /** Adds one video frame. Bad frames are skipped, and `problem` says what is wrong. */
  addFrame(video, time) {
    const crop = sceneCrop(video);
    drawPicture(scenePicture, video, crop);
    if (this.followsFace) this.followFace(video, time);
    if (this.face) this.faceMiddle = (this.face.x - crop.x) / crop.scale;
    if (this.mode === 'face') drawPicture(facePicture, video, this.face ? faceCrop(this.face) : crop);

    const picture = this.mode === 'face' ? facePicture : scenePicture;
    const colours = this.patches.map((patch) => averageColour(picture, patch));
    const problem = this.findProblem(averageOf(colours));
    this.badFrames = problem ? this.badFrames + 1 : 0;
    this.problem = this.badFrames > WARN_AFTER ? problem : null;
    if (this.badFrames === RESTART_AFTER) this.clearSamples();
    if (problem) return;

    this.times.push(time);
    colours.forEach((colour, patch) => {
      colour.forEach((value, channel) => this.colours[patch][channel].push(value));
    });
    if (this.mode === 'face') this.addMovement(time);
    else this.addFingerWave(colours[0]);
  }

  findProblem([red, green, blue]) {
    if (this.mode === 'finger') {
      const covered = red > 55 && red > 1.35 * green && red > 1.35 * blue;
      return covered ? null : 'coverCamera';
    }
    if (red <= 50) return 'tooDark';
    if (this.followsFace) return this.face ? null : 'noFace';
    const looksLikeSkin = red > blue * 1.08 && red > green * 1.04;
    return looksLikeSkin ? null : 'noFace';
  }

  /** Keeps `this.face` on the person as they move, gliding so the skin colour never jumps. */
  followFace(video, time) {
    if (time - this.faceSearchedAt >= FACE_SEARCH_GAP) {
      this.faceSearchedAt = time;
      const found = this.searchForFace(video);
      if (found) {
        this.faceSeenAt = time;
        this.aimAt(found);
      }
    }
    if (time - this.faceSeenAt > FACE_LOST_AFTER) {
      this.face = this.faceTarget = null;
      this.faceSightings = [];
    }
    if (!this.face) return;
    for (const key of ['x', 'y', 'scale']) {
      this.face[key] += (this.faceTarget[key] - this.face[key]) * 0.15;
    }
  }

  searchForFace(video) {
    try {
      return findFace(video);
    } catch (error) {
      console.warn('Face finder stopped. Using the fixed oval instead.', error);
      this.followsFace = false;
      return null;
    }
  }

  aimAt(found) {
    if (!this.faceTarget) {
      this.faceTarget = found;
      this.face = { ...found };
      return;
    }
    const jump = this.shiftTo(found);
    if (jump > FACE_REPLACED) {
      this.clearSamples();
      this.face = { ...found };
    }
    if (jump > FACE_JUMPED) this.faceSightings = [];
    this.faceSightings = [...this.faceSightings, found].slice(-FACE_SIGHTINGS);

    const steady = {};
    for (const key of ['x', 'y', 'scale']) steady[key] = median(this.faceSightings.map((s) => s[key]));
    const resize = Math.abs(steady.scale / this.faceTarget.scale - 1);
    if (this.shiftTo(steady) > FACE_MOVED || resize > FACE_RESIZED) {
      this.faceTarget = steady;
      this.faceMoves++;
    }
  }

  /** How far a face is from where we are aiming, in pixels of the oval picture. */
  shiftTo({ x, y, scale }) {
    return Math.hypot(x - this.faceTarget.x, y - this.faceTarget.y) / scale;
  }

  /** Where to draw the oval over the 320x240 picture, or null to leave it in the middle. */
  ovalPosition(video) {
    if (!this.face) return null;
    const scene = sceneCrop(video);
    const face = faceCrop(this.face);
    return {
      x: (face.x - scene.x) / scene.scale,
      y: (face.y - scene.y) / scene.scale,
      scale: face.scale / scene.scale,
    };
  }

  addMovement(time) {
    const shoulders = shrinkShoulders(scenePicture.getImageData(0, 0, WIDTH, HEIGHT).data);
    if (this.previousShoulders) {
      const middle = this.face ? this.faceMiddle : WIDTH / 2;
      this.shoulderY += verticalShift(this.previousShoulders, shoulders, middle);
    }
    this.previousShoulders = shoulders;
    this.shoulderHeights.push(this.shoulderY);

    const forehead = this.colours[0][1];
    if (forehead.length > 2 && Math.abs(forehead.at(-1) / forehead.at(-2) - 1) > 0.03) {
      this.movedAt = time;
    }
  }

  addFingerWave([red]) {
    const channel = this.colours[0][red > 250 ? 1 : 0]; // red can be too bright to change
    const recent = channel.slice(-30);
    const average = recent.reduce((sum, value) => sum + value, 0) / recent.length;
    this.wave.push((average - channel.at(-1)) / average);
    if (this.wave.length > WAVE_SAMPLES) this.wave.shift();
  }

  /** Updates the live numbers and wave from the most recent seconds. */
  updateLive() {
    const best = this.clearestWave(LIVE_SECONDS);
    if (best.clearness > LIVE_CLEARNESS) {
      this.recentPulses = [...this.recentPulses, best.rate].slice(-5);
      this.pulse = Math.round(median(this.recentPulses));
    }
    if (this.mode === 'finger') return;
    const steady = smooth(removeDrift(best.wave, 18), 2);
    this.wave = Array.from(steady.slice(0, -WAVE_FADE).slice(-WAVE_SAMPLES));
    if (this.seconds > 18) this.breaths = this.readBreaths();
  }

  /** Reads the final numbers from the last 30 seconds. `pulse` is null if they are not clear enough. */
  read() {
    const best = this.clearestWave(CHECK_SECONDS);
    const isClear =
      best.clearness > FINAL_CLEARNESS || (best.clearness > AGREED_CLEARNESS && best.agreeing >= 3);
    return {
      pulse: isClear ? Math.round(best.rate) : null,
      breaths: this.mode === 'face' ? this.readBreaths() : null,
    };
  }

  readBreaths() {
    if (this.faceMoves > MOVES_ALLOWED) return null;
    const { rate, clearness } = breathRate(resample(this.times, this.shoulderHeights));
    return clearness > BREATH_CLEARNESS ? Math.round(rate) : null;
  }

  /** Makes a pulse wave from each patch and from all patches together, and keeps the clearest. */
  clearestWave(seconds) {
    const first = this.times.findIndex((time) => time >= this.times.at(-1) - seconds);
    const times = this.times.slice(first);
    const patches = this.colours.map((patch) =>
      patch.map((channel) => resample(times, channel.slice(first))),
    );
    const waves =
      this.mode === 'finger'
        ? patches[0].slice(0, 2).map((channel) => channel.map((value) => -value)) // more blood, darker picture
        : [averagePatch(patches), ...patches].map((patch) => pulseWave(...patch));
    const readings = waves
      .map((wave) => ({ wave, ...pulseRate(wave) }))
      .sort((a, b) => b.clearness - a.clearness);
    const [best] = readings;
    return { ...best, agreeing: readings.filter(({ rate }) => Math.abs(rate - best.rate) < 5).length };
  }
}

/** A 320x240 picture, stored with `detail` times as many pixels each way. */
function newPicture(detail) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * detail;
  canvas.height = HEIGHT * detail;
  return canvas.getContext('2d', { willReadFrequently: true });
}

/** The middle of the video, cut to 4:3. */
function sceneCrop({ videoWidth, videoHeight }) {
  const scale = Math.min(videoWidth / WIDTH, videoHeight / HEIGHT);
  return {
    x: (videoWidth - WIDTH * scale) / 2,
    y: (videoHeight - HEIGHT * scale) / 2,
    scale,
  };
}

/** The part of the video that puts this face exactly in the oval. */
function faceCrop({ x, y, scale }) {
  return { x: x - OVAL.eyesX * scale, y: y - OVAL.eyesY * scale, scale };
}

function drawPicture(picture, video, { x, y, scale }) {
  const { width, height } = picture.canvas;
  picture.clearRect(0, 0, width, height);
  picture.drawImage(video, x, y, WIDTH * scale, HEIGHT * scale, 0, 0, width, height);
}

function averageColour(picture, patch) {
  const detail = picture.canvas.width / WIDTH;
  const pixels = picture.getImageData(...patch.map((value) => value * detail)).data;
  let red = 0;
  let green = 0;
  let blue = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    red += pixels[i];
    green += pixels[i + 1];
    blue += pixels[i + 2];
  }
  const count = pixels.length / 4;
  return [red / count, green / count, blue / count];
}

const averageOf = (colours) =>
  [0, 1, 2].map((c) => colours.reduce((sum, colour) => sum + colour[c], 0) / colours.length);

const averagePatch = (patches) =>
  [0, 1, 2].map((c) =>
    patches[0][c].map((_, i) => patches.reduce((sum, patch) => sum + patch[c][i], 0) / patches.length),
  );

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

// The shoulder strip at the bottom of the picture, shrunk 4 times to steady it.
// `reach` is how far to look on each side of the person, so people walking behind do not count.
const STRIP = { width: 80, height: 12, top: 47, shrink: 4, reach: 25 };

function shrinkShoulders(pixels) {
  const { width, height, top, shrink } = STRIP;
  const strip = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dy = 0; dy < shrink; dy++) {
        for (let dx = 0; dx < shrink; dx++) {
          const i = (((top + y) * shrink + dy) * WIDTH + x * shrink + dx) * 4;
          sum += pixels[i + 1];
        }
      }
      strip[y * width + x] = sum / shrink ** 2;
    }
  }
  return strip;
}

/** How far the strip around `middle` moved up or down between two frames, by least squares. */
function verticalShift(before, after, middle) {
  const { width, height, shrink, reach } = STRIP;
  const centre = Math.round(middle / shrink);
  const left = Math.max(0, centre - reach);
  const right = Math.min(width, centre + reach);
  let top = 0;
  let bottom = 1;
  for (let y = 1; y < height - 1; y++) {
    for (let x = left; x < right; x++) {
      const i = y * width + x;
      const slope = (before[i + width] - before[i - width]) / 2;
      top += (before[i] - after[i]) * slope;
      bottom += slope * slope;
    }
  }
  return top / bottom;
}
