import { FILMS, FilmRenderer, buildLook } from './film.js';
import { CAMERAS, LENSES, BASE_FOCAL, cameraIcon, lensIcon, filmIcon, phoneIcon, FRAME_COLORS, PAPERS, PHOTO_SIZES } from './gear.js';
import { Motion, Analyzer } from './assist.js';
import * as store from './store.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ROLL_SIZE = 36;

// ---------- estado ----------
const S = Object.assign({ camera: 'slr', lens: 'z3570', film: 'ouro', focal: 50, comp: 0, grid: true, assist: true, frame: 'branco', wb: 'auto', temp: 0, facing: 'environment', timer: 0, flash: false, leaks: false },
  JSON.parse(localStorage.getItem('grao.settings') || '{}'));
const roll = Object.assign({ n: 1, frame: 0 }, JSON.parse(localStorage.getItem('grao.roll') || '{}'));
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => localStorage.setItem('grao.settings', JSON.stringify(S)), 250); };
const saveRoll = () => localStorage.setItem('grao.roll', JSON.stringify(roll));

let mode = 'foto';
const baseCam = () => CAMERAS.find(c => c.id === S.camera) || CAMERAS[0];
// na cabine o visor mostra o quadro de cada foto da tira (4:3 deitado)
const cam = () => mode === 'cabine' ? { ...baseCam(), aspect: 4 / 3, date: false } : baseCam();
const mirrored = () => S.facing === 'user';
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
    const v = $('#video');
    if (v.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: S.facing }, width: { ideal: 4032 }, height: { ideal: 3024 } },
    });
    v.srcObject = stream;
    await v.play().catch(() => {});
    track = stream.getVideoTracks()[0];
    caps = track.getCapabilities ? track.getCapabilities() : {};
    hwZoom = 1;
    source = { el: v, w: () => v.videoWidth, h: () => v.videoHeight, ready: () => v.readyState >= 2 && v.videoWidth > 0, kind: 'camera' };
    $('#demoBadge').hidden = true;
    applyFocal();
    // mostra uma vez a resolução que o iPhone está entregando de verdade
    for (let i = 0; i < 30 && !v.videoWidth; i++) await new Promise(r => setTimeout(r, 100));
    if (v.videoWidth && !sessionStorage.getItem('grao.res')) { sessionStorage.setItem('grao.res', '1'); toast(`Câmera: ${v.videoWidth}×${v.videoHeight}`); }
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
  // selfie: espelha (o que sai é igual ao que se vê, como na câmera do iPhone)
  const uv = mirrored() ? [(x + cw) / srcW, y / srcH, -cw / srcW, ch / srcH] : [x / srcW, y / srcH, cw / srcW, ch / srcH];
  return { x, y, w: cw, h: ch, uv };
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
  const look = fxLook(buildLook(film(), lens(), C, swComp(), wbGain()));
  renderer.render(source.el, crop.uv, look, pw, ph, Math.floor(t / 70) % 97);
  if (rec) {
    recRenderer.render(source.el, crop.uv, look, rec.w, rec.h, Math.random() * 97, rec.rot);
    if (rec.needThumb) { rec.needThumb = false; grabRecThumb(); }
  }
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
  applyHwComp();
  syncLightPanel();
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


// ---------- luz: foco por toque, brilho, cor da luz ----------
let FP = null;            // ponto de foco/medição {x,y} de 0 a 1 no visor, locked
let aeOff = 0;            // correção automática de exposição pelo ponto tocado
let hwComp = 0;           // parte do brilho aplicada direto no sensor (quando o iPhone deixa)
let autoGain = [1, 1, 1]; // correção automática da cor da luz
let hwCompBusy = false, hwCompT = 0;
const swComp = () => S.comp - hwComp + aeOff;
function tempGain(t) { return [1 + 0.18 * t, 1, 1 - 0.22 * t]; }
function wbGain() { return S.wb === 'manual' ? tempGain(S.temp / 100) : autoGain; }
// quanto de "cor" (−100 frio … +100 quente) neutraliza uma imagem com esse r/b médio
function tempFromCast(r, b) {
  const ratio = Math.pow(b / Math.max(r, 1e-3), 0.7);
  return Math.round(clamp((ratio - 1) / (0.18 + 0.22 * ratio), -1, 1) * 100 / 5) * 5;
}
function applyHwComp() {
  const ec = caps && caps.exposureCompensation;
  if (!track || !ec || ec.max == null) return;
  clearTimeout(hwCompT);
  hwCompT = setTimeout(async () => {
    if (hwCompBusy) return;
    hwCompBusy = true;
    const want = clamp(S.comp, ec.min, ec.max);
    try {
      await track.applyConstraints({ advanced: [{ exposureCompensation: want }] });
      const got = track.getSettings().exposureCompensation;
      hwComp = typeof got === 'number' ? got : 0;
    } catch { hwComp = 0; caps.exposureCompensation = null; }
    hwCompBusy = false;
  }, 120);
}
function updateLight(a) {
  // cor automática: neutraliza ~70% da cor da luz (lâmpada amarela, luz fria), mantendo um pouco do clima
  if (a.cast) {
    const [r, g, b] = a.cast, k = 0.7;
    const want = [clamp(Math.pow(g / Math.max(r, 1e-3), k), 0.62, 1.5), 1, clamp(Math.pow(g / Math.max(b, 1e-3), k), 0.62, 1.6)];
    autoGain = autoGain.map((v, i) => v + (want[i] - v) * 0.25);
  }
  // exposição pelo ponto tocado
  if (FP && !FP.locked) {
    const sp = analyzer.spot(mirrored() ? 1 - FP.x : FP.x, FP.y);
    if (sp != null) aeOff += (clamp((a.ev - sp) * 0.8, -1.8, 1.8) - aeOff) * 0.35;
  }
  const tag = S.wb === 'manual' ? 'MANUAL' : 'AUTO';
  const t = $('#lightBtn');
  const label = `☀ ${tag}`;
  if (t.textContent !== label) t.textContent = label;
  if (!$('#lightPanel').hidden && S.wb === 'auto') {
    const est = tempFromCast(a.cast ? a.cast[0] : 1, a.cast ? a.cast[2] : 1);
    $('#lpTemp').value = est; $('#lpTempV').textContent = 'auto';
  }
}
const fmtEv = c => Math.abs(c) < 0.05 ? '±0.0' : (c > 0 ? '+' : '−') + Math.abs(c).toFixed(1);
const fmtTemp = t => t === 0 ? '0' : (t > 0 ? '+' : '−') + Math.abs(t);
function syncLightPanel() {
  $('#lpExp').value = S.comp; $('#lpExpV').textContent = fmtEv(S.comp);
  document.querySelectorAll('#lpSeg button').forEach(b => b.classList.toggle('on', b.dataset.wb === S.wb));
  if (S.wb === 'manual') { $('#lpTemp').value = S.temp; $('#lpTempV').textContent = fmtTemp(S.temp); }
  $('#lightBtn').textContent = `☀ ${S.wb === 'manual' ? 'MANUAL' : 'AUTO'}`;
}
$('#lightBtn').addEventListener('click', e => { e.stopPropagation(); $('#lightPanel').hidden = !$('#lightPanel').hidden; syncLightPanel(); });
$('#lpClose').addEventListener('click', e => { e.stopPropagation(); $('#lightPanel').hidden = true; });
$('#lightPanel').addEventListener('pointerdown', e => e.stopPropagation());
$('#lpSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.wb = b.dataset.wb;
  if (S.wb === 'manual' && lastA && lastA.cast) S.temp = tempFromCast(lastA.cast[0], lastA.cast[2]);
  syncLightPanel(); save();
});
$('#lpExp').addEventListener('input', e => { S.comp = +e.target.value; updateComp(); save(); });
$('#lpTemp').addEventListener('input', e => { S.wb = 'manual'; S.temp = +e.target.value; syncLightPanel(); save(); });

