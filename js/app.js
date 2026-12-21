import { FILMS, FilmRenderer, buildLook } from './film.js';
import { CAMERAS, LENSES, BASE_FOCAL, cameraIcon, lensIcon, filmIcon, phoneIcon } from './gear.js';
import { Motion, Analyzer } from './assist.js';
import * as store from './store.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ROLL_SIZE = 36;

// ---------- estado ----------
const S = Object.assign({ camera: 'slr', lens: 'z3570', film: 'ouro', focal: 50, comp: 0, grid: true, assist: true },
  JSON.parse(localStorage.getItem('grao.settings') || '{}'));
const roll = Object.assign({ n: 1, frame: 0 }, JSON.parse(localStorage.getItem('grao.roll') || '{}'));
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => localStorage.setItem('grao.settings', JSON.stringify(S)), 250); };
const saveRoll = () => localStorage.setItem('grao.roll', JSON.stringify(roll));

const cam = () => CAMERAS.find(c => c.id === S.camera) || CAMERAS[0];
const lens = () => LENSES.find(l => l.id === S.lens) || LENSES[3];
const film = () => FILMS.find(f => f.id === S.film) || FILMS[0];
const byId = (list, id) => list.find(x => x.id === id) || list[0];

let renderer = null, capRenderer = null;
const motion = new Motion();
const analyzer = new Analyzer();
let source = null, track = null, caps = {}, hwZoom = 1, digital = S.focal / BASE_FOCAL;
let running = false, lastAnalysis = 0;

// ---------- fonte de imagem ----------
async function startCamera() {
  const forceDemo = new URLSearchParams(location.search).has('demo');
  try {
    if (forceDemo || !navigator.mediaDevices?.getUserMedia) throw new Error('sem câmera');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } },
    });
    const v = $('#video');
    v.srcObject = stream;
    await v.play().catch(() => {});
    track = stream.getVideoTracks()[0];
    caps = track.getCapabilities ? track.getCapabilities() : {};
    hwZoom = 1;
    source = { el: v, w: () => v.videoWidth, h: () => v.videoHeight, ready: () => v.readyState >= 2 && v.videoWidth > 0, kind: 'camera' };
    $('#demoBadge').hidden = true;
    applyFocal();
  } catch (e) {
    console.warn('Câmera indisponível, usando demonstração:', e);
    const c = makeDemoScene();
    source = { el: c, w: () => c.width, h: () => c.height, ready: () => true, kind: 'demo' };
    $('#demoBadge').hidden = false;
    applyFocal();
  }
}

function makeDemoScene() {
  const c = document.createElement('canvas');
  c.width = 1512; c.height = 2016;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0, 0, 0, 1400);
  sky.addColorStop(0, '#4f86cf'); sky.addColorStop(1, '#d6e4ee');
  g.fillStyle = sky; g.fillRect(0, 0, 1512, 2016);
  g.fillStyle = '#a24c34'; g.fillRect(640, 560, 872, 1120);
  for (let y = 640; y < 1600; y += 150) for (let x = 700; x < 1480; x += 170) { g.fillStyle = '#2b3138'; g.fillRect(x, y, 110, 90); g.fillStyle = '#9fb3c4'; g.fillRect(x + 6, y + 6, 46, 78); }
  g.fillStyle = '#bdb7ac'; g.fillRect(0, 300, 430, 1380);
  for (let y = 360; y < 1600; y += 120) { g.fillStyle = '#6d7680'; g.fillRect(40, y, 340, 60); }
  g.fillStyle = '#58585a'; g.fillRect(0, 1680, 1512, 336);
  g.fillStyle = '#d8d4c8'; for (let x = 0; x < 1512; x += 160) g.fillRect(x, 1880, 90, 120);
  g.fillStyle = '#c9a63a'; g.fillRect(0, 1660, 1512, 30);
  g.fillStyle = '#3b2a1e'; g.fillRect(735, 1000, 56, 690);
  for (let i = 0; i < 900; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 430;
    const x = 763 + Math.cos(a) * r * 1.05, y = 760 + Math.sin(a) * r * 0.85;
    g.fillStyle = `hsl(${40 + rnd() * 14}, ${80 + rnd() * 15}%, ${38 + rnd() * 24}%)`;
    g.beginPath(); g.arc(x, y, 18 + rnd() * 30, 0, 7); g.fill();
  }
  g.fillStyle = '#c62828'; g.fillRect(1010, 1540, 46, 110); g.fillStyle = '#e8c4a8'; g.beginPath(); g.arc(1033, 1522, 20, 0, 7); g.fill();
  g.fillStyle = '#3b5bb5'; g.fillRect(1012, 1650, 40, 50);
  return c;
}

function computeCrop(srcW, srcH, aspect, dig) {
  let cw = srcW, ch = srcW / aspect;
  if (ch > srcH) { ch = srcH; cw = srcH * aspect; }
  cw /= dig; ch /= dig;
  const x = (srcW - cw) / 2, y = (srcH - ch) / 2;
  return { x, y, w: cw, h: ch, uv: [x / srcW, y / srcH, cw / srcW, ch / srcH] };
}

