const $ = s => document.querySelector(s);
// wheel order: black starts in the selected spot, like the mockup
const frames = [['black','#2d2d2d'],['yellow','#fdd7a8'],['green','#a4ae6f'],['white','#f0f3f9'],['blue','#aaccee'],['red','#b42337']].map(([name,color]) => {
  const f = { name, color, shots: 4, h: 1775, x: 35, w: 534, ph: 345, gap: 30 };
  f.img = new Image(); f.img.onload = () => redraw(); f.img.src = `images/frame-${name}.png`;
  return f;
});
const whiteFrame = frames[3];
// title screen strips stay plain, without the frame design
const titleFrame = { ...whiteFrame, color: '#f3f2ec', img: new Image() };
let frame = frames[0], photos = [], stream, busy = false, filter = 'none';
const filters = { none: 'none', bw: 'grayscale(1)', sepia: 'sepia(1)', bright: 'brightness(1.2)' };

function scenery(c, x, y, w, h) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#c4e8ff'); g.addColorStop(1, '#f4fcff');
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const hill = (color, a, b, d) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(x, y + h * a);
    c.bezierCurveTo(x + w * .35, y + h * (a - .1), x + w * .6, y + h * b, x + w, y + h * d);
    c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.fill();
  };
  hill('#c5de83', .76, .86, .84); hill('#88a203', .9, .78, .89);
  c.fillStyle = '#fff';
  [[.42,.24,.08],[.52,.21,.11],[.62,.25,.07]].forEach(([px,py,r]) => { c.beginPath(); c.arc(x + w*px, y + h*py, w*r, 0, 7); c.fill(); });
  c.fillRect(x + w*.4, y + h*.24, w*.24, w*.075);
  c.restore();
}

// fill a window without stretching the picture
function cover(c, img, x, y, w, h) {
  const iw = img.naturalWidth ?? img.width, ih = img.naturalHeight ?? img.height;
  const s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
  c.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

function draw(canvas, f, shots = [], empty = 'scene') {
  canvas.width = 600; canvas.height = f.h;
  const c = canvas.getContext('2d');
  c.fillStyle = f.color; c.fillRect(0, 0, 600, f.h);
  for (let i = 0; i < f.shots; i++) {
    const y = f.x + i * (f.ph + f.gap);
    const s = shots[i];
    if (s && (s.naturalWidth ?? s.width)) cover(c, s, f.x, y, f.w, f.ph);
    else if (empty === 'scene') scenery(c, f.x, y, f.w, f.ph);
    else { c.fillStyle = '#fff'; c.fillRect(f.x, y, f.w, f.ph); }
  }
  if (f.img.complete && f.img.naturalWidth) c.drawImage(f.img, 0, 0, 600, f.h);
}

// ---- your photos on the title screen ----
// order matches the canvases in index.html
const titlePhotos = ['left-back', 'left-front', 'right-back', 'right-front'].map(strip =>
  [1, 2, 3, 4].map(n => {
    const img = new Image();
    img.onload = () => redraw();
    img.onerror = () => { img.onerror = null; img.src = `images/${strip}-${n}.png`; };
    img.src = `images/${strip}-${n}.jpg`;
    return img;
  }));

// ---- circular wheel ----
const wheel = $('#wheel'), STEP = 48, N = frames.length;
let pos = 0, drag = null, moved = false, timer;
const mod = n => ((n % N) + N) % N;
frames.forEach((f, i) => { const c = document.createElement('canvas'); c.dataset.i = i; wheel.append(c); });
function redraw() {
  if (!wheel.children.length) return;
  [...wheel.children].forEach((c, i) => draw(c, frames[i], [], 'blank'));
  document.querySelectorAll('#title .deco').forEach((c, i) => draw(c, titleFrame, titlePhotos[i]));
  if (!photos.length) draw($('#behind'), whiteFrame);
}
function place() {
  [...wheel.children].forEach((el, i) => {
    const off = mod(i - pos + N / 2) - N / 2, t = off * STEP * Math.PI / 180;
    const m = isPhone(); // phones: the wheel arcs left to right
    el.style.left = (m ? 195 + 200 * Math.sin(t) : 64 + 300 * Math.cos(t)) + 'px';
    el.style.top = (m ? 350 + 200 * (1 - Math.cos(t)) : 345 + 300 * Math.sin(t)) + 'px';
    el.classList.toggle('picked', i === mod(Math.round(pos)));
  });
  frame = frames[mod(Math.round(pos))];
}
// glide to a frame instead of jumping
let anim, target = 0;
function glide(to) {
  cancelAnimationFrame(anim);
  target = to;
  const from = pos, start = performance.now(), ms = Math.min(900, 300 + Math.abs(to - from) * 150);
  const tick = now => {
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    pos = from + (to - from) * (1 - Math.pow(1 - t, 3));
    place();
    anim = t < 1 ? requestAnimationFrame(tick) : null;
  };
  anim = requestAnimationFrame(tick);
}
const stop = () => { cancelAnimationFrame(anim); anim = null; };
const settle = () => glide(Math.round(pos));
const step = d => glide((anim ? target : Math.round(pos)) + d);

// mouse wheel: one notch = one frame. Trackpad: follows your fingers
let last = 0, mouse = false, from = 0;
$('#picker').addEventListener('wheel', e => {
  e.preventDefault();
  if (!e.deltaY) return;
  const fresh = e.timeStamp - last > 250;
  if (fresh) mouse = e.deltaMode !== 0 || Math.abs(e.deltaY) >= 40;
  else if (mouse && e.timeStamp - last < 40) return;
  last = e.timeStamp;
  if (mouse) return step(Math.sign(e.deltaY));
  if (fresh) from = Math.round(pos);
  stop();
  pos += Math.max(-60, Math.min(60, e.deltaY)) / 120;
  place();
  clearTimeout(timer);
  // a tiny scroll still moves one frame instead of bouncing back
  timer = setTimeout(() => glide(Math.round(pos) === from && Math.abs(pos - from) > .02 ? from + Math.sign(pos - from) : Math.round(pos)), 150);
}, { passive: false });
wheel.onpointerdown = e => { stop(); clearTimeout(timer); drag = { y: isPhone() ? e.clientX : e.clientY, pos }; moved = false; };
addEventListener('pointermove', e => {
  if (!drag) return;
  const at = isPhone() ? e.clientX : e.clientY;
  if (Math.abs(at - drag.y) > 5) moved = true;
  if (moved) { pos = drag.pos - (at - drag.y) / 150; place(); }
});
const release = () => { if (drag) { drag = null; settle(); } };
addEventListener('pointerup', release); addEventListener('pointercancel', release);
wheel.onclick = e => { if (!moved && e.target.dataset.i) { glide(pos + mod(e.target.dataset.i - pos + N / 2) - N / 2); } };
wheel.onkeydown = e => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); step(d); } };