// toque no visor
function focusTo(cx, cy, lock) {
  const r = $('#vf').getBoundingClientRect();
  const x = clamp((cx - r.left) / r.width, 0.04, 0.96), y = clamp((cy - r.top) / r.height, 0.04, 0.96);
  FP = { x, y, locked: lock };
  if (lock) { /* trava no valor atual */ } else aeOff = aeOff * 0.5;
  const box = $('#focusBox');
  box.style.left = x * 100 + '%'; box.style.top = y * 100 + '%';
  box.className = 'focus-box show' + (lock ? ' locked' : '');
  void box.offsetWidth; box.classList.add('pulse');
  $('#aeLock').classList.toggle('on', lock);
  clearTimeout(focusTo.t);
  focusTo.t = setTimeout(() => box.classList.add('dim'), 2500);
  // foco e medição do próprio iPhone no ponto, quando o navegador deixa
  if (track && source && source.kind === 'camera') {
    const crop = computeCrop(source.w(), source.h(), cam().aspect, digital);
    const sx = (crop.x + (mirrored() ? 1 - x : x) * crop.w) / source.w(), sy = (crop.y + y * crop.h) / source.h();
    const adv = {};
    if ('pointsOfInterest' in caps) adv.pointsOfInterest = [{ x: sx, y: sy }];
    if (caps.focusMode && caps.focusMode.includes('single-shot')) adv.focusMode = 'single-shot';
    if (caps.exposureMode && caps.exposureMode.includes('single-shot') && lock) adv.exposureMode = 'single-shot';
    if (Object.keys(adv).length) track.applyConstraints({ advanced: [adv] }).catch(() => {});
  }
}
function focusReset(silent) {
  FP = null; aeOff = 0;
  $('#focusBox').className = 'focus-box'; $('#aeLock').classList.remove('on');
  if (track && caps.focusMode && caps.focusMode.includes('continuous')) {
    const adv = { focusMode: 'continuous' };
    if (caps.exposureMode && caps.exposureMode.includes('continuous')) adv.exposureMode = 'continuous';
    track.applyConstraints({ advanced: [adv] }).catch(() => {});
  }
  if (!silent) toast('Foco e luz automáticos');
}
let vtap = null, lastVTap = 0, longT = 0;
$('#vf').addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.target.closest('.meter, .ruler, .light-panel, .light-btn, .vf-tools')) return;
  if (!$('#lightPanel').hidden) { $('#lightPanel').hidden = true; vtap = null; return; }
  vtap = { x: e.clientX, y: e.clientY, comp: S.comp, drag: false, done: false };
  clearTimeout(longT);
  longT = setTimeout(() => {
    if (vtap && !vtap.drag && !pinch) { vtap.done = true; focusTo(vtap.x, vtap.y, true); navigator.vibrate && navigator.vibrate(15); }
  }, 600);
});
$('#vf').addEventListener('pointermove', e => {
  if (!vtap || !e.isPrimary) return;
  if (pinch) { vtap = null; clearTimeout(longT); return; }
  const dx = e.clientX - vtap.x, dy = e.clientY - vtap.y;
  if (!vtap.drag) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.3) { vtap.drag = true; clearTimeout(longT); }
    else if (Math.hypot(dx, dy) > 14) { vtap = null; clearTimeout(longT); return; }
  }
  if (vtap.drag) {
    S.comp = clamp(Math.round((vtap.comp - dy / 110) * 10) / 10, -2, 2);
    updateComp();
    const box = $('#focusBox');
    if (!FP) { box.style.left = '50%'; box.style.top = '50%'; }
    box.className = 'focus-box show sliding' + (FP && FP.locked ? ' locked' : '');
    $('#focusSun').style.transform = `translateY(${clamp(-S.comp * 22, -44, 44)}px)`;
    $('#focusSun').dataset.v = fmtEv(S.comp);
    clearTimeout(focusTo.t);
    focusTo.t = setTimeout(() => { box.classList.add('dim'); if (!FP) box.className = 'focus-box'; }, 1800);
  }
});
$('#vf').addEventListener('pointerup', e => {
  clearTimeout(longT);
  if (!vtap || !e.isPrimary) return;
  const t = vtap; vtap = null;
  if (t.drag) { save(); return; }
  if (t.done || pinch) return;
  const now = Date.now();
  if (now - lastVTap < 320) { lastVTap = 0; focusReset(); return; }
  lastVTap = now;
  focusTo(t.x, t.y, false);
});
$('#vf').addEventListener('pointercancel', () => { clearTimeout(longT); vtap = null; });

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