// zoom: usa o zoom do aparelho quando existe, o resto é recorte digital
let zoomBusy = false;
function applyFocal() {
  const want = S.focal / BASE_FOCAL;
  if (caps && caps.zoom && track) {
    const z = clamp(want, caps.zoom.min || 1, caps.zoom.max || 1);
    if (Math.abs(z - hwZoom) > 0.02 && !zoomBusy) {
      zoomBusy = true;
      track.applyConstraints({ advanced: [{ zoom: z }] })
        .then(() => { hwZoom = z; })
        .catch(() => { caps.zoom = null; hwZoom = 1; })
        .finally(() => { zoomBusy = false; digital = (S.focal / BASE_FOCAL) / hwZoom; applyFocal(); });
    }
  }
  digital = Math.max(1, want / hwZoom);
}

// ---------- visor ----------
function fitVF() {
  const wrap = $('#vfWrap').getBoundingClientRect();
  const a = cam().aspect;
  let w = wrap.width - 16, h = w / a;
  if (h > wrap.height - 16) { h = wrap.height - 16; w = h * a; }
  const vf = $('#vf');
  vf.style.width = Math.floor(w) + 'px';
  vf.style.height = Math.floor(h) + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  vf.dataset.pw = Math.round(w * dpr);
  vf.dataset.ph = Math.round(h * dpr);
  buildRuler();
}

function loop(t) {
  requestAnimationFrame(loop);
  if (!running || !source || !source.ready()) return;
  const vf = $('#vf');
  const pw = +vf.dataset.pw, ph = +vf.dataset.ph;
  if (!pw || !ph) return;
  const C = cam();
  const crop = computeCrop(source.w(), source.h(), C.aspect, digital);
  renderer.render(source.el, crop.uv, buildLook(film(), lens(), C, S.comp), pw, ph, Math.floor(t / 70) % 97);
  if (t - lastAnalysis > 150) {
    lastAnalysis = t;
    const a = analyzer.analyze(source.el, crop, C.aspect === 1);
    if (a) updateAssist(a);
  }
}

// ---------- fotômetro ----------
const meterX = v => 10 + (clamp(v, -2.5, 2.5) + 2) / 4 * 80;
function buildMeter() {
  let h = '';
  for (let i = -6; i <= 6; i++) {
    const v = i / 3, x = meterX(v), big = i % 3 === 0;
    h += `<i class="${big ? 'big' : ''}" style="left:${x}%"></i>`;
    if (big) h += `<b style="left:${x}%">${v > 0 ? '+' : ''}${v}</b>`;
  }
  $('#meterScale').innerHTML = h;
}
function updateComp() {
  $('#meterComp').style.left = meterX(S.comp) + '%';
  const c = S.comp;
  $('#evReadout').textContent = Math.abs(c) < 0.05 ? '±0.0' : (c > 0 ? '+' : '−') + Math.abs(c).toFixed(1);
}
function meterFromX(clientX) {
  const r = $('#meter').getBoundingClientRect();
  const p = (clientX - r.left) / r.width * 100;
  const v = (p - 10) / 80 * 4 - 2;
  S.comp = clamp(Math.round(v * 3) / 3, -2, 2);
  updateComp(); save();
}
let lastMeterTap = 0;
$('#meter').addEventListener('pointerdown', e => {
  e.stopPropagation();
  const now = Date.now();
  if (now - lastMeterTap < 320) { S.comp = 0; updateComp(); save(); lastMeterTap = 0; return; }
  lastMeterTap = now;
  $('#meter').setPointerCapture(e.pointerId);
  meterFromX(e.clientX);
});
$('#meter').addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') if ($('#meter').hasPointerCapture(e.pointerId)) meterFromX(e.clientX); });