// ---- screens ----
function isPhone() { return innerWidth < 800 && innerHeight > innerWidth; }
function fit() {
  const m = isPhone();
  document.body.classList.toggle('phone', m);
  const s = $('.screen.active .stage'), h = m ? 750 : +s.dataset.h, w = m ? 390 : 1086;
  place();
  s.style.width = w + 'px';
  s.style.height = h + 'px';
  s.style.transform = `translate(-50%,-50%) scale(${Math.min(innerWidth / w, innerHeight / h)})`;
}
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  fit();
}
addEventListener('resize', fit);
$('#start').onclick = () => show('picker');
$('#hi').onclick = e => e.target.textContent = e.target.textContent === 'Hi!' ? 'Hello!' : 'Hi!';
$('#back').onclick = () => show('title');
$('#again').onclick = () => show('picker');

$('#continue').onclick = async () => {
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }); }
  catch (e) { return alert('Camera unavailable. Allow camera access, and use https or localhost.'); }
  $('#video').srcObject = stream;
  $('.frameBox').style.aspectRatio = `${frame.w}/${frame.ph}`;
  photos = [];
  draw($('#preview'), frame);
  show('shoot');
};
$('#filter').onclick = () => {
  const names = Object.keys(filters);
  filter = names[(names.indexOf(filter) + 1) % names.length];
  $('#video').style.filter = filters[filter];
  $('#filter span').textContent = filter === 'none' ? 'Filters' : filter;
};
function applyFilter(c, w, h) {
  if (filter === 'none') return;
  const data = c.getImageData(0, 0, w, h), p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i+1], b = p[i+2], v = .2126*r + .7152*g + .0722*b;
    p.set(filter === 'bw' ? [v,v,v] : filter === 'sepia' ? [.393*r+.769*g+.189*b, .349*r+.686*g+.168*b, .272*r+.534*g+.131*b] : [r*1.2, g*1.2, b*1.2], i);
  }
  c.putImageData(data, 0, 0);
}
function capture() {
  const v = $('#video'), shot = document.createElement('canvas'), { w, ph } = frame;
  shot.width = w; shot.height = ph;
  const c = shot.getContext('2d'), s = Math.max(w / v.videoWidth, ph / v.videoHeight);
  const vw = v.videoWidth * s, vh = v.videoHeight * s;
  c.translate(w, 0); c.scale(-1, 1);
  c.drawImage(v, (w - vw) / 2, (ph - vh) / 2, vw, vh);
  applyFilter(c, w, ph);
  return shot;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
$('#snap').onclick = async () => {
  if (busy || !$('#video').videoWidth) return;
  busy = $('#snap').disabled = true;
  for (let n = 3; n; n--) { $('#count').textContent = n; await wait(1000); }
  $('#count').textContent = '';
  photos.push(capture());
  draw($('#preview'), frame, photos);
  if (photos.length === frame.shots) {
    await wait(1200);
    stream.getTracks().forEach(t => t.stop());
    draw($('#result'), frame, photos);
    draw($('#behind'), frame, photos);
    show('done');
  }
  busy = $('#snap').disabled = false;
};
// phones: share sheet (has "Save Image"). Computers: normal download
$('#save').onclick = async () => {
  const url = $('#result').toDataURL('image/png');
  if (!matchMedia('(pointer: coarse)').matches) {
    const a = document.createElement('a');
    a.href = url; a.download = 'photobooth.png';
    document.body.append(a); a.click(); a.remove();
    return;
  }
  const bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
  const file = new File([bytes], 'photobooth.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); }
    catch (e) { if (e.name === 'AbortError') return; } // person closed the sheet
  }
  showSaveImage(url);
};
// fallback: a real image they can press and hold
function showSaveImage(url) {
  const box = document.createElement('div');
  box.className = 'saveBox';
  box.innerHTML = '<p>press and hold the photo to save it</p><img alt="your photo strip"><button>close</button>';
  box.querySelector('img').src = url;
  box.querySelector('button').onclick = () => box.remove();
  document.body.append(box);
}
redraw(); place(); fit();