let lastA = null;
function updateAssist(a) {
  lastA = a;
  updateLight(a);
  $('#meterNeedle').style.left = meterX(a.ev + swComp()) + '%';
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

  const ev = a.ev + swComp() + hwComp;
  const over = ev > 0.8 || a.clip > 0.07;
  const moody = film().look.exposure < -0.3; // filme escuro de propósito: não pedir mais luz
  const under = !moody && (ev < -1.0 || a.dark);
  const expOk = !over && !under;
  const steady = a.steady;

  const subj = $('#subject'), tgt = $('#target');
  if (on && a.subject && a.target) {
    const mx = x => (mirrored() ? 1 - x : x) * 100 + '%';
    subj.style.left = mx(a.subject.x); subj.style.top = a.subject.y * 100 + '%';
    tgt.style.left = mx(a.target.x); tgt.style.top = a.target.y * 100 + '%';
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
  else if (over) setHint(a.clip > 0.07 ? 'Luz estourando — deslize para baixo na imagem' : 'Muito claro — deslize para baixo na imagem', '');
  else if (under) setHint(a.backlit ? 'Contraluz — toque no assunto ou deslize para cima' : 'Pouca luz — deslize para cima na imagem', '');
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
// escolha ao vivo: a faixa fica no lugar dos botões e cada opção já aparece no visor
function openSheet(kind) {
  if (!sheet) sheet = { orig: { camera: S.camera, lens: S.lens, focal: S.focal, film: S.film, frame: S.frame } };
  sheet.kind = kind;
  const K = KINDS[kind];
  sheet.idx = Math.max(0, K.list.findIndex(x => x.id === K.cur()));
  document.querySelectorAll('#sheetTabs button').forEach(b => b.classList.toggle('on', b.dataset.kind === kind));
  $('#sheetStrip').innerHTML = K.list.map((x, i) => `<button data-i="${i}"><span class="si">${K.icon(x)}</span><span class="sn">${x.name}</span></button>`).join('');
  $('#camera').classList.add('picking');
  $('#sheet').hidden = false;
  showSheetItem();
  requestAnimationFrame(() => centerItem(sheet.idx, false));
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
function closeSheet() { sheet = null; $('#sheet').hidden = true; $('#camera').classList.remove('picking'); }
function showSheetItem() {
  const K = KINDS[sheet.kind], it = K.list[sheet.idx];
  $('#sheetName').textContent = it.name;
  $('#sheetCount').textContent = `${sheet.idx + 1}/${K.list.length}`;
  $('#sheetDesc').textContent = it.desc;
  [...$('#sheetStrip').children].forEach((b, i) => b.classList.toggle('on', i === sheet.idx));
  const sc = $('#sheetColors');
  sc.hidden = sheet.kind !== 'camera';
  if (!sc.hidden) sc.innerHTML = '<span>Moldura</span>' + colorDots(S.frame, it);
  selectItem(sheet.kind, it);
}
let autoScroll = false, scrollT = 0;
function centerItem(i, smooth) {
  const strip = $('#sheetStrip'), b = strip.children[i];
  if (!b) return;
  autoScroll = true;
  strip.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - strip.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' });
  setTimeout(() => { autoScroll = false; }, smooth ? 450 : 80);
}
// arrastando a faixa: a opção que para no meio é aplicada no visor
$('#sheetStrip').addEventListener('scroll', () => {
  if (autoScroll || !sheet) return;
  clearTimeout(scrollT);
  scrollT = setTimeout(() => {
    const strip = $('#sheetStrip'), mid = strip.scrollLeft + strip.clientWidth / 2;
    let best = 0, bd = Infinity;
    [...strip.children].forEach((b, i) => { const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    if (best !== sheet.idx) { sheet.idx = best; showSheetItem(); }
  }, 70);
}, { passive: true });
$('#sheetStrip').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !sheet) return;
  sheet.idx = +b.dataset.i; showSheetItem(); centerItem(sheet.idx, true);
});
$('#sheetTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b && sheet) openSheet(b.dataset.kind); });
$('#sheetUse').onclick = closeSheet;
$('#sheetUndo').onclick = () => {
  if (!sheet) return;
  const o = sheet.orig;
  selectItem('camera', byId(CAMERAS, o.camera)); selectItem('lens', byId(LENSES, o.lens)); selectItem('film', byId(FILMS, o.film));
  S.focal = o.focal; S.frame = o.frame; buildRuler(); applyFocal(); save();
  openSheet(sheet.kind);
  toast('Voltou ao que estava');
};
function colorDots(cur, cam) {
  return FRAME_COLORS.map(f => `<button data-color="${f.id}" class="dot${f.id === cur ? ' on' : ''}" style="background:${f.hex || cam.border.color}" aria-label="${f.name}"></button>`).join('');
}
$('#sheetColors').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.frame = b.dataset.color; save();
  $('#sheetColors').innerHTML = '<span>Moldura</span>' + colorDots(S.frame, cam());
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

const HAND = '"Bradley Hand", "Noteworthy", "Marker Felt", "Segoe Print", cursive';
const measureCtx = document.createElement('canvas').getContext('2d');
// diminui a letra até a legenda caber na largura (no mínimo 50% do tamanho)
function fitCaption(text, fs, maxW) {
  let f = fs;
  for (let i = 0; i < 20; i++) {
    measureCtx.font = `${f}px ${HAND}`;
    if (measureCtx.measureText(text).width <= maxW || f <= fs * 0.5) break;
    f *= 0.94;
  }
  return f;
}
function compose(src, C, rot, date, opts = {}) {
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
  const fc = byId(FRAME_COLORS, opts.frame || 'branco');
  g.fillStyle = fc.hex || b.color; g.fillRect(0, 0, W, H);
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
  if (opts.caption && bottom >= short * 0.15) {
    const fs = fitCaption(opts.caption, Math.min(bottom * 0.34, short * 0.075), iw * 0.94);
    g.save();
    g.translate(W / 2, top + ih + bottom * 0.52);
    g.rotate(-0.02);
    g.font = `${fs}px ${HAND}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = fc.dark ? 'rgba(240,236,225,.92)' : 'rgba(30,34,52,.88)';
    g.fillText(opts.caption, 0, 0);
    g.restore();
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

// ---------- modo noite: junta vários quadros alinhados para tirar o chiado ----------
const nextVideoFrame = v => new Promise(res => {
  if (v.requestVideoFrameCallback) { let done = false; v.requestVideoFrameCallback(() => { done = true; res(); }); setTimeout(() => { if (!done) res(); }, 80); }
  else setTimeout(res, 34);
});
async function stackFrames(crop, n, onStep) {
  const v = source.el;
  const k = Math.min(1, Math.sqrt(6e6 / (crop.w * crop.h)));
  const w = Math.round(crop.w * k), h = Math.round(crop.h * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  const acc = new Uint16Array(w * h * 3);
  const S8 = 8, sw = Math.floor(w / S8), sh = Math.floor(h / S8);
  const small = d => { // luma reduzida (1/8) para achar o deslocamento da mão
    const L = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const i = ((y * S8 + 4) * w + x * S8 + 4) * 4;
      L[y * sw + x] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    }
    return L;
  };
  let ref = null, used = 0;
  for (let f = 0; f < n; f++) {
    await nextVideoFrame(v);
    g.drawImage(v, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const L = small(d);
    let dx = 0, dy = 0;
    if (!ref) ref = L;
    else {
      const R = 5, M = R + 1;
      let best = Infinity, base = 0;
      for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
        let sad = 0, cnt = 0;
        for (let y = M; y < sh - M; y += 2) for (let x = M; x < sw - M; x += 2) {
          sad += Math.abs(ref[y * sw + x] - L[(y + oy) * sw + x + ox]); cnt++;
        }
        sad /= cnt;
        if (ox === 0 && oy === 0) base = sad;
        if (sad < best) { best = sad; dx = ox; dy = oy; }
      }
      if (best > 14) { onStep && onStep(f + 1, n); continue; } // mexeu demais (ou alguém passou): descarta o quadro
      dx *= S8; dy *= S8;
    }
    for (let y = 0; y < h; y++) {
      const sy = Math.min(h - 1, Math.max(0, y + dy));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(w - 1, Math.max(0, x + dx));
        const i = (sy * w + sx) * 4, q = (y * w + x) * 3;
        acc[q] += d[i]; acc[q + 1] += d[i + 1]; acc[q + 2] += d[i + 2];
      }
    }
    used++;
    onStep && onStep(f + 1, n);
  }
  const out = g.createImageData(w, h), o = out.data;
  for (let p = 0, q = 0; p < o.length; p += 4, q += 3) { o[p] = acc[q] / used; o[p + 1] = acc[q + 1] / used; o[p + 2] = acc[q + 2] / used; o[p + 3] = 255; }
  g.putImageData(out, 0, 0);
  return { canvas: c, used };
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
    const look = fxLook(buildLook(F, Lz, C, swComp(), wbGain()), true);
    look.soft -= 0.45; // nitidez extra na foto final
    // pouca luz: junta vários quadros (modo noite automático)
    const dark = lastA && (lastA.dark || lastA.ev < -1.2);
    const dim = lastA && lastA.ev < -0.5;
    const forceNight = new URLSearchParams(location.search).has('noite');
    const nFrames = S.flash ? 1 : forceNight ? 8 : source.kind === 'camera' ? (dark ? 8 : dim ? 4 : 1) : 1;
    if (S.flash) await torch(true);
    let srcEl = source.el, uv = crop.uv, stacked = null;
    if (nFrames > 1) {
      $('#hint').textContent = 'Modo noite: segure firme…'; $('#hint').className = 'hint gold';
      stacked = await stackFrames(crop, nFrames);
      srcEl = stacked.canvas; uv = mirrored() ? [1, 0, -1, 1] : [0, 0, 1, 1];
    }
    capRenderer.render(srcEl, uv, look, ow, oh, Math.random() * 50);
    torch(false);
    if (stacked) { stacked.canvas.width = stacked.canvas.height = 0; hintCur = ''; }
    const rot = motion.available ? motion.orientation : 0;
    let filmed = capRenderer.canvas;
    if (S.leaks) { filmed = document.createElement('canvas'); filmed.width = ow; filmed.height = oh; filmed.getContext('2d').drawImage(capRenderer.canvas, 0, 0); addDust(filmed); }
    newLeak();
    const out = compose(filmed, C, rot, new Date(), { frame: S.frame });
    if (filmed !== capRenderer.canvas) filmed.width = filmed.height = 0;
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
// ---------- timer, cabine ----------
let counting = null;
function beep(hi) {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.frequency.value = hi ? 1320 : 880; g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.13);
  } catch { /* sem som */ }
}
// contagem regressiva na tela; devolve false se cancelou
function countdown(n, sub = '') {
  return new Promise(res => {
    const box = $('#count');
    counting = { cancel: () => { clearInterval(counting.t); counting = null; box.hidden = true; res(false); } };
    let left = n;
    const show = () => { $('#countN').textContent = left; $('#countSub').textContent = sub; box.hidden = false;
      box.classList.remove('tick'); void box.offsetWidth; box.classList.add('tick'); beep(left === 1); };
    show();
    counting.t = setInterval(() => {
      left--;
      if (left <= 0) { clearInterval(counting.t); counting = null; box.hidden = true; res(true); }
      else show();
    }, 1000);
  });
}
async function trigger() {
  if (counting) { counting.cancel(); toast('Cancelado'); return; }
  if (mode === 'video') { if (!rec && S.timer && !await countdown(S.timer)) return; toggleRec(); return; }
  if (mode === 'cabine') { booth(); return; }
  if (S.timer && !await countdown(S.timer)) return;
  shoot();
}
$('#shutter').addEventListener('click', trigger);

// cabine de fotos: 4 fotos seguidas, montadas numa tira vertical
let boothBusy = false;
async function booth() {
  if (boothBusy || busy || !source || !source.ready()) return;
  boothBusy = true;
  const frames = [];
  try {
    for (let i = 0; i < 4; i++) {
      if (!await countdown(i === 0 ? Math.max(3, S.timer) : 3, `${i + 1} de 4`)) { boothBusy = false; return; }
      frames.push(await captureFilm(4 / 3, 1200));
    }
    const C = baseCam(), F = film(), Lz = lens();
    const strip = buildStrip(frames, new Date());
    frames.forEach(f => { f.width = f.height = 0; });
    const blob = await toBlob(strip, 'image/jpeg', 0.92);
    const thumb = await makeThumb(strip, 420);
    const count = (await store.allShots()).filter(x => x.roll === -2).length;
    await store.addShot({ blob, thumb, w: strip.width, h: strip.height, created: Date.now(), camera: C.id, lens: Lz.id, focal: S.focal,
      film: F.id, roll: -2, frame: count + 1, print: { w: 50, h: 150 }, kind: 'tira' });
    strip.width = strip.height = 0;
    setThumb(thumb, true);
    toast('Tira pronta! Está em FOTOS → Cabine');
  } catch (e) { console.error(e); toast('Não deu para montar a tira'); }
  boothBusy = false;
}
// uma foto com filme (sem moldura), num canvas 2D
async function captureFilm(aspect, longSide) {
  shutterSound();
  const fl = $('#flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  await torch(true);
  const crop = computeCrop(source.w(), source.h(), aspect, digital);
  const ow = aspect >= 1 ? longSide : Math.round(longSide * aspect), oh = aspect >= 1 ? Math.round(longSide / aspect) : longSide;
  if (!capRenderer) capRenderer = new FilmRenderer(document.createElement('canvas'));
  const look = fxLook(buildLook(film(), lens(), cam(), swComp(), wbGain()), true);
  look.soft -= 0.45;
  capRenderer.render(source.el, crop.uv, look, ow, oh, Math.random() * 50);
  torch(false);
  const c = document.createElement('canvas'); c.width = ow; c.height = oh;
  c.getContext('2d').drawImage(capRenderer.canvas, 0, 0);
  if (S.leaks) addDust(c);
  newLeak();
  return c;
}
function buildStrip(frames, date) {
  const pw = frames[0].width, ph = frames[0].height;
  const side = Math.round(pw * 0.058), gap = Math.round(pw * 0.042), top = side;
  const W = pw + side * 2;
  const H = Math.round(W * 3); // tira 5 × 15 cm
  const bottom = H - top - ph * 4 - gap * 3;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const fc = byId(FRAME_COLORS, S.frame);
  g.fillStyle = fc.hex || '#f6f3ec'; g.fillRect(0, 0, W, H);
  frames.forEach((f, i) => g.drawImage(f, side, top + i * (ph + gap)));
  const p = n => String(n).padStart(2, '0');
  const fs = Math.round(Math.min(bottom * 0.32, W * 0.05));
  g.font = `bold ${fs}px "Courier New", Courier, monospace`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = fc.dark ? 'rgba(240,236,225,.75)' : 'rgba(40,40,40,.55)';
  g.fillText(`${p(date.getDate())} · ${p(date.getMonth() + 1)} · ${date.getFullYear()}`, W / 2, H - bottom / 2);
  return c;
}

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
let SEL = null; // fotos escolhidas para imprimir

async function loadShots() {
  shots = (await store.allShots()).sort((a, b) => b.created - a.created);
}

// o iPhone aceita muitas fotos por vez, mas lotes menores são mais seguros
const BACKUP_BATCH = 30;
let storageTxt = '';
async function updateStorage() {
  try {
    const e = await navigator.storage.estimate();
    const mb = e.usage / 1048576;
    storageTxt = `O app está usando ${mb >= 1024 ? (mb / 1024).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(mb)) + ' MB'}.`;
  } catch { storageTxt = ''; }
}
async function openGallery() {
  updateStorage().then(() => { if (!$('#gallery').hidden) renderGallery(); });
  running = false;
  await loadShots();
  renderGallery();
  $('#gallery').hidden = false;
}
function renderGallery() {
  $('#galTitle').textContent = SEL ? (SEL.size ? `${SEL.size} selecionada${SEL.size > 1 ? 's' : ''}` : 'Escolha as fotos') : 'Minhas fotos';
  $('#galPrint').textContent = SEL ? 'Cancelar' : 'Imprimir';
  $('#galPrint').hidden = !shots.length;
  $('#selBar').hidden = !SEL;
  $('#selGo').disabled = !SEL || !SEL.size;
  $('#selGo').textContent = SEL && SEL.size ? `Imprimir (${SEL.size})` : 'Imprimir';
  $('#rolls').classList.toggle('selecting', !!SEL);
  if (!shots.length) {
    $('#rolls').innerHTML = `<p class="empty">Nenhuma foto revelada ainda.<br>Dispare na câmera ou revele uma foto sua.</p>
      <div class="empty-actions"><button class="ghost" data-act="cam">Tirar com a câmera do iPhone</button><button class="ghost" data-act="gal">Escolher da galeria</button></div>`;
    return;
  }
  let h = '';
  if (!SEL) {
    const pend = shots.filter(s => !s.saved);
    h += pend.length
      ? `<div class="backup warn"><div><b>${pend.length} ${pend.length > 1 ? 'itens ainda não salvos' : 'item ainda não salvo'} na galeria</b>
          <span>Se o app for apagado, eles somem.${storageTxt ? ' ' + storageTxt : ''}</span></div>
          <button data-act="backup">Salvar ${pend.length > BACKUP_BATCH ? BACKUP_BATCH + ' agora' : 'tudo'}</button></div>`
      : `<div class="backup ok"><b>✓ Tudo salvo na galeria do iPhone</b>${storageTxt ? `<span>${storageTxt}</span>` : ''}</div>`;
  }
  const groups = new Map();
  for (const s of shots) { if (!groups.has(s.roll)) groups.set(s.roll, []); groups.get(s.roll).push(s); }
  for (const [n, list] of groups) {
    const films = [...new Set(list.map(s => byId(FILMS, s.film).name))].join(', ');
    const title = n === 0 ? 'Reveladas do iPhone' : n === -1 ? 'Vídeos' : n === -2 ? 'Cabine' : `Rolo ${n}`;
    const unit = n === 0 ? 'foto' : n === -1 ? 'vídeo' : n === -2 ? 'tira' : 'pose';
    h += `<div class="roll"><div class="roll-head"><div><h3>${title}</h3><span>${list.length} ${unit}${list.length > 1 ? 's' : ''} · ${films}</span></div>
      ${SEL && n === -1 ? '' : `<button data-roll="${n}">${SEL ? 'Selecionar' : 'Salvar ' + (n === 0 || n === -2 ? 'todas' : n === -1 ? 'todos' : 'rolo')}</button>`}</div><div class="roll-grid">`;
    for (const s of list) h += `<button data-id="${s.id}" class="${SEL && SEL.has(s.id) ? 'picked' : ''}"><img src="${urlFor('t' + s.id, s.thumb)}" alt="">${s.kind === 'video' ? `<em class="vid">▶ ${fmtTime(s.duration || 0)}</em>` : `<em>${String(s.frame).padStart(2, '0')}</em>`}</button>`;
    h += '</div></div>';
  }
  $('#rolls').innerHTML = h;
}
$('#rolls').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.act === 'backup') {
    const pend = shots.filter(s => !s.saved).slice(0, BACKUP_BATCH);
    shareShots(pend).then(ok => { if (ok) { const left = shots.filter(s => !s.saved).length; toast(left ? `Faltam ${left}: toque de novo em Salvar` : 'Tudo salvo!'); } });
    return;
  }
  if (b.dataset.act) { $(b.dataset.act === 'cam' ? '#fileCam' : '#fileGal').click(); return; }
  if (SEL) {
    if (b.dataset.roll) {
      const ids = shots.filter(s => s.roll === +b.dataset.roll).map(s => s.id);
      const all = ids.every(id => SEL.has(id));
      ids.forEach(id => all ? SEL.delete(id) : SEL.add(id));
    } else if (b.dataset.id) {
      const id = +b.dataset.id;
      if (shots.find(s => s.id === id)?.kind === 'video') { toast('Vídeos não entram na impressão'); return; }
      SEL.has(id) ? SEL.delete(id) : SEL.add(id);
    }
    renderGallery();
    return;
  }
  if (b.dataset.roll) shareShots(shots.filter(s => s.roll === +b.dataset.roll).sort((a, c) => a.frame - c.frame));
  else if (b.dataset.id) openViewer(+b.dataset.id);
});
$('#thumbBtn').onclick = openGallery;
$('#galBack').onclick = () => { SEL = null; $('#gallery').hidden = true; running = true; };
$('#galPrint').onclick = () => { SEL = SEL ? null : new Set(); renderGallery(); };
$('#selAll').onclick = () => {
  const photos = shots.filter(s => s.kind !== 'video');
  if (SEL.size === photos.length) SEL.clear(); else photos.forEach(s => SEL.add(s.id));
  renderGallery();
};
$('#selGo').onclick = () => { if (SEL && SEL.size) openPrint(shots.filter(s => SEL.has(s.id)).reverse()); };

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
  const isVid = s.kind === 'video', vv = $('#vVid');
  $('#vImg').hidden = isVid; vv.hidden = !isVid;
  if (isVid) { if (vv.dataset.id !== String(s.id)) { vv.src = urlFor('f' + s.id, s.blob); vv.dataset.id = s.id; } }
  else { vv.pause(); $('#vImg').src = urlFor('f' + s.id, s.blob); }
  const d = new Date(s.created);
  const when = `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  $('#vMeta').textContent = isVid ? `Vídeo · ${fmtTime(s.duration || 0)} · ${when}` : s.roll === -2 ? `Cabine · tira ${s.frame} · ${when}` : s.roll === 0 ? `Revelada · ${when}` : `Rolo ${s.roll} · ${String(s.frame).padStart(2, '0')}/${ROLL_SIZE} · ${when}`;
}
$('#vClose').onclick = () => { $('#vVid').pause(); $('#viewer').hidden = true; };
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
  const files = list.map(s => {
    if (s.kind === 'video') {
      const ext = (s.mime || '').includes('webm') ? 'webm' : 'mp4';
      return new File([s.blob], `grao_video_${String(s.frame).padStart(2, '0')}.${ext}`, { type: s.mime || 'video/mp4' });
    }
    const tag = s.roll === -2 ? 'cabine' : s.roll === 0 ? 'revelada' : 'rolo' + s.roll;
    return new File([s.blob], `grao_${tag}_${String(s.frame).padStart(2, '0')}_${s.id}.jpg`, { type: 'image/jpeg' });
  });
  let ok = false;
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files }); ok = true; }
    catch (e) { if (e.name !== 'AbortError') toast('Não deu para abrir o compartilhamento'); }
  } else {
    ok = true;
    for (const f of files) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f); a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  }
  // marca como salvas (para o aviso de backup)
  if (ok) {
    for (const s of list) if (!s.saved) { s.saved = Date.now(); store.putShot(s).catch(() => {}); }
    if (!$('#gallery').hidden) renderGallery();
  }
  return ok;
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
  if (!await confirmBox(s.kind === 'video' ? 'Apagar este vídeo do app? Se ele não foi salvo na galeria, some para sempre.' : 'Apagar esta foto do app? Se ela não foi salva na galeria, some para sempre.')) return;
  $('#vVid').pause();
  await store.deleteShot(s.id);
  for (const k of ['t' + s.id, 'f' + s.id]) if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
  shots.splice(vIdx, 1);
  setThumb(shots[0] ? shots[0].thumb : null);
  renderGallery();
  if (!shots.length) { $('#viewer').hidden = true; return; }
  vIdx = Math.min(vIdx, shots.length - 1);
  renderViewer();
};