// ---------- régua de zoom ----------
function rulerX(f) {
  const L = lens();
  if (L.max === L.min) return 50;
  return 8 + Math.log(f / L.min) / Math.log(L.max / L.min) * 84;
}
function buildRuler() {
  const L = lens(), tr = $('#rulerTrack'), mark = $('.ruler-mark');
  if (L.min === L.max) {
    tr.innerHTML = `<span class="fixed">LENTE FIXA · ${L.min}mm</span>`;
    mark.hidden = true;
    return;
  }
  mark.hidden = false;
  let h = '<span class="end" style="left:6px">W</span><span class="end" style="right:6px">T</span>';
  for (let i = 0; i <= 28; i++) {
    const f = L.min * Math.pow(L.max / L.min, i / 28);
    h += `<i style="left:${rulerX(f)}%"></i>`;
  }
  const marks = [28, 35, 50, 70, 85, 100, 135, 210].filter(f => f >= L.min && f <= L.max);
  for (const f of marks) h += `<i class="big" style="left:${rulerX(f)}%"></i><b style="left:${rulerX(f)}%">${f}</b>`;
  tr.innerHTML = h;
  mark.style.left = rulerX(S.focal) + '%';
}
let popT = 0;
function setFocal(f) {
  const L = lens();
  S.focal = clamp(Math.round(f), L.min, L.max);
  $('.ruler-mark').style.left = rulerX(S.focal) + '%';
  $('#selLens').textContent = S.focal + 'mm';
  const pop = $('#focalPop');
  pop.textContent = S.focal + 'mm';
  pop.classList.add('on');
  clearTimeout(popT);
  popT = setTimeout(() => pop.classList.remove('on'), 700);
  applyFocal(); save();
}
function rulerFromX(clientX) {
  const L = lens();
  if (L.min === L.max) return;
  const r = $('#ruler').getBoundingClientRect();
  const p = clamp(((clientX - r.left) / r.width * 100 - 8) / 84, 0, 1);
  setFocal(L.min * Math.pow(L.max / L.min, p));
}
$('#ruler').addEventListener('pointerdown', e => { e.stopPropagation(); $('#ruler').setPointerCapture(e.pointerId); rulerFromX(e.clientX); });
$('#ruler').addEventListener('pointermove', e => { if ($('#ruler').hasPointerCapture(e.pointerId)) rulerFromX(e.clientX); });

// pinça no visor
let pinch = null;
const tdist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
$('#vf').addEventListener('touchstart', e => {
  if (e.touches.length === 2) pinch = { d: tdist(e.touches), f: S.focal };
}, { passive: true });
$('#vf').addEventListener('touchmove', e => {
  if (pinch && e.touches.length === 2) { e.preventDefault(); setFocal(pinch.f * tdist(e.touches) / pinch.d); }
}, { passive: false });
$('#vf').addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });

// ---------- assistente ----------
let hintCur = '', hintNext = '', hintCount = 0;
function setHint(text, cls) {
  const key = text + '|' + cls;
  if (key === hintCur) { hintCount = 0; return; }
  if (key !== hintNext) { hintNext = key; hintCount = 0; }
  if (++hintCount < 2 && hintCur !== '') return;
  hintCur = key;
  const el = $('#hint');
  el.textContent = text;
  el.className = 'hint' + (cls ? ' ' + cls : '');
}

function updateAssist(a) {
  $('#meterNeedle').style.left = meterX(a.ev + S.comp) + '%';
  const on = S.assist;
  const lv = $('#level');

  let levelOk = true, levelNear = true;
  const hasLevel = motion.available && !motion.flat;
  if (hasLevel) {
    const e = motion.rollErr, near = motion.roll - e;
    levelOk = Math.abs(e) < 1.5;
    levelNear = Math.abs(e) < 4;
    lv.style.transform = `translate(-50%,-50%) rotate(${-near}deg)`;
    $('#levelLine').style.transform = `rotate(${-e}deg)`;
    lv.className = 'level' + (levelOk ? ' ok' : levelNear ? ' near' : '') + (on ? '' : ' hide');
  } else lv.className = 'level hide';

  const ev = a.ev + S.comp;
  const over = ev > 0.8 || a.clip > 0.07;
  const moody = film().look.exposure < -0.3; // filme escuro de propósito: não pedir mais luz
  const under = !moody && (ev < -1.0 || a.dark);
  const expOk = !over && !under;
  const steady = a.steady;

  const subj = $('#subject'), tgt = $('#target');
  if (on && a.subject && a.target) {
    subj.style.left = a.subject.x * 100 + '%'; subj.style.top = a.subject.y * 100 + '%';
    tgt.style.left = a.target.x * 100 + '%'; tgt.style.top = a.target.y * 100 + '%';
    subj.className = 'subject on' + (a.aligned ? ' ok' : '');
    tgt.className = 'target on' + (a.aligned ? ' ok' : '');
  } else { subj.className = 'subject'; tgt.className = 'target'; }

  const score = (steady ? 1 : 0) + (levelOk ? 1 : 0) + (expOk ? 1 : 0);
  const led = $('#led');
  led.className = on ? (score === 3 ? 'green' : score === 2 ? 'amber' : 'red') : '';
  $('#shutter').classList.toggle('ready', on && score === 3);

  if (!on) { setHint('', ''); return; }
  const e = motion.rollErr;
  if (!steady) setHint('Segure firme…', '');
  else if (hasLevel && !levelOk) setHint(`Gire ${Math.max(1, Math.round(Math.abs(e)))}° para a ${e > 0 ? 'esquerda' : 'direita'}`, '');
  else if (over) setHint(a.clip > 0.07 ? 'Luz estourando — arraste o fotômetro para −' : 'Muito claro — arraste o fotômetro para −', '');
  else if (under) setHint(a.backlit ? 'Contraluz — arraste o fotômetro para +' : 'Pouca luz — arraste o fotômetro para +', '');
  else if (a.subject && a.target && !a.aligned) setHint('Leve o assunto até o círculo laranja', '');
  else if (a.golden) setHint('✦ Luz dourada — ótimo momento', 'gold');
  else setHint(a.subject ? 'Enquadramento certo. Dispare!' : 'Pronto. Dispare!', 'ready');
}

