/** Keeps a copy of the app on the device, so it opens and works with no internet. */

const CACHE = 'dhadkan-v2';
const NETWORK_WAIT = 3000; // ms before using the saved copy on a bad connection
const FILES = [
  './',
  'css/style.css',
  'js/app.js',
  'js/camera.js',
  'js/check.js',
  'js/coach.js',
  'js/face-finder.js',
  'js/maps.js',
  'js/result.js',
  'js/signal.js',
  'js/text.js',
  'js/voice.js',
  'vendor/fonts/google-sans-devanagari.woff2',
  'vendor/fonts/google-sans-latin.woff2',
  'vendor/mediapipe/blaze_face_short_range.tflite',
  'vendor/mediapipe/vision_bundle.mjs',
  'vendor/mediapipe/wasm/vision_wasm_internal.js',
  'vendor/mediapipe/wasm/vision_wasm_internal.wasm',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => event.waitUntil(removeOldCopies().then(() => self.clients.claim())));

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  if (method !== 'GET' || !url.startsWith(self.registration.scope)) return;
  if (url.startsWith(`${self.registration.scope}api/`)) return; // answers are never saved
  const neverChanges = url.includes('/vendor/');
  event.respondWith(neverChanges ? savedFirst(event.request) : freshFirst(event.request));
});

async function removeOldCopies() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
}

async function savedFirst(request) {
  return (await caches.match(request)) ?? fetch(request);
}

async function freshFirst(request) {
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(NETWORK_WAIT) });
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return (await caches.match(request, { ignoreSearch: true })) ?? Response.error();
  }
}
