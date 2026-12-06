const $ = id => document.getElementById(id);
const view = $('view'), ctx = view.getContext('2d'), out = $('out'), status = $('status');
let photo = null, start = null, box = null, crop = null, job = 0, workerP = null;

const say = t => status.textContent = t;

function worker() {
  const base = new URL('vendor/', location.href).href;
  workerP ||= Tesseract.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base, langPath: base, workerBlobURL: false
  }).catch(e => { workerP = null; throw e; });
  return workerP;
}

async function load(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try { await img.decode(); } catch { return say("Couldn't open that picture."); }
  const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
  photo = document.createElement('canvas');
  photo.width = Math.round(img.naturalWidth * k);
  photo.height = Math.round(img.naturalHeight * k);
  photo.getContext('2d').drawImage(img, 0, 0, photo.width, photo.height);
  URL.revokeObjectURL(img.src);
  view.width = photo.width; view.height = photo.height;
  box = crop = null; job++;
  out.style.display = 'none';
  $('copyText').hidden = $('copyImg').hidden = true;
  draw();
  say('Drag a box around what you want.');
}
$('cam').onchange = $('lib').onchange = load;

function draw() {
  ctx.drawImage(photo, 0, 0);
  if (!box) return;
  const [x, y, w, h] = box;
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.rect(0, 0, view.width, view.height); ctx.rect(x, y, w, h); ctx.fill('evenodd');
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = Math.max(view.width, view.height) / 250;
  ctx.strokeRect(x, y, w, h);
}

function point(e) {
  const r = view.getBoundingClientRect();
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  return [clamp((e.clientX - r.left) * view.width / r.width, view.width),
          clamp((e.clientY - r.top) * view.height / r.height, view.height)];
}
function drag(e) {
  const [x, y] = point(e);
  box = [Math.min(x, start[0]), Math.min(y, start[1]), Math.abs(x - start[0]), Math.abs(y - start[1])];
  draw();
}
view.onpointerdown = e => { if (!photo) return; view.setPointerCapture(e.pointerId); start = point(e); box = null; draw(); };
view.onpointermove = e => { if (start) drag(e); };
view.onpointercancel = () => { start = null; };
view.onpointerup = e => {
  if (!start) return;
  drag(e); start = null;
  if (box[2] < 15 || box[3] < 15) { box = null; draw(); return; }
  read();
};

// Cut out the box, scaled up if small so the reader can see the letters.
function cut() {
  const [x, y, w, h] = box.map(Math.round);
  const k = Math.max(1, Math.min(4, 1200 / w));
  const c = document.createElement('canvas');
  c.width = w * k; c.height = h * k;
  c.getContext('2d').drawImage(photo, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}

// Must be called directly from the tap/lift: iPhone only allows clipboard
// writes then, so we hand it a promise that resolves once reading finishes.
function copy(type, blobP) {
  try { return navigator.clipboard.write([new ClipboardItem({ [type]: blobP })]); }
  catch (e) { return Promise.reject(e); }
}
const textBlob = t => new Blob([t], { type: 'text/plain' });

function read() {
  const id = ++job;
  crop = cut();
  out.style.display = 'none';
  $('copyText').hidden = true; $('copyImg').hidden = false;
  say('Reading…');

  const textP = worker().then(w => w.recognize(crop)).then(r => {
    const t = r.data.text.trim();
    if (!t || id !== job) throw new Error('no text');
    return t;
  });
  const copied = copy('text/plain', textP.then(textBlob)).then(() => true, () => false);

  textP.then(async t => {
    const ok = await copied;
    if (id !== job) return;
    out.value = t; out.style.display = 'block';
    $('copyText').hidden = false;
    say(ok ? '✅ Copied to clipboard' : 'Tap "Copy text"');
  }).catch(e => {
    if (id !== job) return;
    say(e.message === 'no text' ? 'No text found. Tap "Copy image" for the picture.' : "Text reader didn't load. Try again.");
  });
}

$('copyText').onclick = () => copy('text/plain', Promise.resolve(textBlob(out.value)))
  .then(() => say('✅ Copied to clipboard'), () => say('Press and hold the text to copy it.'));
$('copyImg').onclick = () => copy('image/png', new Promise(r => crop.toBlob(r, 'image/png')))
  .then(() => say('✅ Image copied'), () => say("This phone wouldn't copy the image."));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
worker().catch(() => {});