// ---------- seletores ----------
function updateSelectors() {
  $('#selCamera').textContent = cam().name;
  $('#icoCamera').innerHTML = cameraIcon(cam());
  $('#selLens').textContent = S.focal + 'mm';
  $('#icoLens').innerHTML = lensIcon(lens());
  $('#selFilm').textContent = film().name;
  $('#icoFilm').innerHTML = filmIcon(film());
  $('#filmBadge').textContent = '★ ' + film().name.toUpperCase();
}

const KINDS = {
  camera: { label: 'CÂMERA', list: CAMERAS, icon: cameraIcon, cur: () => S.camera },
  lens: { label: 'LENTE', list: LENSES, icon: lensIcon, cur: () => S.lens },
  film: { label: 'FILME', list: FILMS, icon: filmIcon, cur: () => S.film },
};
let sheet = null;
function openSheet(kind) {
  const K = KINDS[kind];
  sheet = { kind, idx: Math.max(0, K.list.findIndex(x => x.id === K.cur())) };
  renderSheet();
  $('#sheet').hidden = false;
}
function renderSheet() {
  const K = KINDS[sheet.kind], it = K.list[sheet.idx];
  $('#sheetKind').textContent = K.label;
  $('#sheetCount').textContent = `${sheet.idx + 1}/${K.list.length}`;
  $('#sheetIcon').innerHTML = K.icon(it);
  $('#sheetName').textContent = it.name;
  $('#sheetDesc').textContent = it.desc;
  $('#sheetStrip').innerHTML = K.list.map((x, i) => `<button data-i="${i}" class="${i === sheet.idx ? 'on' : ''}">${K.icon(x)}</button>`).join('');
  let foot = '';
  if (sheet.kind === 'camera' && source) foot = source.kind === 'demo' ? 'Modo demonstração (sem câmera)' : `Sensor em uso: ${source.w()}×${source.h()}`;
  if (sheet.kind === 'lens' && source && source.kind === 'camera') foot = caps && caps.zoom ? `Zoom do aparelho: até ${Math.round(caps.zoom.max)}×` : 'Zoom por recorte digital';
  $('#sheetFoot').textContent = foot;
  selectItem(sheet.kind, it);
}
function selectItem(kind, it) {
  if (kind === 'camera' && S.camera !== it.id) { S.camera = it.id; fitVF(); }
  if (kind === 'lens' && S.lens !== it.id) {
    S.lens = it.id;
    if (S.focal < it.min || S.focal > it.max) S.focal = it.def;
    buildRuler(); applyFocal();
  }
  if (kind === 'film') S.film = it.id;
  updateSelectors(); save();
}
const stepSheet = d => { const n = KINDS[sheet.kind].list.length; sheet.idx = (sheet.idx + d + n) % n; renderSheet(); };
$('#sheetPrev').onclick = () => stepSheet(-1);
$('#sheetNext').onclick = () => stepSheet(1);
$('#sheetUse').onclick = $('#sheetClose').onclick = () => { $('#sheet').hidden = true; };
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') $('#sheet').hidden = true; });
$('#sheetStrip').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sheet.idx = +b.dataset.i; renderSheet(); } });
let sx0 = null;
$('.sheet-card').addEventListener('touchstart', e => { sx0 = e.touches[0].clientX; }, { passive: true });
$('.sheet-card').addEventListener('touchend', e => {
  if (sx0 == null) return;
  const dx = e.changedTouches[0].clientX - sx0; sx0 = null;
  if (Math.abs(dx) > 50 && !e.target.closest('.sheet-strip')) stepSheet(dx < 0 ? 1 : -1);
});
document.querySelectorAll('.sel').forEach(b => b.addEventListener('click', () => openSheet(b.dataset.kind)));

// ---------- botões ----------
function applyToggles() {
  $('#grid').classList.toggle('off', !S.grid);
  $('#gridBtn').classList.toggle('off', !S.grid);
  $('#assistBtn').classList.toggle('on', S.assist);
  if (!S.assist) { $('#led').className = ''; setHint('', ''); $('#shutter').classList.remove('ready'); }
}
$('#gridBtn').onclick = () => { S.grid = !S.grid; applyToggles(); save(); };
$('#assistBtn').onclick = () => { S.assist = !S.assist; applyToggles(); save(); toast(S.assist ? 'Guia ligado' : 'Guia desligado'); };

function updateCounter(anim) {
  const el = $('#counter');
  el.textContent = String(roll.frame).padStart(2, '0');
  if (anim) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
}

let toastT = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800);
}