// ---------- vídeo ----------
let rec = null, recRenderer = null, micStream = null, recTimer = 0;
const recCanvas = $('#recCanvas');
const MAX_REC = 5 * 60;

async function setMode(m) {
  if (rec || boothBusy || counting || m === mode) return;
  mode = m;
  document.querySelectorAll('#mode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  $('#shutter').classList.toggle('video', m === 'video');
  $('#shutter').classList.toggle('booth', m === 'cabine');
  fitVF();
  if (m === 'cabine') toast('Cabine: 4 fotos seguidas, de 3 em 3 segundos, numa tira');
  if (m !== 'video') { stopMic(); return; }
  if (!window.MediaRecorder || !recCanvas.captureStream) { toast('Este aparelho não grava vídeo pelo navegador'); return; }
  if (!micStream && navigator.mediaDevices?.getUserMedia) {
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { micStream = null; toast('Sem microfone: o vídeo sai sem som'); }
    // no iPhone, pedir o microfone às vezes pausa a câmera: reativa
    if (source && source.kind === 'camera') {
      if (track && track.readyState === 'ended') await startCamera();
      else $('#video').play().catch(() => {});
    }
  }
  toast('Modo vídeo: toque no botão vermelho para gravar');
}
document.querySelectorAll('#mode button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.m)));

function pickMime() {
  const opts = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  for (const t of opts) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
  return '';
}
const fmtTime = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function grabRecThumb() {
  const r = rec;
  const k = 420 / Math.max(recCanvas.width, recCanvas.height);
  const t = document.createElement('canvas');
  t.width = Math.round(recCanvas.width * k); t.height = Math.round(recCanvas.height * k);
  t.getContext('2d').drawImage(recCanvas, 0, 0, t.width, t.height);
  toBlob(t, 'image/jpeg', 0.8).then(b => { r.thumb = b; t.width = t.height = 0; }).catch(() => {});
}

function toggleRec() { if (rec) stopRec(); else if (!recStarting) startRec(); }
let recStarting = false;
const micLive = () => micStream && micStream.getAudioTracks().some(t => t.readyState === 'live');
function stopMic() { if (micStream) micStream.getTracks().forEach(t => t.stop()); micStream = null; }

async function startRec() {
  if (!source || !source.ready()) return;
  if (!micLive() && navigator.mediaDevices?.getUserMedia) {
    recStarting = true;
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { micStream = null; }
    recStarting = false;
    if (source.kind === 'camera') {
      if (track && track.readyState === 'ended') await startCamera();
      else $('#video').play().catch(() => {});
    }
  }
  if (!window.MediaRecorder || !recCanvas.captureStream) { toast('Este aparelho não grava vídeo pelo navegador'); return; }
  const C = cam();
  const rot = motion.available ? motion.orientation : 0;
  // tamanho do vídeo: lado menor 1080, lado maior no máximo 1920
  let iw, ih;
  if (C.aspect >= 1) { ih = 1080; iw = 1080 * C.aspect; } else { iw = 1080; ih = 1080 / C.aspect; }
  const k = Math.min(1, 1920 / Math.max(iw, ih));
  iw = Math.round(iw * k / 2) * 2; ih = Math.round(ih * k / 2) * 2;
  const w = rot ? ih : iw, h = rot ? iw : ih;
  if (!recRenderer) recRenderer = new FilmRenderer(recCanvas);
  const crop = computeCrop(source.w(), source.h(), C.aspect, digital);
  recRenderer.render(source.el, crop.uv, fxLook(buildLook(film(), lens(), C, swComp(), wbGain())), w, h, 1, rot);
  const tracks = [...recCanvas.captureStream(30).getVideoTracks()];
  if (micStream) tracks.push(...micStream.getAudioTracks().filter(t => t.readyState === 'live'));
  const mime = pickMime();
  let mr;
  try {
    mr = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: 12e6 } : { videoBitsPerSecond: 12e6 });
  } catch (e) { console.error(e); toast('Não deu para começar a gravar'); return; }
  const r = { mr, chunks: [], start: performance.now(), rot, w, h, mime: mr.mimeType || mime || 'video/mp4', thumb: null, needThumb: true,
    camera: C.id, lens: lens().id, focal: S.focal, film: film().id };
  mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); };
  mr.onstop = () => finishRec(r);
  try { mr.start(1000); } catch (e) { console.error(e); toast('Não deu para começar a gravar'); return; }
  rec = r;
  if (!micLive()) toast('Gravando sem som (microfone indisponível)');
  $('#shutter').classList.add('recording');
  $('#rec').hidden = false; $('#recTime').textContent = '00:00';
  document.querySelectorAll('#mode button, .sel, #thumbBtn, #iphoneBtn, #importBtn').forEach(b => { b.disabled = true; });
  recTimer = setInterval(() => {
    const sec = (performance.now() - r.start) / 1000;
    $('#recTime').textContent = fmtTime(sec);
    if (sec >= MAX_REC) stopRec();
  }, 250);
}

