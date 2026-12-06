// Saves the whole app on the phone so it works with no signal.
const CACHE = 'snapcopy-v1';
const FILES = ['./', 'index.html', 'app.js', 'manifest.json', 'icon-180.png', 'icon-512.png',
  'vendor/tesseract.min.js', 'vendor/worker.min.js', 'vendor/eng.traineddata.gz',
  'vendor/tesseract-core-lstm.wasm.js', 'vendor/tesseract-core-simd-lstm.wasm.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener('fetch', e => e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))));