// ---------- disparo ----------
let ac = null;
function shutterSound() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime;
    const click = (at, freq, gain, dur) => {
      const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = ac.createBufferSource(); src.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
      const g = ac.createGain(); g.gain.value = gain;
      src.connect(f); f.connect(g); g.connect(ac.destination); src.start(at);
    };
    click(t, 2800, 0.9, 0.05);
    click(t + 0.075, 1600, 0.7, 0.07);
  } catch { /* sem som */ }
}

const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('toBlob')), type, q));

function compose(src, C, rot, date) {
  const sw = src.width, sh = src.height;
  const iw = rot ? sh : sw, ih = rot ? sw : sh;
  const short = Math.min(iw, ih), b = C.border;
  const side = Math.round(b.side * short), top = Math.round(b.top * short), bottom = Math.round(b.bottom * short);
  const W = iw + side * 2, H = ih + top + bottom;
  const k = Math.min(1, Math.sqrt(16000000 / (W * H)));
  const c = document.createElement('canvas');
  c.width = Math.round(W * k); c.height = Math.round(H * k);
  const g = c.getContext('2d');
  g.scale(k, k);
  g.fillStyle = b.color; g.fillRect(0, 0, W, H);
  g.save();
  g.translate(side + iw / 2, top + ih / 2);
  g.rotate(rot * Math.PI / 180);
  g.drawImage(src, -sw / 2, -sh / 2, sw, sh);
  g.restore();
  if (C.date) {
    const p = n => String(n).padStart(2, '0');
    const txt = `'${String(date.getFullYear()).slice(2)}  ${p(date.getMonth() + 1)}  ${p(date.getDate())}`;
    const fs = Math.round(short * 0.042);
    g.font = `bold ${fs}px "Courier New", Courier, monospace`;
    g.textAlign = 'right';
    g.shadowColor = 'rgba(255,110,20,.9)'; g.shadowBlur = fs * 0.45;
    g.fillStyle = 'rgba(255,155,70,.93)';
    g.fillText(txt, side + iw - fs * 1.2, top + ih - fs);
    g.shadowBlur = 0;
  }
  return c;
}

async function makeThumb(c, max) {
  const k = max / Math.max(c.width, c.height);
  const t = document.createElement('canvas');
  t.width = Math.round(c.width * k); t.height = Math.round(c.height * k);
  t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  const b = await toBlob(t, 'image/jpeg', 0.8);
  t.width = t.height = 0;
  return b;
}

let busy = false;
async function shoot() {
  if (busy || !source || !source.ready()) return;
  busy = true;
  shutterSound();
  const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  try {
    const C = cam(), Lz = lens(), F = film();
    const crop = computeCrop(source.w(), source.h(), C.aspect, digital);
    const up = Math.max(1, 2400 / Math.max(crop.w, crop.h));
    let ow = crop.w * up, oh = crop.h * up;
    const k = Math.min(1, 4032 / Math.max(ow, oh));
    ow = Math.round(ow * k); oh = Math.round(oh * k);
    if (!capRenderer) capRenderer = new FilmRenderer(document.createElement('canvas'));
    capRenderer.render(source.el, crop.uv, buildLook(F, Lz, C, S.comp), ow, oh, Math.random() * 50);
    const rot = motion.available ? motion.orientation : 0;
    const out = compose(capRenderer.canvas, C, rot, new Date());
    capRenderer.canvas.width = 1; capRenderer.canvas.height = 1;
    const blob = await toBlob(out, 'image/jpeg', 0.92);
    const thumb = await makeThumb(out, 420);
    const w = out.width, h = out.height;
    out.width = out.height = 0;
    roll.frame++;
    if (roll.frame > ROLL_SIZE) { roll.n++; roll.frame = 1; toast(`Rolo ${roll.n} carregado`); }
    saveRoll();
    await store.addShot({ blob, thumb, w, h, created: Date.now(), camera: C.id, lens: Lz.id, focal: S.focal, film: F.id, roll: roll.n, frame: roll.frame });
    updateCounter(true);
    setThumb(thumb, true);
    if (roll.frame === ROLL_SIZE) toast('Rolo completo! O próximo clique carrega outro.');
  } catch (e) {
    console.error(e);
    toast('Não deu para gravar a foto');
  }
  busy = false;
}
$('#shutter').addEventListener('click', shoot);

