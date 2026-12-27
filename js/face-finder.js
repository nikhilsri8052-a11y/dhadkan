/**
 * Finds the face with Google MediaPipe. It runs on this device: no picture is sent anywhere.
 */

const LIBRARY = new URL('../vendor/mediapipe/', import.meta.url).href;

/** Where the eyes and mouth sit, in a 320x240 picture, when a face fills the on-screen oval. */
export const OVAL = { eyesX: 160, eyesY: 90, eyeGap: 54, eyesToMouth: 60 };

let detector = null;

export const canFindFaces = () => detector !== null;

export async function loadFaceFinder() {
  const { FaceDetector, FilesetResolver } = await import(`${LIBRARY}vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${LIBRARY}wasm`);
  const loaded = await FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${LIBRARY}blaze_face_short_range.tflite`, delegate: 'CPU' },
    runningMode: 'VIDEO',
  });
  // The first run is slow, so do it now on a blank picture instead of during a check.
  loaded.detectForVideo(document.createElement('canvas'), performance.now());
  detector = loaded;
}

/**
 * Returns the nearest face as { x, y, scale }, or null.
 * x and y are the point between the eyes, in video pixels.
 * scale is how many video pixels fit in one pixel of the 320x240 oval picture.
 */
export function findFace(video) {
  const { detections } = detector.detectForVideo(video, performance.now());
  const faces = detections.map(({ keypoints }) => {
    const [eye, otherEye, , mouth] = keypoints.map((point) => ({
      x: point.x * video.videoWidth,
      y: point.y * video.videoHeight,
    }));
    const x = (eye.x + otherEye.x) / 2;
    const y = (eye.y + otherEye.y) / 2;
    const eyeGap = Math.hypot(eye.x - otherEye.x, eye.y - otherEye.y);
    const eyesToMouth = Math.hypot(mouth.x - x, mouth.y - y);
    // Turning the head shrinks one distance, nodding shrinks the other. The larger is the true size.
    return { x, y, scale: Math.max(eyeGap / OVAL.eyeGap, eyesToMouth / OVAL.eyesToMouth) };
  });
  return faces.sort((a, b) => b.scale - a.scale)[0] ?? null;
}