function stopRec() {
  if (!rec) return;
  if (rec.mr.state !== 'inactive') rec.mr.stop();
}

async function finishRec(r) {
  clearInterval(recTimer);
  r.duration = (performance.now() - r.start) / 1000;
  rec = null;
  $('#shutter').classList.remove('recording');
  $('#rec').hidden = true;
  document.querySelectorAll('#mode button, .sel, #thumbBtn, #iphoneBtn, #importBtn').forEach(b => { b.disabled = false; });
  const type = r.mime.split(';')[0];
  const blob = new Blob(r.chunks, { type });
  if (!blob.size || r.duration < 0.5) { toast('Vídeo muito curto'); return; }
  try {
    await new Promise(res => setTimeout(res, 50));
    const thumb = r.thumb || await (async () => { const c = document.createElement('canvas'); c.width = 4; c.height = 4; return toBlob(c, 'image/jpeg', 0.5); })();
    const count = (await store.allShots()).filter(s => s.roll === -1).length;
    await store.addShot({ kind: 'video', blob, thumb, w: r.w, h: r.h, duration: r.duration, mime: type, created: Date.now(),
      camera: r.camera, lens: r.lens, focal: r.focal, film: r.film, roll: -1, frame: count + 1 });
    setThumb(thumb, true);
    toast(`Vídeo de ${fmtTime(r.duration)} salvo em Fotos`);
  } catch (e) { console.error(e); toast('Não deu para guardar o vídeo'); }
}