let thumbUrl = null;
function setThumb(blob, anim) {
  if (thumbUrl) URL.revokeObjectURL(thumbUrl);
  thumbUrl = blob ? URL.createObjectURL(blob) : null;
  const img = $('#thumbImg');
  if (thumbUrl) img.src = thumbUrl; else img.removeAttribute('src');
  if (anim) { const b = $('#thumbBtn'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
}

// ---------- revelados ----------
const urls = new Map();
const urlFor = (key, blob) => { if (!urls.has(key)) urls.set(key, URL.createObjectURL(blob)); return urls.get(key); };
let shots = [];

async function loadShots() {
  shots = (await store.allShots()).sort((a, b) => b.created - a.created);
}

async function openGallery() {
  running = false;
  await loadShots();
  renderGallery();
  $('#gallery').hidden = false;
}
function renderGallery() {
  $('#galCount').textContent = shots.length ? `${shots.length} foto${shots.length > 1 ? 's' : ''}` : '';
  if (!shots.length) {
    $('#rolls').innerHTML = `<p class="empty">Nenhuma foto revelada ainda.<br>Dispare na câmera ou revele uma foto sua.</p>
      <div class="empty-actions"><button class="ghost" data-act="cam">Tirar com a câmera do iPhone</button><button class="ghost" data-act="gal">Escolher da galeria</button></div>`;
    return;
  }
  const groups = new Map();
  for (const s of shots) { if (!groups.has(s.roll)) groups.set(s.roll, []); groups.get(s.roll).push(s); }
  let h = '';
  for (const [n, list] of groups) {
    const films = [...new Set(list.map(s => byId(FILMS, s.film).name))].join(', ');
    const title = n === 0 ? 'Reveladas do iPhone' : `Rolo ${n}`;
    const unit = n === 0 ? 'foto' : 'pose';
    h += `<div class="roll"><div class="roll-head"><div><h3>${title}</h3><span>${list.length} ${unit}${list.length > 1 ? 's' : ''} · ${films}</span></div>
      <button data-roll="${n}">Salvar ${n === 0 ? 'todas' : 'rolo'}</button></div><div class="roll-grid">`;
    for (const s of list) h += `<button data-id="${s.id}"><img src="${urlFor('t' + s.id, s.thumb)}" alt=""><em>${String(s.frame).padStart(2, '0')}</em></button>`;
    h += '</div></div>';
  }
  $('#rolls').innerHTML = h;
}
$('#rolls').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.act) { $(b.dataset.act === 'cam' ? '#fileCam' : '#fileGal').click(); return; }
  if (b.dataset.roll) shareShots(shots.filter(s => s.roll === +b.dataset.roll).sort((a, c) => a.frame - c.frame));
  else if (b.dataset.id) openViewer(+b.dataset.id);
});
$('#thumbBtn').onclick = openGallery;
$('#galBack').onclick = () => { $('#gallery').hidden = true; running = true; };

