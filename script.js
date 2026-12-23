const $ = s => document.querySelector(s);
const load = src => { const i = new Image(); i.onload = redraw; i.src = src; return i; };

const frames = [
  ['white', '#f3f2ec', 3], ['blue', '#aaccee', 4], ['pink', '#ffd1dc', 4],
  ['black', '#000000', 4], ['orange', '#e5b073', 4], ['green', '#737d60', 4]
].map(([name, color, shots]) => ({ name, color, shots }));
frames.forEach(f => f.img = load(`images/frame-${f.name}.png`));

const filters = { none: 'none', bw: 'grayscale(1)', sepia: 'sepia(1)', bright: 'brightness(1.2)' };
let frame = frames[0], photos = [], filter = 'none', stream, busy = false;

// Missing images are hidden; button labels still work
document.querySelectorAll('img').forEach(i => i.onerror = () => i.hidden = true);

function drawStrip(canvas, f, shots = []) {
  canvas.width = 600;
  canvas.height = 180 + f.shots * 390;
  const c = canvas.getContext('2d');
  c.fillStyle = f.color;
  c.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < f.shots; i++) {
    const y = 40 + i * 390;
    c.fillStyle = '#cfe9ff';
    c.fillRect(40, y, 520, 370);
    if (shots[i]) c.drawImage(shots[i], 40, y);
  }
  // your PNG goes on top; its photo windows must be transparent
  if (f.img.complete && f.img.naturalWidth) c.drawImage(f.img, 0, 0, canvas.width, canvas.height);
}

function redraw() {
  if (!frame) return;
  document.querySelectorAll('#wheel canvas').forEach((c, i) => drawStrip(c, frames[i]));
}

function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  scrollTo(0, 0);
  if (id === 'picker') pick();
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));

// Frame wheel: whatever sits in the middle is selected
const wheel = $('#wheel');
frames.forEach(f => {
  const c = document.createElement('canvas');
  drawStrip(c, f);
  c.onclick = () => c.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  wheel.append(c);
});
function pick() {
  const mid = wheel.getBoundingClientRect().left + wheel.clientWidth / 2;
  const dist = el => { const r = el.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - mid); };
  const items = [...wheel.children];
  const best = items.reduce((a, b) => dist(b) < dist(a) ? b : a);
  items.forEach(el => el.classList.toggle('picked', el === best));
  frame = frames[items.indexOf(best)];
}
wheel.onscroll = pick;

$('#continue').onclick = async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
  } catch (e) {
    return alert('Camera unavailable. Allow camera access and use https or localhost.');
  }
  $('#video').srcObject = stream;
  photos = [];
  drawStrip($('#preview'), frame);
  show('shoot');
};

$('#filter').onclick = () => {
  const names = Object.keys(filters);
  filter = names[(names.indexOf(filter) + 1) % names.length];
  $('#video').style.filter = filters[filter];
  $('#filter span').textContent = 'filter: ' + filter;
};

// Edit pixels directly so filters also work in Safari
function applyFilter(c) {
  if (filter === 'none') return;
  const data = c.getImageData(0, 0, 520, 370), p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const [r, g, b] = [p[i], p[i + 1], p[i + 2]];
    let out;
    if (filter === 'bw') { const v = .2126 * r + .7152 * g + .0722 * b; out = [v, v, v]; }
    else if (filter === 'sepia') out = [.393*r + .769*g + .189*b, .349*r + .686*g + .168*b, .272*r + .534*g + .131*b];
    else out = [r * 1.2, g * 1.2, b * 1.2];
    p.set(out, i);
  }
  c.putImageData(data, 0, 0);
}

function capture() {
  const v = $('#video'), shot = document.createElement('canvas');
  shot.width = 520; shot.height = 370;
  const c = shot.getContext('2d');
  const scale = Math.max(520 / v.videoWidth, 370 / v.videoHeight);
  const w = v.videoWidth * scale, h = v.videoHeight * scale;
  c.translate(520, 0); c.scale(-1, 1); // mirror like the preview
  c.drawImage(v, (520 - w) / 2, (370 - h) / 2, w, h);
  applyFilter(c);
  return shot;
}

$('#snap').onclick = async () => {
  if (busy || !$('#video').videoWidth) return;
  busy = $('#snap').disabled = true;
  for (let n = 3; n > 0; n--) {
    $('#count').textContent = n;
    await new Promise(r => setTimeout(r, 1000));
  }
  $('#count').textContent = '';
  photos.push(capture());
  drawStrip($('#preview'), frame, photos);
  if (photos.length === frame.shots) {
    await new Promise(r => setTimeout(r, 1200));
    stream.getTracks().forEach(t => t.stop());
    drawStrip($('#result'), frame, photos);
    show('done');
  }
  busy = $('#snap').disabled = false;
};

$('#save').onclick = () => $('#result').toBlob(blob => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'photobooth.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#again').onclick = () => show('picker');
