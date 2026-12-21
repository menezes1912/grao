// Câmeras, lentes e os desenhos (SVG) de cada equipamento.

export const BASE_FOCAL = 26; // equivalente da câmera principal do iPhone

let uid = 0;
const id = p => `${p}${++uid}`;

export const CAMERAS = [
  {
    id: 'slr', name: 'Pro SLR', aspect: 2 / 3,
    desc: 'Reflex 35mm clássica. Formato 3:2 e borda branca fina de revelação. A câmera para tudo.',
    border: { side: 0.035, top: 0.035, bottom: 0.035, color: '#f7f5f0' },
    mods: {}, print: { w: 100, h: 150 },
  },
  {
    id: 'compacta', name: 'Compacta', aspect: 2 / 3,
    desc: 'Point-and-shoot dos anos 90. Data laranja impressa no canto, cantos mais escuros e um toque menos nítido.',
    border: { side: 0.03, top: 0.03, bottom: 0.03, color: '#f7f5f0' },
    mods: { vig: 0.15, soft: 0.35, contrast: 0.05 }, date: true, print: { w: 100, h: 150 },
  },
  {
    id: 'medio', name: 'Médio Formato', aspect: 1,
    desc: 'Negativo 6×6 quadrado com borda larga. Composição centrada, ritmo lento, muito detalhe.',
    border: { side: 0.06, top: 0.06, bottom: 0.06, color: '#f4f2ec' },
    mods: { contrast: -0.05 }, print: { w: 90, h: 90 },
  },
  {
    id: 'instantanea', name: 'Instantânea', aspect: 1, instant: true,
    desc: 'Foto instantânea clássica: imagem quadrada e a borda grossa embaixo, no tamanho real 8,8 × 10,7 cm. Cabe legenda escrita à mão.',
    border: { side: 0.057, top: 0.0886, bottom: 0.266, color: '#f6f4ef' },
    mods: { fade: 0.05, contrast: -0.1, sat: -0.06, vig: 0.08, soft: 0.2 }, print: { w: 88, h: 107 },
  },
  {
    id: 'mini', name: 'Instantânea Mini', aspect: 0.742, instant: true, body: '#bfe0e6',
    desc: 'Formato mini, vertical e estreito, tamanho de carteira: 5,4 × 8,6 cm. Ótimo para pessoas e para colar em mural.',
    border: { side: 0.087, top: 0.141, bottom: 0.38, color: '#f6f4ef' },
    mods: { fade: 0.04, contrast: -0.08, sat: -0.04, vig: 0.1, soft: 0.25 }, print: { w: 54, h: 86 },
  },
  {
    id: 'larga', name: 'Instantânea Larga', aspect: 1.597, instant: true, body: '#3a3a3c',
    desc: 'Formato largo, deitado, para paisagem e grupo: 10,8 × 8,6 cm.',
    border: { side: 0.0726, top: 0.113, bottom: 0.274, color: '#f6f4ef' },
    mods: { fade: 0.04, contrast: -0.08, sat: -0.04, vig: 0.08, soft: 0.2 }, print: { w: 108, h: 86 },
  },
];

export const LENSES = [
  { id: 'p28', name: '28mm f2.8', min: 28, max: 28, def: 28, vig: 0.1,
    desc: 'Grande-angular fixa. Rua, arquitetura, viagem — cabe tudo no quadro.' },
  { id: 'p50', name: '50mm f1.8', min: 50, max: 50, def: 50, vig: 0.05,
    desc: 'A "normal". Enxerga parecido com o olho. Retrato e cotidiano.' },
  { id: 'z2885', name: '28-85mm f3.5', min: 28, max: 85, def: 35, vig: 0.08,
    desc: 'Zoom versátil do aberto ao retrato. Arraste a régua do visor ou faça pinça para zoom.' },
  { id: 'z3570', name: '35-70mm f3.5', min: 35, max: 70, def: 50, vig: 0.06,
    desc: 'Zoom compacto e leve. O meio-termo que deixa o quadro mais limpo que o do celular.' },
  { id: 'z70210', name: '70-210mm f4', min: 70, max: 210, def: 100, vig: 0.04, soft: 0.15,
    desc: 'Tele. Comprime a distância e isola o assunto. Nos extremos é zoom digital: segure firme.' },
];

// ---------- desenhos ----------

