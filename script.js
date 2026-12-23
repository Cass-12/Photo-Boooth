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
  if (id === 'picker') place();
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));

// Half-circle wheel: the frame furthest right is selected
const wheel = $('#wheel');
const step = 360 / frames.length;
let angle = 0, startY = null, startAngle = 0, moved = false, timer;
frames.forEach((f, i) => {
  const c = document.createElement('canvas');
  drawStrip(c, f);
  c.dataset.i = i;
  wheel.append(c);
});
function place() {
  const items = [...wheel.children];
  const selected = ((Math.round(-angle / step) % frames.length) + frames.length) % frames.length;
  items.forEach((el, i) => {
    const t = (i * step + angle) * Math.PI / 180;
    el.style.left = 12 + 55 * Math.cos(t) + '%';
    el.style.top = 50 + 40 * Math.sin(t) + '%';
    el.style.zIndex = Math.round(10 + 5 * Math.cos(t));
    el.classList.toggle('picked', i === selected);
  });
  frame = frames[selected];
}
const snapWheel = () => { angle = Math.round(angle / step) * step; place(); };
const roll = dir => { angle = (Math.round(angle / step) + dir) * step; place(); };

wheel.addEventListener('wheel', e => {
  e.preventDefault();
  angle -= e.deltaY * .2;
  place();
  clearTimeout(timer);
  timer = setTimeout(snapWheel, 150);
}, { passive: false });
wheel.onpointerdown = e => { startY = e.clientY; startAngle = angle; moved = false; };
addEventListener('pointermove', e => {
  if (startY === null) return;
  const dy = e.clientY - startY;
  if (Math.abs(dy) > 5) moved = true;
  if (moved) { angle = startAngle + dy * .35; place(); }
});
const release = () => { if (startY !== null) { startY = null; snapWheel(); } };
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
wheel.onclick = e => {
  if (moved || !e.target.dataset.i) return;
  const target = -e.target.dataset.i * step;
  angle = target + Math.round((angle - target) / 360) * 360; // shortest way round
  place();
};
wheel.onkeydown = e => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); roll(e.key === 'ArrowUp' ? -1 : 1); }
};
place();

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
  $('#filter span').textContent = filter === 'none' ? 'Filters' : 'Filters: ' + filter;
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
