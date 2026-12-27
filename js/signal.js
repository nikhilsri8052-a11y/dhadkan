/**
 * Signal maths: turns camera samples into a pulse and a breathing rate.
 * Pure functions with no page or camera code, so they can be tested on their own.
 */

export const SAMPLE_RATE = 30; // samples a second

const SLOWEST_PULSE = 40;
const FASTEST_PULSE = 240;
const SLOWEST_BREATH = 6;
const FASTEST_BREATH = 45;
const BREATH_STEP = 0.5;
const JUMP_LIMIT = 3; // times the usual size of the wave

/** Puts unevenly timed camera samples on an even 30-a-second grid. */
export function resample(times, values) {
  const start = times[0];
  const length = Math.floor((times[times.length - 1] - start) * SAMPLE_RATE);
  const even = new Float64Array(length);
  let j = 0;
  for (let i = 0; i < length; i++) {
    const time = start + i / SAMPLE_RATE;
    while (times[j + 1] < time) j++;
    const between = (time - times[j]) / (times[j + 1] - times[j] || 1);
    even[i] = values[j] + between * (values[j + 1] - values[j]);
  }
  return even;
}

/** Moving average over `reach` samples on each side. */
export function smooth(values, reach) {
  const length = values.length;
  const averages = new Float64Array(length);
  let sum = 0;
  let count = 0;
  let first = 0;
  let next = 0;
  for (let i = 0; i < length; i++) {
    while (next < length && next <= i + reach) {
      sum += values[next++];
      count++;
    }
    while (first < i - reach) {
      sum -= values[first++];
      count--;
    }
    averages[i] = sum / count;
  }
  return averages;
}

/** Removes slow drift, keeping only changes faster than the moving average. */
export function removeDrift(values, reach) {
  const drift = smooth(values, reach);
  return values.map((value, i) => value - drift[i]);
}

/** Caps sudden jumps, such as a turn of the head, so they cannot drown out the small steady beats. */
function limitJumps(values) {
  const sizes = values.map(Math.abs).sort((a, b) => a - b);
  const limit = JUMP_LIMIT * sizes[sizes.length >> 1];
  return values.map((value) => Math.max(-limit, Math.min(limit, value)));
}

/**
 * POS method (Wang et al. 2017): turns red, green and blue skin averages into
 * one pulse wave, and cancels brightness changes that hit all three together.
 */
export function pulseWave(red, green, blue) {
  const length = red.length;
  const window = Math.round(1.6 * SAMPLE_RATE);
  const wave = new Float64Array(length);

  for (let start = 0; start + window <= length; start++) {
    let meanRed = 0;
    let meanGreen = 0;
    let meanBlue = 0;
    for (let i = start; i < start + window; i++) {
      meanRed += red[i];
      meanGreen += green[i];
      meanBlue += blue[i];
    }
    meanRed /= window;
    meanGreen /= window;
    meanBlue /= window;

    const xs = [];
    const ys = [];
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumYY = 0;
    for (let i = start; i < start + window; i++) {
      const r = red[i] / meanRed;
      const g = green[i] / meanGreen;
      const b = blue[i] / meanBlue;
      const x = g - b;
      const y = g + b - 2 * r;
      xs.push(x);
      ys.push(y);
      sumX += x;
      sumY += y;
      sumXX += x * x;
      sumYY += y * y;
    }

    const varianceX = sumXX / window - (sumX / window) ** 2;
    const varianceY = sumYY / window - (sumY / window) ** 2;
    const balance = Math.sqrt(varianceX / (varianceY || 1));
    const mean = (sumX + balance * sumY) / window;
    for (let i = 0; i < window; i++) wave[start + i] += xs[i] + balance * ys[i] - mean;
  }
  return wave;
}

/** Power at each rate per minute. Multiplying by the rate removes the bias towards slow drift. */
function spectrum(values, slowest, fastest, step) {
  const length = values.length;
  const windowed = values.map(
    (value, i) => value * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1))),
  );
  const powers = [];
  for (let rate = slowest; rate <= fastest; rate += step) {
    const angle = (2 * Math.PI * rate) / 60 / SAMPLE_RATE;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let real = 0;
    let imaginary = 0;
    let x = 1;
    let y = 0;
    for (let i = 0; i < length; i++) {
      real += windowed[i] * x;
      imaginary -= windowed[i] * y;
      const nextX = x * cos - y * sin;
      y = x * sin + y * cos;
      x = nextX;
    }
    powers.push((real * real + imaginary * imaginary) * rate);
  }
  return powers;
}

/**
 * Finds the pulse in a wave. `clearness` is how far the best rate stands above
 * the noise floor (the median power). About 5 to 10 is only noise.
 */
export function pulseRate(wave) {
  const steady = limitJumps(removeDrift(wave, Math.round(SAMPLE_RATE * 0.6)));
  const powers = spectrum(steady, SLOWEST_PULSE, FASTEST_PULSE, 1);
  const powerAt = (rate) => powers[rate - SLOWEST_PULSE] || 0;

  let bestScore = 0;
  let best = 0;
  for (let rate = 43; rate < 185; rate++) {
    const score = powerAt(rate) + 0.5 * powerAt(2 * rate);
    if (score > bestScore) {
      bestScore = score;
      best = rate;
    }
  }
  if (!best) return { rate: 0, clearness: 0 };

  const noise = powers
    .filter((_, i) => {
      const rate = i + SLOWEST_PULSE;
      return Math.abs(rate - best) > 8 && Math.abs(rate - 2 * best) > 10;
    })
    .sort((a, b) => a - b);
  const noiseFloor = noise[noise.length >> 1] || 1e-12;

  const offset = peakOffset(powerAt(best - 1), powerAt(best), powerAt(best + 1));
  return {
    rate: best + (Math.abs(offset) < 1 ? offset : 0),
    clearness: bestScore / noiseFloor,
  };
}

/** Finds the breathing rate. `clearness` is the share of power held by the strongest peak. */
export function breathRate(shoulderHeight) {
  const steady = smooth(removeDrift(shoulderHeight, SAMPLE_RATE * 5), 8);
  const powers = spectrum(steady, SLOWEST_BREATH, FASTEST_BREATH, BREATH_STEP);

  let total = 0;
  let strongest = 0;
  let peak = 0;
  powers.forEach((power, i) => {
    total += power;
    if (power > strongest) {
      strongest = power;
      peak = i;
    }
  });
  if (!total) return { rate: 0, clearness: 0 };

  let nearPeak = 0;
  for (let i = -5; i <= 5; i++) nearPeak += powers[peak + i] || 0;
  return { rate: SLOWEST_BREATH + peak * BREATH_STEP, clearness: nearPeak / total };
}

/** Where the true peak lies between samples, from a parabola through three points. */
function peakOffset(before, at, after) {
  return (before - after) / (2 * (before - 2 * at + after) || 1);
}
