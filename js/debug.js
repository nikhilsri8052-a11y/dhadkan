/** Shows how good the camera signal is. Only loaded when the address ends in ?debug. */

import { CHECK_SECONDS } from './check.js';

const details = document.createElement('p');
document.getElementById('wave').after(details);

export function showDetails(check, video) {
  const { clearness, rate, agreeing } = check.clearestWave(CHECK_SECONDS);
  const brightness = check.colours.map((patch) => Math.round(patch[0].at(-1)));
  details.textContent = [
    `${video.videoWidth}x${video.videoHeight}`,
    `${Math.round(check.times.length / check.seconds)} frames a second`,
    `brightness ${brightness.join(' ')}`,
    `clearness ${Math.round(clearness)} at ${Math.round(rate)} (${agreeing} of 4 agree)`,
    `${check.faceMoves} moves`,
    video.srcObject?.getVideoTracks()[0]?.label,
  ].join(', ');
}

/** Saves the average skin colours, which are numbers only. No picture is saved. */
export function saveReadings({ mode, times, colours, shoulderHeights, faceMoves }) {
  const readings = { mode, details: details.textContent, faceMoves, times, colours, shoulderHeights };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(readings)], { type: 'application/json' }));
  link.download = 'dhadkan-readings.json';
  link.click();
  URL.revokeObjectURL(link.href);
}