// ---------- foto ----------
let vIdx = 0;
function openViewer(id) {
  vIdx = shots.findIndex(s => s.id === id);
  if (vIdx < 0) return;
  renderViewer();
  $('#viewer').hidden = false;
}
function renderViewer() {
  const s = shots[vIdx];
  const C = byId(CAMERAS, s.camera), F = byId(FILMS, s.film);
  let mid;
  if (s.lens) {
    const L = byId(LENSES, s.lens);
    mid = `${lensIcon(L)}<span>${L.min === L.max ? L.name : `${L.name.replace(/ f.*/, '')} @${s.focal}`}</span>`;
  } else mid = `${phoneIcon()}<span>Foto do iPhone</span>`;
  $('#vGear').innerHTML = `<div>${cameraIcon(C)}<span>${C.name}</span></div><div>${mid}</div><div>${filmIcon(F)}<span>${F.name}</span></div>`;
  $('#vImg').src = urlFor('f' + s.id, s.blob);
  const d = new Date(s.created);
  const when = `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  $('#vMeta').textContent = s.roll === 0 ? `Revelada · ${when}` : `Rolo ${s.roll} · ${String(s.frame).padStart(2, '0')}/${ROLL_SIZE} · ${when}`;
}
$('#vClose').onclick = () => { $('#viewer').hidden = true; };
let vx0 = null;
$('#vPhoto').addEventListener('touchstart', e => { vx0 = e.touches[0].clientX; }, { passive: true });
$('#vPhoto').addEventListener('touchend', e => {
  if (vx0 == null) return;
  const dx = e.changedTouches[0].clientX - vx0; vx0 = null;
  if (Math.abs(dx) < 50) return;
  const n = vIdx + (dx < 0 ? 1 : -1);
  if (n >= 0 && n < shots.length) { vIdx = n; renderViewer(); }
});

async function shareShots(list) {
  const files = list.map(s => new File([s.blob], `grao_rolo${s.roll}_${String(s.frame).padStart(2, '0')}.jpg`, { type: 'image/jpeg' }));
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files }); }
    catch (e) { if (e.name !== 'AbortError') toast('Não deu para abrir o compartilhamento'); }
  } else {
    for (const f of files) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f); a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  }
}
$('#vSave').onclick = () => shareShots([shots[vIdx]]);

function confirmBox(text) {
  return new Promise(res => {
    $('#confirmText').textContent = text;
    $('#confirm').hidden = false;
    $('#confirmYes').onclick = () => { $('#confirm').hidden = true; res(true); };
    $('#confirmNo').onclick = () => { $('#confirm').hidden = true; res(false); };
  });
}
$('#vDel').onclick = async () => {
  const s = shots[vIdx];
  if (!await confirmBox('Apagar esta foto do app? Se ela não foi salva na galeria, some para sempre.')) return;
  await store.deleteShot(s.id);
  for (const k of ['t' + s.id, 'f' + s.id]) if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
  shots.splice(vIdx, 1);
  setThumb(shots[0] ? shots[0].thumb : null);
  renderGallery();
  if (!shots.length) { $('#viewer').hidden = true; return; }
  vIdx = Math.min(vIdx, shots.length - 1);
  renderViewer();
};

// ---------- revelar fotos do iPhone / galeria ----------
let edRenderer = null;
const ED = { items: [], idx: 0, film: S.film, cam: S.camera, exp: 0, mix: 1, prev: null, busy: false };

function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => res({ im, url });
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('imagem')); };
    im.src = url;
  });
}
// desenha a foto num canvas (já na orientação certa) respeitando o limite de memória do Safari
async function rasterize(file, maxArea, maxSide) {
  const { im, url } = await loadImage(file);
  const w = im.naturalWidth, h = im.naturalHeight;
  const k = Math.min(1, Math.sqrt(maxArea / (w * h)), maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c;
}

function openEditor(files) {
  if (!files.length) return;
  ED.items = files.slice(0, 30).map(f => ({ file: f, date: new Date(f.lastModified || Date.now()) }));
  if (files.length > 30) toast('Máximo de 30 fotos por vez');
  ED.idx = 0; ED.film = S.film; ED.cam = S.camera; ED.exp = 0; ED.mix = 1;
  $('#edExp').value = 0; $('#edMix').value = 1;
  running = false;
  if (!edRenderer) edRenderer = new FilmRenderer($('#edCanvas'));
  $('#editor').hidden = false;
  buildEdStrips();
  loadEdItem();
}
function buildEdStrips() {
  $('#edFilms').innerHTML = FILMS.map(f => `<button data-f="${f.id}" class="${f.id === ED.film ? 'on' : ''}">${filmIcon(f)}<span>${f.name}</span></button>`).join('');
  $('#edCams').innerHTML = CAMERAS.map(c => `<button data-c="${c.id}" class="${c.id === ED.cam ? 'on' : ''}">${cameraIcon(c)}<span>${c.name}</span></button>`).join('');
  for (const sel of ['#edFilms', '#edCams']) {
    const strip = $(sel), on = strip.querySelector('.on');
    if (on) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
  }
}
async function loadEdItem() {
  const n = ED.items.length;
  $('#edTitle').textContent = n > 1 ? `Revelar ${ED.idx + 1}/${n}` : 'Revelar';
  $('#edReveal').textContent = n > 1 ? `Revelar ${n} fotos` : 'Revelar';
  $('#edPrev').hidden = $('#edNext').hidden = n < 2;
  $('#edPrev').disabled = ED.idx === 0; $('#edNext').disabled = ED.idx === n - 1;
  try {
    if (ED.prev) ED.prev.width = 0;
    ED.prev = await rasterize(ED.items[ED.idx].file, 2.4e6, 1800);
    drawEd();
  } catch { toast('Não deu para abrir essa foto'); }
}
function edLook(mixOverride) {
  const C = byId(CAMERAS, ED.cam);
  const look = buildLook(byId(FILMS, ED.film), { vig: 0 }, C, ED.exp);
  look.mix = mixOverride == null ? ED.mix : mixOverride;
  return look;
}
function drawEd(mixOverride) {
  if (!ED.prev) return;
  const C = byId(CAMERAS, ED.cam), b = C.border;
  const st = $('#edStage').getBoundingClientRect();
  const boxW = st.width - 32, boxH = st.height - 30;
  const A = ED.prev.width / ED.prev.height;
  const iw0 = A >= 1 ? A : 1, ih0 = A >= 1 ? 1 : 1 / A;
  const W0 = iw0 + 2 * b.side, H0 = ih0 + b.top + b.bottom;
  const k = Math.min(boxW / W0, boxH / H0);
  const fr = $('#edFrame');
  fr.style.width = W0 * k + 'px'; fr.style.height = H0 * k + 'px';
  fr.style.padding = `${b.top * k}px ${b.side * k}px ${b.bottom * k}px`;
  fr.style.background = b.color;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(iw0 * k * dpr), ph = Math.round(ih0 * k * dpr);
  edRenderer.render(ED.prev, [0, 0, 1, 1], edLook(mixOverride), pw, ph, 7);
  const dt = $('#edDate');
  if (C.date) {
    const d = ED.items[ED.idx].date, p = v => String(v).padStart(2, '0');
    dt.textContent = `'${String(d.getFullYear()).slice(2)}  ${p(d.getMonth() + 1)}  ${p(d.getDate())}`;
    const fs = Math.min(iw0, ih0) * k * 0.042;
    dt.style.fontSize = fs + 'px';
    dt.style.right = (b.side * k + fs * 1.2) + 'px';
    dt.style.bottom = (b.bottom * k + fs * 0.8) + 'px';
    dt.hidden = false;
  } else dt.hidden = true;
}
$('#edFilms').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ED.film = b.dataset.f; buildEdStrips(); drawEd(); });
$('#edCams').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ED.cam = b.dataset.c; buildEdStrips(); drawEd(); });
$('#edExp').addEventListener('input', e => {
  ED.exp = +e.target.value;
  $('#edExpV').textContent = Math.abs(ED.exp) < 0.05 ? '±0.0' : (ED.exp > 0 ? '+' : '−') + Math.abs(ED.exp).toFixed(1);
  drawEd();
});
$('#edMix').addEventListener('input', e => { ED.mix = +e.target.value; $('#edMixV').textContent = Math.round(ED.mix * 100) + '%'; drawEd(); });
$('#edStage').addEventListener('pointerdown', () => drawEd(0));
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('#edStage').addEventListener(ev, () => drawEd());
$('#edPrev').onclick = () => { if (ED.idx > 0) { ED.idx--; loadEdItem(); } };
$('#edNext').onclick = () => { if (ED.idx < ED.items.length - 1) { ED.idx++; loadEdItem(); } };
function closeEditor() {
  $('#editor').hidden = true;
  if (ED.prev) { ED.prev.width = 0; ED.prev = null; }
  ED.items = [];
  if ($('#gallery').hidden && $('#viewer').hidden) running = true;
}
$('#edCancel').onclick = closeEditor;
window.addEventListener('resize', () => { if (!$('#editor').hidden) drawEd(); });

