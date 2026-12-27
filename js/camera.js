/** Opens and closes the camera. Video is only ever shown and read, never saved. */

const CAMERA_SETTINGS = {
  face: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
  finger: { facingMode: { ideal: 'environment' }, width: { ideal: 320 }, height: { ideal: 240 } },
};

let wakeLock = null;

export async function openCamera(video, mode) {
  video.srcObject = await navigator.mediaDevices.getUserMedia({
    video: { ...CAMERA_SETTINGS[mode], frameRate: { ideal: 30 } },
  });
  await video.play();
  wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
}

export function closeCamera(video) {
  video.srcObject?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  wakeLock?.release();
  wakeLock = null;
}

/** Turns on the flash. Returns false if this phone or browser does not allow it. */
export async function turnOnFlash(video) {
  try {
    const [track] = video.srcObject.getVideoTracks();
    await track.applyConstraints({ advanced: [{ torch: true }] });
    return track.getSettings().torch === true;
  } catch {
    return false;
  }
}