function cameraSVG(cam) {
  const b = id('b'), g = id('g');
  const defs = `<defs>
    <linearGradient id="${b}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3b3d"/><stop offset="1" stop-color="#111"/></linearGradient>
    <radialGradient id="${g}" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#6e7fa6"/><stop offset=".45" stop-color="#1b2232"/><stop offset="1" stop-color="#04050a"/></radialGradient>
  </defs>`;
  const glass = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${g})"/>
    <circle cx="${cx - r * 0.35}" cy="${cy - r * 0.35}" r="${r * 0.22}" fill="#fff" opacity=".28"/>`;
  if (cam.id === 'slr') return `<svg viewBox="0 0 120 84">${defs}
    <path d="M42 16 L50 4 H70 L78 16 Z" fill="#232325"/>
    <rect x="9" y="7" width="18" height="9" rx="2" fill="#2c2c2e"/><rect x="93" y="8" width="16" height="8" rx="2" fill="#2c2c2e"/>
    <rect x="5" y="15" width="110" height="60" rx="9" fill="url(#${b})"/>
    <rect x="5" y="32" width="110" height="34" fill="#000" opacity=".25"/>
    <circle cx="60" cy="47" r="25" fill="#0d0d0e" stroke="#e8892b" stroke-width="2.2"/>
    <circle cx="60" cy="47" r="20" fill="#18181a"/>${glass(60, 47, 15)}</svg>`;
  if (cam.id === 'compacta') return `<svg viewBox="0 0 120 84">${defs}
    <rect x="6" y="18" width="108" height="54" rx="14" fill="#cfd0d2"/>
    <rect x="6" y="18" width="108" height="54" rx="14" fill="url(#${b})" opacity=".35"/>
    <rect x="16" y="25" width="22" height="12" rx="3" fill="#f4f1e6" stroke="#999" stroke-width="1"/>
    <rect x="86" y="25" width="16" height="10" rx="2" fill="#20232b"/>
    <circle cx="70" cy="50" r="18" fill="#2a2a2c"/>${glass(70, 50, 12)}
    <rect x="22" y="12" width="14" height="7" rx="2" fill="#e8892b"/></svg>`;
  if (cam.id === 'medio') return `<svg viewBox="0 0 120 84">${defs}
    <rect x="22" y="6" width="76" height="16" rx="3" fill="#29292b"/>
    <rect x="18" y="18" width="84" height="62" rx="7" fill="url(#${b})"/>
    <rect x="12" y="30" width="8" height="20" rx="2" fill="#bbb"/>
    <circle cx="60" cy="51" r="25" fill="#0d0d0e" stroke="#bfbfbf" stroke-width="2"/>${glass(60, 51, 17)}</svg>`;
  const body = cam.body || '#ece8dd';
  return `<svg viewBox="0 0 120 84">${defs}
    <rect x="8" y="10" width="104" height="66" rx="12" fill="${body}"/>
    <rect x="8" y="58" width="104" height="18" rx="0" fill="#000" opacity=".12"/>
    <rect x="8" y="30" width="104" height="6" fill="#e8892b"/>
    <rect x="22" y="64" width="76" height="4" rx="2" fill="#3a3a3a"/>
    <rect x="86" y="16" width="16" height="10" rx="2" fill="#20232b"/>
    <circle cx="56" cy="38" r="19" fill="#1b1b1c"/>${glass(56, 38, 13)}</svg>`;
}

function lensSVG(lens) {
  const len = lens.max >= 200 ? 92 : lens.max >= 80 ? 70 : lens.max > lens.min ? 58 : lens.min >= 50 ? 40 : 34;
  const dia = lens.max >= 200 ? 50 : lens.max >= 80 ? 56 : 52;
  const x0 = 60 - len / 2, y0 = 42 - dia / 2;
  const b = id('lb'), g = id('lg');
  let rings = '';
  const n = Math.max(2, Math.round(len / 14));
  for (let i = 0; i < n; i++) {
    const x = x0 + 8 + i * ((len - 20) / n);
    rings += `<rect x="${x}" y="${y0 + 3}" width="${(len - 20) / n * 0.55}" height="${dia - 6}" fill="#000" opacity=".35"/>`;
  }
  return `<svg viewBox="0 0 120 84"><defs>
    <linearGradient id="${b}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4a4c"/><stop offset=".5" stop-color="#1c1c1d"/><stop offset="1" stop-color="#0a0a0a"/></linearGradient>
    <radialGradient id="${g}" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#7d8db5"/><stop offset=".5" stop-color="#1b2233"/><stop offset="1" stop-color="#050609"/></radialGradient></defs>
    <rect x="${x0}" y="${y0}" width="${len}" height="${dia}" rx="4" fill="url(#${b})"/>${rings}
    <rect x="${x0 + len - 8}" y="${y0 + 4}" width="10" height="${dia - 8}" rx="2" fill="#c9c9c9"/>
    <rect x="${x0 + 10}" y="${y0 + dia / 2 - 1}" width="${len - 22}" height="1.6" fill="#e8892b" opacity=".85"/>
    <ellipse cx="${x0}" cy="42" rx="9" ry="${dia / 2}" fill="#101011"/>
    <ellipse cx="${x0}" cy="42" rx="6.5" ry="${dia / 2 - 6}" fill="url(#${g})"/>
    <ellipse cx="${x0 - 2}" cy="${42 - dia / 6}" rx="2" ry="${dia / 12}" fill="#fff" opacity=".3"/></svg>`;
}

function filmSVG(film) {
  const c = film.can, s = id('fs');
  return `<svg viewBox="0 0 120 84"><defs>
    <linearGradient id="${s}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".35" stop-color="#fff" stop-opacity=".18"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient></defs>
    <rect x="53" y="2" width="14" height="8" rx="2" fill="#2b2b2b"/>
    <rect x="40" y="8" width="40" height="7" rx="2" fill="#3a3a3a"/>
    <rect x="40" y="70" width="40" height="7" rx="2" fill="#3a3a3a"/>
    <rect x="80" y="26" width="16" height="34" rx="1" fill="#6b4a2e"/>
    <rect x="80" y="26" width="16" height="34" rx="1" fill="#000" opacity=".25"/>
    <rect x="42" y="14" width="36" height="57" fill="${c.body}"/>
    <rect x="42" y="30" width="36" height="13" fill="${c.band}"/>
    <text x="60" y="40" text-anchor="middle" font-size="9" font-weight="800" font-family="-apple-system,Helvetica,sans-serif" fill="${c.body === c.band ? '#fff' : c.body}">${film.iso}</text>
    <text x="60" y="60" text-anchor="middle" font-size="6.5" font-weight="700" font-family="-apple-system,Helvetica,sans-serif" fill="${c.text}" opacity=".85">ISO</text>
    <rect x="42" y="14" width="36" height="57" fill="url(#${s})"/></svg>`;
}

export const cameraIcon = cameraSVG;
export const lensIcon = lensSVG;
export const filmIcon = filmSVG;

export function phoneIcon() {
  return `<svg viewBox="0 0 120 84"><rect x="42" y="4" width="36" height="76" rx="8" fill="#2a2a2c" stroke="#8a8a8e" stroke-width="2"/>
    <rect x="46" y="10" width="28" height="64" rx="4" fill="#1b2232"/><rect x="54" y="6" width="12" height="3" rx="1.5" fill="#000"/>
    <circle cx="60" cy="42" r="8" fill="none" stroke="#e8892b" stroke-width="2"/></svg>`;
}

// Cores de moldura (null = a cor padrão da câmera)
export const FRAME_COLORS = [
  { id: 'branco', name: 'Branco', hex: null },
  { id: 'creme', name: 'Creme', hex: '#efe5cf' },
  { id: 'preto', name: 'Preto', hex: '#161616', dark: true },
  { id: 'rosa', name: 'Rosa', hex: '#f2c9d1' },
  { id: 'azul', name: 'Azul', hex: '#c3d6ea' },
  { id: 'verde', name: 'Verde', hex: '#cfe2c8' },
  { id: 'amarelo', name: 'Amarelo', hex: '#f4e2a2' },
];

// Papéis e tamanhos de foto, em milímetros (retrato)
export const PAPERS = [
  { id: '10x15', name: '10×15', w: 100, h: 150 },
  { id: '13x18', name: '13×18', w: 130, h: 180 },
  { id: '15x21', name: '15×21', w: 150, h: 210 },
  { id: '20x25', name: '20×25', w: 200, h: 250 },
  { id: '20x30', name: '20×30', w: 200, h: 300 },
  { id: '30x40', name: '30×40', w: 300, h: 400 },
  { id: 'a6', name: 'A6', w: 105, h: 148 },
  { id: 'a5', name: 'A5', w: 148, h: 210 },
  { id: 'a4', name: 'A4', w: 210, h: 297 },
  { id: 'a3', name: 'A3', w: 297, h: 420 },
  { id: 'carta', name: 'Carta', w: 215.9, h: 279.4 },
  { id: 'custom', name: 'Personalizado' },
];
export const PHOTO_SIZES = [
  { id: 'real', name: 'Tamanho real' },
  { id: '3x4', name: '3×4', w: 30, h: 40 },
  { id: '3x5', name: '3×5', w: 30, h: 50 },
  { id: '4x5', name: '4×5', w: 40, h: 50 },
  { id: '5x5', name: '5×5', w: 50, h: 50 },
  { id: '5x7', name: '5×7', w: 50, h: 70 },
  { id: '6x9', name: '6×9', w: 60, h: 90 },
  { id: '7x10', name: '7×10', w: 70, h: 100 },
  { id: '9x13', name: '9×13', w: 90, h: 130 },
  { id: '10x10', name: '10×10', w: 100, h: 100 },
  { id: '10x15', name: '10×15', w: 100, h: 150 },
  { id: '13x18', name: '13×18', w: 130, h: 180 },
  { id: '15x21', name: '15×21', w: 150, h: 210 },
  { id: '20x25', name: '20×25', w: 200, h: 250 },
  { id: '20x30', name: '20×30', w: 200, h: 300 },
  { id: 'custom', name: 'Personalizado' },
  { id: 'fill', name: 'Ocupar a folha' },
];