$('#edReveal').onclick = async () => {
  if (ED.busy) return;
  ED.busy = true;
  const btn = $('#edReveal'), n = ED.items.length, C = byId(CAMERAS, ED.cam), F = byId(FILMS, ED.film);
  let lastId = null, ok = 0;
  const existing = (await store.allShots()).filter(s => s.roll === 0).length;
  for (let i = 0; i < n; i++) {
    btn.disabled = true;
    btn.textContent = n > 1 ? `Revelando ${i + 1}/${n}…` : 'Revelando…';
    await new Promise(r => setTimeout(r, 30));
    try {
      const it = ED.items[i];
      const full = await rasterize(it.file, 12e6, 4096);
      if (!capRenderer) capRenderer = new FilmRenderer(document.createElement('canvas'));
      capRenderer.render(full, [0, 0, 1, 1], edLook(), full.width, full.height, Math.random() * 50);
      const out = compose(capRenderer.canvas, C, 0, it.date);
      capRenderer.canvas.width = 1; capRenderer.canvas.height = 1;
      full.width = full.height = 0;
      const blob = await toBlob(out, 'image/jpeg', 0.92);
      const thumb = await makeThumb(out, 420);
      const w = out.width, h = out.height;
      out.width = out.height = 0;
      lastId = await store.addShot({ blob, thumb, w, h, created: Date.now(), camera: C.id, lens: null, focal: null,
        film: F.id, roll: 0, frame: existing + ok + 1, source: 'iphone' });
      ok++;
    } catch (e) { console.error(e); }
  }
  btn.disabled = false;
  ED.busy = false;
  closeEditor();
  if (!ok) { toast('Não deu para revelar'); return; }
  await openGallery();
  if (shots[0]) setThumb(shots[0].thumb, true);
  if (ok === 1 && lastId != null) openViewer(lastId);
  else toast(`${ok} fotos reveladas — toque em "Salvar todas"`);
};

for (const id of ['#fileCam', '#fileGal']) {
  $(id).addEventListener('change', e => {
    const files = [...e.target.files];
    e.target.value = '';
    openEditor(files);
  });
}
$('#iphoneBtn').onclick = () => $('#fileCam').click();
$('#importBtn').onclick = () => $('#fileGal').click();

// ---------- início ----------
async function start(fromGesture) {
  $('#intro').hidden = true;
  $('#camera').hidden = false;
  running = true;
  fitVF();
  if (fromGesture) motion.requestPermission();
  await startCamera();
  localStorage.setItem('grao.started', '1');
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !source || source.kind !== 'camera') return;
  if (track && track.readyState === 'ended') startCamera();
  else $('#video').play().catch(() => {});
});

async function init() {
  try { renderer = new FilmRenderer($('#view')); }
  catch (e) { $('.intro-note').textContent = 'Este aparelho não suporta o motor gráfico (WebGL).'; $('#startBtn').hidden = true; return; }
  buildMeter(); updateComp(); updateSelectors(); updateCounter(false); applyToggles();

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (ios && !standalone) $('#installHint').hidden = false;

  try { await loadShots(); if (shots[0]) setThumb(shots[0].thumb); } catch { /* sem banco */ }

  $('#startBtn').onclick = () => start(true);
  if (localStorage.getItem('grao.started') && standalone) {
    start(false);
    const once = () => { if (!motion.available) motion.requestPermission(); document.removeEventListener('pointerdown', once); };
    document.addEventListener('pointerdown', once);
  }
  window.addEventListener('resize', () => { if (!$('#camera').hidden) fitVF(); });
  requestAnimationFrame(loop);

  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if ('serviceWorker' in navigator && !local && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