// ---------- flash e vazamento de luz ----------
let leakSpots = null;
const LEAK_COLORS = [[1.0, 0.42, 0.08], [1.0, 0.22, 0.1], [1.0, 0.7, 0.25], [0.95, 0.3, 0.45]];
// sorteia novas manchas (cada foto sai diferente)
function newLeak() {
  const r = Math.random, pick = () => LEAK_COLORS[Math.floor(r() * LEAK_COLORS.length)];
  const edge = () => { const side = r() < 0.5; return side ? [r() < 0.5 ? -0.06 : 1.06, 0.1 + r() * 0.8] : [0.1 + r() * 0.8, r() < 0.5 ? -0.06 : 1.06]; };
  const a = edge(), b = r() < 0.6 ? edge() : [a[0] + (r() - 0.5) * 0.3, a[1] + (r() - 0.5) * 0.3];
  leakSpots = [[a[0], a[1], 0.3 + r() * 0.35], [b[0], b[1], 0.15 + r() * 0.3], pick(), pick().map(v => v * 0.8)];
}
function fxLook(look, final) {
  if (S.flash) { look.flash = 1; look.contrast += 0.12; look.roll *= 0.6; }
  if (S.leaks && leakSpots) { look.leak = final ? 0.9 : 0.75; look.leakSpots = leakSpots; }
  return look;
}
// poeira e pequenos riscos, aleatórios
function addDust(c) {
  const g = c.getContext('2d'), W = c.width, H = c.height, k = Math.min(W, H) / 1000, r = Math.random;
  const n = 14 + Math.floor(r() * 22);
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.7 ? `rgba(255,255,255,${0.25 + r() * 0.45})` : `rgba(20,16,12,${0.3 + r() * 0.4})`;
    g.beginPath(); g.ellipse(r() * W, r() * H, (0.6 + r() * 2.2) * k, (0.6 + r() * 2.2) * k, r() * 3, 0, 6.3); g.fill();
  }
  const hairs = 1 + Math.floor(r() * 3);
  for (let i = 0; i < hairs; i++) {
    g.strokeStyle = `rgba(250,248,240,${0.2 + r() * 0.3})`; g.lineWidth = (0.6 + r()) * k;
    const x = r() * W, y = r() * H, len = (20 + r() * 60) * k;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * (r() - 0.5), y + len * r(), x + len * (r() - 0.5), y + len * r(), x + len * (r() - 0.5), y + len);
    g.stroke();
  }
  if (r() < 0.5) { // risco vertical fino, de filme arrastado
    const x = r() * W;
    g.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.15})`; g.lineWidth = 0.8 * k;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 20 * k, H); g.stroke();
  }
}
// lanterna do iPhone como flash, quando o navegador deixa
async function torch(on) {
  if (!S.flash || !track || !caps || !caps.torch || !source || source.kind !== 'camera') return;
  try {
    await track.applyConstraints({ advanced: [{ torch: on }] });
    if (on) await new Promise(r => setTimeout(r, 380)); // dá tempo da exposição se ajustar
  } catch { caps.torch = false; }
}

// ---------- ferramentas do visor: selfie, timer, flash, vazamento ----------
function applyTools() {
  $('#flipBtn').classList.toggle('on', mirrored());
  $('#timerBtn').classList.toggle('on', !!S.timer); $('#timerV').textContent = S.timer ? S.timer + 's' : '';
  $('#flashBtn').classList.toggle('on', S.flash);
  $('#leakBtn').classList.toggle('on', S.leaks);
}
$('#flipBtn').onclick = async () => {
  if (rec || boothBusy) return;
  S.facing = mirrored() ? 'environment' : 'user'; save(); applyTools();
  focusReset(true);
  await startCamera();
  toast(mirrored() ? 'Câmera da frente (selfie)' : 'Câmera de trás');
};
$('#timerBtn').onclick = () => { S.timer = S.timer === 0 ? 3 : S.timer === 3 ? 10 : 0; save(); applyTools(); toast(S.timer ? `Timer de ${S.timer} segundos` : 'Timer desligado'); };
$('#flashBtn').onclick = () => {
  S.flash = !S.flash; save(); applyTools();
  toast(S.flash ? (caps && caps.torch ? 'Flash ligado (usa a lanterna do iPhone)' : 'Flash ligado: visual de câmera descartável') : 'Flash desligado');
};
$('#leakBtn').onclick = () => { S.leaks = !S.leaks; save(); applyTools(); newLeak(); toast(S.leaks ? 'Vazamento de luz e poeira: cada foto sai diferente' : 'Vazamento de luz desligado'); };

// ---------- revelar fotos do iPhone / galeria ----------
let edRenderer = null;
const ED = { items: [], idx: 0, film: S.film, cam: S.camera, exp: 0, temp: 0, mix: 1, frame: 'branco', caption: '', prev: null, busy: false };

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

// molduras instantâneas recortam a foto no formato delas (quadrada, mini, larga)
function edCrop(w, h, C) {
  if (!C.instant) return { uv: [0, 0, 1, 1], ar: w / h };
  let a = C.aspect;
  if (C.aspect !== 1 && (C.aspect > 1) !== (w > h) && C.id !== 'larga' && C.id !== 'mini') a = 1 / a;
  let cw = w, ch = w / a;
  if (ch > h) { ch = h; cw = h * a; }
  return { uv: [(w - cw) / 2 / w, (h - ch) / 2 / h, cw / w, ch / h], ar: a, cw, ch };
}
function openEditor(files) {
  if (!files.length) return;
  ED.items = files.slice(0, 30).map(f => ({ file: f, date: new Date(f.lastModified || Date.now()) }));
  if (files.length > 30) toast('Máximo de 30 fotos por vez');
  ED.idx = 0; ED.film = S.film; ED.cam = S.camera; ED.exp = 0; ED.temp = 0; ED.mix = 1; ED.frame = S.frame; ED.caption = '';
  $('#edCaption').value = '';
  $('#edExp').value = 0; $('#edMix').value = 1; $('#edTemp').value = 0; $('#edTempV').textContent = '0'; $('#edExpV').textContent = '±0.0'; $('#edMixV').textContent = '100%';
  running = false;
  if (!edRenderer) edRenderer = new FilmRenderer($('#edCanvas'));
  $('#editor').hidden = false;
  buildEdStrips();
  loadEdItem();
}
function buildEdStrips() {
  $('#edFilms').innerHTML = FILMS.map(f => `<button data-f="${f.id}" class="${f.id === ED.film ? 'on' : ''}">${filmIcon(f)}<span>${f.name}</span></button>`).join('');
  $('#edCams').innerHTML = CAMERAS.map(c => `<button data-c="${c.id}" class="${c.id === ED.cam ? 'on' : ''}">${cameraIcon(c)}<span>${c.name}</span></button>`).join('');
  $('#edColors').innerHTML = colorDots(ED.frame, byId(CAMERAS, ED.cam));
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
  const look = buildLook(byId(FILMS, ED.film), { vig: 0 }, C, ED.exp, tempGain(ED.temp / 100));
  look.mix = mixOverride == null ? ED.mix : mixOverride;
  return look;
}
function drawEd(mixOverride) {
  if (!ED.prev) return;
  const C = byId(CAMERAS, ED.cam), b = C.border;
  const st = $('#edStage').getBoundingClientRect();
  const boxW = st.width - 32, boxH = st.height - 30;
  const crop = edCrop(ED.prev.width, ED.prev.height, C);
  const A = crop.ar;
  const iw0 = A >= 1 ? A : 1, ih0 = A >= 1 ? 1 : 1 / A;
  const W0 = iw0 + 2 * b.side, H0 = ih0 + b.top + b.bottom;
  const k = Math.min(boxW / W0, boxH / H0);
  const fr = $('#edFrame');
  fr.style.width = W0 * k + 'px'; fr.style.height = H0 * k + 'px';
  fr.style.padding = `${b.top * k}px ${b.side * k}px ${b.bottom * k}px`;
  const fc = byId(FRAME_COLORS, ED.frame);
  fr.style.background = fc.hex || b.color;
  const cap = $('#edCap');
  const shortPx = Math.min(iw0, ih0) * k, botPx = b.bottom * k;
  if (ED.caption.trim() && b.bottom >= 0.15) {
    cap.textContent = ED.caption.trim();
    cap.style.fontSize = fitCaption(ED.caption.trim(), Math.min(botPx * 0.34, shortPx * 0.075), iw0 * k * 0.94) + 'px';
    cap.style.height = botPx + 'px';
    cap.style.color = fc.dark ? 'rgba(240,236,225,.92)' : 'rgba(30,34,52,.88)';
    cap.hidden = false;
  } else cap.hidden = true;
  $('#edCapHint').hidden = b.bottom >= 0.15;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(iw0 * k * dpr), ph = Math.round(ih0 * k * dpr);
  edRenderer.render(ED.prev, crop.uv, edLook(mixOverride), pw, ph, 7);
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
$('#edColors').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ED.frame = b.dataset.color; buildEdStrips(); drawEd(); });
$('#edCaption').addEventListener('input', e => { ED.caption = e.target.value; drawEd(); });
$('#edExp').addEventListener('input', e => {
  ED.exp = +e.target.value;
  $('#edExpV').textContent = Math.abs(ED.exp) < 0.05 ? '±0.0' : (ED.exp > 0 ? '+' : '−') + Math.abs(ED.exp).toFixed(1);
  drawEd();
});
$('#edTemp').addEventListener('input', e => { ED.temp = +e.target.value; $('#edTempV').textContent = fmtTemp(ED.temp); drawEd(); });
$('#edAuto').addEventListener('click', e => {
  e.preventDefault();
  if (!ED.prev) return;
  const c = document.createElement('canvas'); c.width = 48; c.height = 48;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(ED.prev, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data; let r = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]); if (mx > 12 && mx < 248) { r += d[i]; b += d[i + 2]; n++; } }
  c.width = 0;
  if (!n) return;
  ED.temp = tempFromCast(r / n, b / n);
  $('#edTemp').value = ED.temp; $('#edTempV').textContent = fmtTemp(ED.temp); drawEd();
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
  reviveCamera();
}
// depois de usar a câmera do iPhone ou o seletor de fotos, a câmera do app pode ficar parada
function reviveCamera() {
  if (!source || source.kind !== 'camera' || !track) return;
  if (track.readyState === 'ended') startCamera();
  else $('#video').play().catch(() => {});
}
window.addEventListener('focus', reviveCamera);
$('#edCancel').onclick = () => { if (!ED.busy) closeEditor(); };
window.addEventListener('resize', () => { if (!$('#editor').hidden) drawEd(); });

$('#edReveal').onclick = async () => {
  if (ED.busy) return;
  ED.busy = true;
  const btn = $('#edReveal'), n = ED.items.length, C = byId(CAMERAS, ED.cam), F = byId(FILMS, ED.film);
  let lastId = null, ok = 0;
  const look = edLook(), frame = ED.frame, caption = ED.caption.trim(), items = ED.items.slice();
  $('#editor').classList.add('busy');
  const existing = (await store.allShots()).filter(s => s.roll === 0).length;
  for (let i = 0; i < n; i++) {
    btn.disabled = true;
    btn.textContent = n > 1 ? `Revelando ${i + 1}/${n}…` : 'Revelando…';
    await new Promise(r => setTimeout(r, 30));
    try {
      const it = items[i];
      const full = await rasterize(it.file, 12e6, 4096);
      if (!capRenderer) capRenderer = new FilmRenderer(document.createElement('canvas'));
      const cr = edCrop(full.width, full.height, C);
      const ow = Math.round(cr.cw || full.width), oh = Math.round(cr.ch || full.height);
      capRenderer.render(full, cr.uv, look, ow, oh, Math.random() * 50);
      const out = compose(capRenderer.canvas, C, 0, it.date, { frame, caption });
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
  $('#editor').classList.remove('busy');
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

// ---------- impressão (PDF no tamanho real) ----------
const PR = Object.assign({ paper: 'a4', orient: 'retrato', size: 'real', margin: 'normal', copies: 1, marks: true, cw: 10, ch: 15, pw: 3, ph: 5, fill: false },
  JSON.parse(localStorage.getItem('grao.print') || '{}'));
PR.items = []; PR.pdf = null;
const MARGINS = [{ id: 'nenhuma', name: 'Sem margem', m: 0, g: 0 }, { id: 'fina', name: 'Fina', m: 3, g: 2 }, { id: 'normal', name: 'Normal', m: 8, g: 4 }];
const savePR = () => { const { items, pdf, ...rest } = PR; localStorage.setItem('grao.print', JSON.stringify(rest)); };
const thumbImgs = new Map();
function thumbImg(sh) {
  if (!thumbImgs.has(sh.id)) thumbImgs.set(sh.id, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = urlFor('t' + sh.id, sh.thumb); }));
  return thumbImgs.get(sh.id);
}

function paperMM(orient = PR.orient) {
  let w, h;
  if (PR.paper === 'custom') { w = clamp(+PR.cw || 10, 3, 120) * 10; h = clamp(+PR.ch || 15, 3, 120) * 10; }
  else { const p = byId(PAPERS, PR.paper); w = p.w; h = p.h; }
  const portrait = orient === 'retrato';
  if ((w > h) === portrait && w !== h) [w, h] = [h, w];
  return { PW: w, PH: h };
}
function boxFor(sh) {
  let w, h;
  if (PR.size === 'real') { const p = sh.print || byId(CAMERAS, sh.camera).print || { w: 100, h: 150 }; w = p.w; h = p.h; }
  else if (PR.size === 'custom') { w = clamp(+PR.pw || 3, 1, 100) * 10; h = clamp(+PR.ph || 5, 1, 100) * 10; }
  else { const z = byId(PHOTO_SIZES, PR.size); w = z.w; h = z.h; }
  const land = sh.w > sh.h;
  if (w !== h && (w > h) !== land) [w, h] = [h, w];
  return { bw: w, bh: h };
}
// arruma as fotos em fileiras, enchendo cada folha antes de abrir outra
function packPages(list, AW, AH, gap) {
  const pages = [];
  const usedH = pg => pg.rows.reduce((t, r) => t + r.h, 0) + gap * Math.max(0, pg.rows.length - 1);
  const place = (pg, it) => {
    const row = pg.rows[pg.rows.length - 1];
    if (row && row.w + gap + it.bw <= AW + 0.01 && usedH(pg) - row.h + Math.max(row.h, it.bh) <= AH + 0.01) {
      row.items.push(it); row.w += gap + it.bw; row.h = Math.max(row.h, it.bh); return true;
    }
    if (!pg.rows.length || usedH(pg) + gap + it.bh <= AH + 0.01) { pg.rows.push({ items: [it], w: it.bw, h: it.bh }); return true; }
    return false;
  };
  for (const sh of list) {
    let bw, bh;
    if (PR.size === 'fill') { bw = AW; bh = AH; }
    else ({ bw, bh } = boxFor(sh));
    const k = Math.min(1, AW / bw, AH / bh);
    const it = { sh, bw: bw * k, bh: bh * k };
    if (!pages.some(pg => place(pg, it))) { const pg = { rows: [] }; pages.push(pg); place(pg, it); }
  }
  pages.forEach(pg => { pg.usedH = usedH(pg); });
  return pages;
}
// quantas fotos (iguais a esta) cabem numa folha
function capacity(sample, orient = PR.orient) {
  if (!sample) return 0;
  const { PW, PH } = paperMM(orient), M = byId(MARGINS, PR.margin);
  const pages = packPages(new Array(600).fill(sample), PW - 2 * M.m, PH - 2 * M.m, M.g);
  return pages[0].rows.reduce((t, r) => t + r.items.length, 0);
}
function printList() {
  const n = PR.items.length, list = [];
  if (PR.fill && n) {
    const cap = Math.max(1, capacity(PR.items[0]));
    const total = cap * Math.ceil(n / cap);
    for (let i = 0; i < total; i++) list.push(PR.items[i % n]);
  } else for (const sh of PR.items) for (let c = 0; c < PR.copies; c++) list.push(sh);
  return list;
}
function layoutPrint() {
  const { PW, PH } = paperMM();
  const M = byId(MARGINS, PR.margin), m = M.m, gap = M.g;
  const AW = PW - 2 * m, AH = PH - 2 * m;
  const pages = packPages(printList(), AW, AH, gap);
  const usedH = pg => pg.usedH;
  for (const pg of pages) {
    let y = m + (AH - usedH(pg)) / 2;
    pg.items = [];
    for (const r of pg.rows) {
      let x = m + (AW - r.w) / 2;
      for (const it of r.items) {
        // a foto entra inteira dentro da caixa (sem cortar a moldura)
        const ar = it.sh.w / it.sh.h;
        let w = it.bw, h = w / ar;
        if (h > it.bh) { h = it.bh; w = h * ar; }
        pg.items.push({ sh: it.sh, x: x + (it.bw - w) / 2, y: y + (r.h - it.bh) / 2 + (it.bh - h) / 2, w, h });
        x += it.bw + gap;
      }
      y += r.h + gap;
    }
  }
  return { PW, PH, pages, gap, m };
}
function drawPage(g, L, pg, ppm, getImg, imgs) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, L.PW * ppm, L.PH * ppm);
  if (PR.marks && (L.m > 0 || L.gap > 0)) {
    g.strokeStyle = '#9a9a9a'; g.lineWidth = Math.max(1, 0.15 * ppm);
    const off = 1 * ppm, len = 3 * ppm;
    g.beginPath();
    for (const it of pg.items) {
      const x0 = it.x * ppm, y0 = it.y * ppm, x1 = (it.x + it.w) * ppm, y1 = (it.y + it.h) * ppm;
      for (const [cx, cy, sx, sy] of [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]]) {
        g.moveTo(cx + sx * off, cy); g.lineTo(cx + sx * (off + len), cy);
        g.moveTo(cx, cy + sy * off); g.lineTo(cx, cy + sy * (off + len));
      }
    }
    g.stroke();
  }
  pg.items.forEach((it, i) => {
    const im = imgs[i];
    if (im) g.drawImage(im, it.x * ppm, it.y * ppm, it.w * ppm, it.h * ppm);
    else { g.fillStyle = '#ddd'; g.fillRect(it.x * ppm, it.y * ppm, it.w * ppm, it.h * ppm); }
  });
}

function chips(el, list, cur, label = x => x.name, sub = () => '') {
  el.innerHTML = list.map(x => `<button data-v="${x.id}" class="${x.id === cur ? 'on' : ''}"><span>${label(x)}</span>${sub(x) ? `<small>${sub(x)}</small>` : ''}</button>`).join('');
}
function sizeFits(z) {
  if (!z.w) return true;
  const { PW, PH } = paperMM(), m = byId(MARGINS, PR.margin).m;
  const a = PW - 2 * m + 0.01, b = PH - 2 * m + 0.01;
  return (z.w <= a && z.h <= b) || (z.h <= a && z.w <= b);
}
function renderPrintPanel() {
  chips($('#prPaper'), PAPERS, PR.paper, x => x.name, x => x.w ? '' : 'cm');
  $('#prCustom').hidden = PR.paper !== 'custom';
  chips($('#prOrient'), [{ id: 'retrato', name: 'Em pé' }, { id: 'paisagem', name: 'Deitada' }], PR.orient);
  const sizes = PHOTO_SIZES.filter(z => z.id === 'custom' || sizeFits(z));
  if (!sizes.find(z => z.id === PR.size)) PR.size = 'real';
  chips($('#prSize'), sizes, PR.size, x => x.name, x => x.id === 'real' ? 'da moldura' : '');
  $('#prPhotoCustom').hidden = PR.size !== 'custom';
  chips($('#prMargin'), MARGINS, PR.margin);
  $('#prFill').checked = PR.fill;
  $('#prCopiesRow').classList.toggle('off', PR.fill);
  $('#prCopies').textContent = PR.copies;
  $('#prMarks').checked = PR.marks;
  PR.pdf = null;
  $('#prMake').textContent = 'Gerar PDF';
  savePR();
  renderPrintPreview();
}
let prevToken = 0;
async function renderPrintPreview() {
  const token = ++prevToken;
  const L = layoutPrint();
  const box = $('#prPreview');
  const H = Math.max(120, box.clientHeight - 24);
  const ppm = Math.min(H / L.PH, (box.clientWidth - 60) / L.PW);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvases = [];
  for (const pg of L.pages) {
    const imgs = await Promise.all(pg.items.map(it => thumbImg(it.sh)));
    if (token !== prevToken) return;
    const c = document.createElement('canvas');
    c.width = Math.round(L.PW * ppm * dpr); c.height = Math.round(L.PH * ppm * dpr);
    c.style.width = L.PW * ppm + 'px'; c.style.height = L.PH * ppm + 'px';
    drawPage(c.getContext('2d'), L, pg, ppm * dpr, null, imgs);
    canvases.push(c);
  }
  box.innerHTML = '';
  canvases.forEach(c => box.appendChild(c));
  const per = L.pages.length ? Math.max(...L.pages.map(p => p.items.length)) : 0;
  const fmt = v => (v / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const total = L.pages.reduce((t, p) => t + p.items.length, 0);
  const s1 = PR.items[0];
  const cap = capacity(s1), other = capacity(s1, PR.orient === 'retrato' ? 'paisagem' : 'retrato');
  const bx = s1 ? boxFor(s1) : null;
  const sizeTxt = PR.size === 'fill' ? 'ocupando a folha' : bx ? `de ${fmt(bx.bw)} × ${fmt(bx.bh)} cm` : '';
  let fit = `Cabem <b>${cap} foto${cap > 1 ? 's' : ''}</b> ${sizeTxt} por folha`;
  if (other > cap) fit += ` · <button class="pr-flip" id="prFlip">folha ${PR.orient === 'retrato' ? 'deitada' : 'em pé'}: ${other} ›</button>`;
  $('#prFit').innerHTML = fit;
  const flip = $('#prFlip');
  if (flip) flip.onclick = () => { PR.orient = PR.orient === 'retrato' ? 'paisagem' : 'retrato'; renderPrintPanel(); };
  const free = PR.fill || PR.size === 'real' ? 0 : cap * L.pages.length - total;
  $('#prSummary').textContent = `Folha ${fmt(L.PW)} × ${fmt(L.PH)} cm · ${total} foto${total > 1 ? 's' : ''} em ${L.pages.length} folha${L.pages.length > 1 ? 's' : ''}` +
    (free > 0 ? ` · sobram ${free} espaço${free > 1 ? 's' : ''}` : '');
  $('#prFillHint').textContent = PR.fill
    ? `${PR.items.length} foto${PR.items.length > 1 ? 's' : ''} repetida${PR.items.length > 1 ? 's' : ''} até completar ${cap} por folha`
    : 'repete as fotos escolhidas até completar a folha, sem desperdício';
}

function openPrint(items) {
  PR.items = items; PR.pdf = null;
  $('#print').hidden = false;
  renderPrintPanel();
}
let pdfJob = 0;
$('#prBack').onclick = () => { pdfJob++; $('#print').classList.remove('busy'); $('#prMake').disabled = false; $('#print').hidden = true; };
const prPick = (sel, key) => $(sel).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; PR[key] = b.dataset.v; renderPrintPanel(); });
prPick('#prPaper', 'paper'); prPick('#prOrient', 'orient'); prPick('#prSize', 'size'); prPick('#prMargin', 'margin');
$('#prCw').value = PR.cw; $('#prCh').value = PR.ch;
for (const id of ['#prCw', '#prCh']) $(id).addEventListener('change', () => { PR.cw = +$('#prCw').value; PR.ch = +$('#prCh').value; renderPrintPanel(); });
$('#prMinus').onclick = () => { PR.copies = Math.max(1, PR.copies - 1); renderPrintPanel(); };
$('#prPlus').onclick = () => { PR.copies = Math.min(50, PR.copies + 1); renderPrintPanel(); };
$('#prMarks').onchange = e => { PR.marks = e.target.checked; renderPrintPanel(); };
$('#prFill').onchange = e => { PR.fill = e.target.checked; renderPrintPanel(); };
$('#prPw').value = PR.pw; $('#prPh').value = PR.ph;
for (const id of ['#prPw', '#prPh']) $(id).addEventListener('change', () => { PR.pw = +$('#prPw').value; PR.ph = +$('#prPh').value; renderPrintPanel(); });

// PDF mínimo: uma imagem JPEG por página, no tamanho exato do papel
function buildPdf(pages) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  push('%PDF-1.4\n'); push(new Uint8Array([37, 226, 227, 207, 211, 10]));
  const n = pages.length;
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(' ')}] >>`));
  pages.forEach((p, i) => {
    const pn = 3 + 3 * i, W = p.wPt.toFixed(2), H = p.hPt.toFixed(2);
    obj(pn, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${pn + 2} 0 R >> >> /Contents ${pn + 1} 0 R >>`));
    const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(pn + 1, () => { push(`<< /Length ${cs.length} >>\nstream\n`); push(cs); push('\nendstream'); });
    obj(pn + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.wPx} /Height ${p.hPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
      push(p.jpeg); push('\nendstream');
    });
  });
  const total = 3 + 3 * n, xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  push(x);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

$('#prMake').onclick = async () => {
  const btn = $('#prMake');
  if (PR.pdf) { // segundo toque: compartilhar / imprimir (precisa ser direto no toque)
    const f = PR.pdf;
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') toast('Não deu para abrir o compartilhamento'); }
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    return;
  }
  if (!PR.items.length) return;
  const job = ++pdfJob;
  btn.disabled = true;
  $('#print').classList.add('busy');
  try {
    const L = layoutPrint();
    const inch2 = (L.PW * L.PH) / 645.16;
    const dpi = Math.min(300, Math.floor(Math.sqrt(14e6 / inch2)));
    const ppm = dpi / 25.4;
    const out = [];
    for (let i = 0; i < L.pages.length; i++) {
      btn.textContent = `Montando folha ${i + 1}/${L.pages.length}…`;
      const pg = L.pages[i];
      const c = document.createElement('canvas');
      c.width = Math.round(L.PW * ppm); c.height = Math.round(L.PH * ppm);
      const g = c.getContext('2d');
      drawPage(g, L, pg, ppm, null, []);
      // uma foto por vez, para não estourar a memória do iPhone
      for (const it of pg.items) {
        try {
          const { im, url } = await loadImage(it.sh.blob);
          g.drawImage(im, it.x * ppm, it.y * ppm, it.w * ppm, it.h * ppm);
          URL.revokeObjectURL(url); im.src = '';
        } catch { /* fica o quadro cinza */ }
      }
      const jpeg = new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.93)).arrayBuffer());
      out.push({ jpeg, wPx: c.width, hPx: c.height, wPt: L.PW * 72 / 25.4, hPt: L.PH * 72 / 25.4 });
      c.width = c.height = 0;
    }
    if (job !== pdfJob) return;
    const name = PR.paper === 'custom' ? `${PR.cw}x${PR.ch}cm` : byId(PAPERS, PR.paper).name.replace('×', 'x');
    PR.pdf = new File([buildPdf(out)], `grao_impressao_${name}.pdf`, { type: 'application/pdf' });
    btn.textContent = 'Compartilhar / Imprimir PDF';
    toast(`PDF pronto (${dpi} dpi)`);
  } catch (e) {
    console.error(e);
    toast('Não deu para montar o PDF');
    btn.textContent = 'Gerar PDF';
  }
  btn.disabled = false;
  $('#print').classList.remove('busy');
};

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
  if (document.visibilityState !== 'visible' && rec) stopRec();
  if (document.visibilityState !== 'visible' && mode !== 'video') stopMic();
  if (document.visibilityState !== 'visible' || !source || source.kind !== 'camera') return;
  if (track && track.readyState === 'ended') startCamera();
  else $('#video').play().catch(() => {});
});

async function init() {
  try { renderer = new FilmRenderer($('#view')); }
  catch (e) { $('.intro-note').textContent = 'Este aparelho não suporta o motor gráfico (WebGL).'; $('#startBtn').hidden = true; return; }
  buildMeter(); updateComp(); updateSelectors(); updateCounter(false); applyToggles(); applyTools(); newLeak();

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (ios && !standalone) $('#installHint').hidden = false;

  try { await loadShots(); if (shots[0]) setThumb(shots[0].thumb); } catch { /* sem banco */ }

  $('#startBtn').onclick = () => start(true);
  if (localStorage.getItem('grao.started') && standalone) {
    start(false);
    const once = async () => {
      if (motion.available || await motion.requestPermission()) {
        document.removeEventListener('click', once); document.removeEventListener('touchend', once);
      }
    };
    document.addEventListener('click', once); document.addEventListener('touchend', once);
  }
  window.addEventListener('resize', () => { if (!$('#camera').hidden) fitVF(); });
  requestAnimationFrame(loop);

  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if ('serviceWorker' in navigator && !local && location.protocol === 'https:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // versão nova chegou: recarrega (só se não estiver gravando nem revelando)
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !rec && !busy && !ED.busy) location.reload(); });
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
init();
