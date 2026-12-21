// Motor de filme: receitas de cor + shader WebGL usado no visor e na captura.

export const FILMS = [
  {
    id: 'ouro', name: 'Ouro 200', iso: 200,
    desc: 'Filme de consumo quente. Amarelos dourados, verdes puxando pro oliva, pele bonita. O filme do dia a dia ensolarado.',
    can: { body: '#f2b705', band: '#1a1a1a', text: '#1a1a1a' },
    look: { exposure: 0.12, wb: [1.08, 1.0, 0.86], contrast: 0.35, fade: 0.035, roll: 0.6, sat: 1.08, green: 0.12,
      shadow: [0.0, 0.008, 0.025], high: [0.035, 0.018, -0.02], bw: 0, grain: 0.07, grainSize: 1.4,
      hal: 0.25, halColor: [1.0, 0.38, 0.1], vig: 0.22 },
  },
  {
    id: 'cromo', name: 'Cromo 100', iso: 100,
    desc: 'Cromo de alta saturação. Céu azul profundo, vermelhos que explodem, contraste forte. Para paisagem e dia claro.',
    can: { body: '#ff5a1f', band: '#f4f4f4', text: '#ffffff' },
    look: { exposure: -0.05, wb: [1.0, 1.0, 1.04], contrast: 0.6, fade: 0.0, roll: 0.3, sat: 1.35, green: 0.0,
      shadow: [0.0, 0.0, 0.03], high: [0.01, 0.01, 0.0], bw: 0, grain: 0.04, grainSize: 1.0,
      hal: 0.1, halColor: [1.0, 0.3, 0.1], vig: 0.28 },
  },
  {
    id: 'retrato', name: 'Retrato 400', iso: 400,
    desc: 'Negativo profissional suave. Tons pastel, altas luzes que não estouram, pele macia. Ótimo para pessoas.',
    can: { body: '#2f6fd6', band: '#ffffff', text: '#ffffff' },
    look: { exposure: 0.28, wb: [1.03, 1.0, 0.97], contrast: 0.15, fade: 0.06, roll: 0.9, sat: 0.9, green: 0.04,
      shadow: [0.0, 0.014, 0.02], high: [0.03, 0.015, 0.0], bw: 0, grain: 0.08, grainSize: 1.6,
      hal: 0.15, halColor: [1.0, 0.4, 0.15], vig: 0.14 },
  },
  {
    id: 'cine', name: 'Cine 800T', iso: 800,
    desc: 'Filme de cinema balanceado para tungstênio. Noite azulada, halo vermelho em volta das luzes. Feito pra cidade à noite.',
    can: { body: '#2a2a2e', band: '#e0322b', text: '#e0322b' },
    look: { exposure: 0.1, wb: [0.88, 0.98, 1.15], contrast: 0.4, fade: 0.03, roll: 0.7, sat: 1.05, green: 0.0,
      shadow: [0.0, 0.02, 0.04], high: [0.03, 0.0, -0.01], bw: 0, grain: 0.11, grainSize: 1.8,
      hal: 0.7, halColor: [1.0, 0.18, 0.07], vig: 0.3 },
  },
  {
    id: 'ventania', name: 'Ventania 400', iso: 400,
    desc: 'Fim de tarde nublado, quase noite, céu cinza e vento. Escuro de propósito, cores apagadas, sombras frias e grão pesado. Clima melancólico.',
    can: { body: '#4a5560', band: '#c9d1d8', text: '#c9d1d8' },
    look: { exposure: -0.8, wb: [0.9, 0.97, 1.06], contrast: 0.35, fade: 0.06, roll: 1.8, sat: 0.4, green: -0.04,
      shadow: [-0.015, 0.014, 0.034], high: [-0.02, -0.005, 0.01], bw: 0, grain: 0.15, grainSize: 2.0,
      hal: 0.0, halColor: [1, 1, 1], vig: 0.55 },
  },
  {
    id: 'garoa', name: 'Garoa 250', iso: 250,
    desc: 'Escuro, mas com cor. Fim de tarde chuvoso: verdes profundos, sombras verde-azuladas, céu petróleo, nada estoura. Clima de mata molhada.',
    can: { body: '#1f3a36', band: '#7fb3a6', text: '#a9d6c9' },
    look: { exposure: -2.0, wb: [0.86, 1.0, 0.92], contrast: 0.3, fade: 0.025, ceil: 0.6, roll: 0.8, sat: 0.95, green: -0.3,
      shadow: [-0.012, 0.024, 0.016], high: [-0.03, 0.022, 0.004], bw: 0, grain: 0.1, grainSize: 1.8,
      hal: 0.0, halColor: [1, 1, 1], vig: 0.45 },
  },
  {
    id: 'instante', name: 'Instante 640', iso: 640,
    desc: 'Cor de foto instantânea recém-revelada: tons lavados, sombras verde-azuladas, altas luzes quentes e suaves.',
    can: { body: '#f4f1e8', band: '#2b2b2b', text: '#2b2b2b' },
    look: { exposure: 0.15, wb: [1.04, 1.0, 0.95], contrast: 0.2, fade: 0.08, roll: 1.4, sat: 0.85, green: 0.05,
      shadow: [-0.01, 0.03, 0.035], high: [0.05, 0.03, -0.01], bw: 0, grain: 0.05, grainSize: 1.2,
      hal: 0.15, halColor: [1.0, 0.5, 0.25], vig: 0.35 },
  },
  {
    id: 'gaveta', name: 'Gaveta 600', iso: 600,
    desc: 'Foto instantânea esquecida na gaveta por anos: desbotada, amarelada, contraste baixo. Memória antiga.',
    can: { body: '#e9d9a8', band: '#7a5a2e', text: '#7a5a2e' },
    look: { exposure: 0.3, wb: [1.08, 1.02, 0.82], contrast: 0.05, fade: 0.14, roll: 1.6, sat: 0.6, green: 0.15,
      shadow: [0.02, 0.03, 0.0], high: [0.06, 0.04, -0.03], bw: 0, grain: 0.07, grainSize: 1.4,
      hal: 0.1, halColor: [1.0, 0.5, 0.25], vig: 0.45 },
  },
  {
    id: 'prata', name: 'Prata 400', iso: 400,
    desc: 'Preto e branco clássico. Grão aparente, pretos densos, contraste de rua. Para luz dura e sombras marcadas.',
    can: { body: '#d9d9d9', band: '#111111', text: '#111111' },
    look: { exposure: 0.0, wb: [1, 1, 1], contrast: 0.55, fade: 0.03, roll: 0.5, sat: 1.0, green: 0.0,
      shadow: [0, 0, 0], high: [0, 0, 0], bw: 1, bwMix: [0.32, 0.58, 0.1], grain: 0.12, grainSize: 1.7,
      hal: 0.0, halColor: [1, 1, 1], vig: 0.3 },
  },
  {
    id: 'verao', name: 'Verão 160', iso: 160,
    desc: 'Rolo vencido esquecido na gaveta. Desbotado, sombras esverdeadas, quente e nostálgico.',
    can: { body: '#14a39a', band: '#ff8a3d', text: '#ffffff' },
    look: { exposure: 0.25, wb: [1.05, 1.02, 0.9], contrast: 0.1, fade: 0.1, roll: 0.8, sat: 0.85, green: 0.2,
      shadow: [0.02, 0.03, 0.0], high: [0.05, 0.02, -0.03], bw: 0, grain: 0.1, grainSize: 1.6,
      hal: 0.2, halColor: [1.0, 0.45, 0.15], vig: 0.35 },
  },
];

// Junta filme + lente + câmera + compensação numa receita final para o shader.
export function buildLook(film, lens, camera, comp, wbGain = [1, 1, 1]) {
  const f = film.look;
  const m = camera.mods || {};
  return {
    exposure: f.exposure + comp,
    wb: f.wb.map((v, i) => v * wbGain[i]),
    contrast: f.contrast + (m.contrast || 0),
    fade: f.fade + (m.fade || 0),
    roll: f.roll,
    sat: f.sat + (m.sat || 0),
    green: f.green,
    ceil: f.ceil == null ? 1 : f.ceil,
    shadow: f.shadow,
    high: f.high,
    bw: f.bw,
    bwMix: f.bwMix || [0.3, 0.59, 0.11],
    grain: f.grain,
    grainSize: f.grainSize,
    hal: f.hal,
    halColor: f.halColor,
    vig: f.vig + (lens.vig || 0) + (m.vig || 0),
    soft: (lens.soft || 0) + (m.soft || 0),
    mix: 1,
  };
}

const VS = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FS = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec4 u_crop;
uniform vec2 u_out;
uniform float u_seed;
uniform float u_exposure;
uniform vec3 u_wb;
uniform float u_contrast;
uniform float u_fade;
uniform float u_ceil;
uniform float u_roll;
uniform float u_sat;
uniform float u_green;
uniform vec3 u_shadow;
uniform vec3 u_high;
uniform float u_bw;
uniform vec3 u_bwMix;
uniform float u_grain;
uniform float u_grainSize;
uniform float u_hal;
uniform vec3 u_halColor;
uniform float u_vig;
uniform float u_soft;
uniform float u_mix;
uniform float u_rot;
uniform float u_flash;
uniform float u_leak;
uniform vec3 u_leakA;
uniform vec3 u_leakB;
uniform vec3 u_leakColA;
uniform vec3 u_leakColB;

float hash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec3 samp(vec2 uv){ return texture2D(u_tex, u_crop.xy + clamp(uv, 0.0, 1.0) * u_crop.zw).rgb; }

void main(){
  vec2 uv = v_uv;
  if (u_rot > 0.5) uv = vec2(v_uv.y, 1.0 - v_uv.x);
  else if (u_rot < -0.5) uv = vec2(1.0 - v_uv.y, v_uv.x);
  float shortSide = min(u_out.x, u_out.y);
  vec2 unit = vec2(shortSide / u_out.x, shortSide / u_out.y);
  vec3 c = samp(uv);
  vec3 c0 = c;

  if (abs(u_soft) > 0.001) { // positivo = suaviza, negativo = dá nitidez
    vec2 o = unit * 0.0016;
    vec3 b = (samp(uv + vec2(o.x, 0.0)) + samp(uv - vec2(o.x, 0.0)) + samp(uv + vec2(0.0, o.y)) + samp(uv - vec2(0.0, o.y))) * 0.25;
    c = mix(c, b, u_soft);
  }

  vec3 lin = pow(c, vec3(2.2));

  if (u_hal > 0.0) {
    vec3 h = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5236 + 0.26;
      vec2 d = vec2(cos(a), sin(a));
      vec3 s1 = pow(samp(uv + d * unit * 0.007), vec3(2.2));
      vec3 s2 = pow(samp(uv + d * unit * 0.018), vec3(2.2));
      h += max(s1 - 0.55, 0.0) + 0.6 * max(s2 - 0.55, 0.0);
    }
    float hl = dot(h, vec3(0.3, 0.5, 0.2)) / 12.0;
    lin += u_halColor * hl * u_hal * 1.6;
  }

  lin *= exp2(u_exposure);
  lin *= u_wb;
  if (u_flash > 0.0) { // flash de descartável: assunto estourado de luz, fundo caindo no escuro, luz fria
    vec2 fp = (uv - 0.5) * u_out / shortSide;
    float fr = length(fp) / length(0.5 * u_out / shortSide);
    float fall = 1.0 - smoothstep(0.05, 1.0, fr);
    lin *= mix(1.0, 0.3 + 2.3 * fall * fall, u_flash);
    lin *= mix(vec3(1.0), vec3(0.95, 1.0, 1.08), u_flash);
  }
  lin = lin * (1.0 + u_roll) / (1.0 + lin * u_roll);

  vec2 p = (uv - 0.5) * u_out / shortSide;
  float r = length(p) / length(0.5 * u_out / shortSide);
  lin *= 1.0 - u_vig * smoothstep(0.35, 1.05, r);

  vec3 g = pow(clamp(lin, 0.0, 1.0), vec3(1.0 / 2.2));
  vec3 s = g * g * (3.0 - 2.0 * g);
  g = mix(g, s, u_contrast);

  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g = mix(vec3(l), g, u_sat);

  float gr = clamp(g.g - max(g.r, g.b), 0.0, 1.0);
  g.r += gr * u_green;
  g.b -= gr * u_green * 0.4;

  l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g += u_shadow * (1.0 - smoothstep(0.05, 0.55, l)) + u_high * smoothstep(0.45, 1.0, l);

  float bw = dot(g, u_bwMix);
  g = mix(g, vec3(bw), u_bw);

  g = u_fade + g * (1.0 - u_fade * 1.4);
  g *= u_ceil; // teto das altas luzes (filmes escuros: nada chega ao branco)
  if (u_leak > 0.0) { // vazamento de luz: manchas quentes vindas da borda
    vec2 lp = uv * u_out / shortSide;
    float da = length(lp - u_leakA.xy * u_out / shortSide) / u_leakA.z;
    float db = length(lp - u_leakB.xy * u_out / shortSide) / u_leakB.z;
    vec3 lk = (u_leakColA * exp(-da * da) + u_leakColB * exp(-db * db)) * u_leak;
    g = 1.0 - (1.0 - g) * (1.0 - clamp(lk, 0.0, 1.0));
  }

  float gs = max(u_grainSize * shortSide / 1000.0, 0.75);
  vec2 gp = uv * u_out / gs + u_seed * 37.0;
  float n = (vnoise(gp) + vnoise(gp * 1.93 + 11.3)) * 0.5 - 0.5;
  float w = 0.35 + 2.4 * l * (1.0 - l);
  g += n * u_grain * w * 2.0;

  gl_FragColor = vec4(mix(c0, clamp(g, 0.0, 1.0), u_mix), 1.0);
}`;

const UNIFORMS = ['u_tex', 'u_crop', 'u_out', 'u_seed', 'u_exposure', 'u_wb', 'u_contrast', 'u_fade', 'u_roll',
  'u_sat', 'u_green', 'u_shadow', 'u_high', 'u_bw', 'u_bwMix', 'u_grain', 'u_grainSize', 'u_hal', 'u_halColor',
  'u_vig', 'u_soft', 'u_mix', 'u_rot', 'u_ceil', 'u_flash', 'u_leak', 'u_leakA', 'u_leakB', 'u_leakColA', 'u_leakColB'];

export class FilmRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL indisponível');
    this.gl = gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of UNIFORMS) this.u[n] = gl.getUniformLocation(prog, n);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.uniform1i(this.u.u_tex, 0);
  }

  // cropUV = [x, y, w, h] em coordenadas 0..1 da fonte
  // rot: 0, 90 ou -90 (gira a imagem para vídeos gravados com o celular deitado)
  render(sourceEl, cropUV, look, outW, outH, seed, rot = 0) {
    const gl = this.gl, u = this.u, c = this.canvas;
    if (c.width !== outW || c.height !== outH) { c.width = outW; c.height = outH; }
    gl.viewport(0, 0, outW, outH);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, sourceEl);
    gl.uniform4f(u.u_crop, cropUV[0], cropUV[1], cropUV[2], cropUV[3]);
    if (rot) gl.uniform2f(u.u_out, outH, outW); else gl.uniform2f(u.u_out, outW, outH);
    gl.uniform1f(u.u_rot, rot > 0 ? 1 : rot < 0 ? -1 : 0);
    gl.uniform1f(u.u_seed, seed);
    gl.uniform1f(u.u_exposure, look.exposure);
    gl.uniform3fv(u.u_wb, look.wb);
    gl.uniform1f(u.u_contrast, look.contrast);
    gl.uniform1f(u.u_fade, look.fade);
    gl.uniform1f(u.u_ceil, look.ceil == null ? 1 : look.ceil);
    gl.uniform1f(u.u_flash, look.flash || 0);
    gl.uniform1f(u.u_leak, look.leak || 0);
    const L = look.leakSpots || [[0, 0, 1], [0, 0, 1], [0, 0, 0], [0, 0, 0]];
    gl.uniform3fv(u.u_leakA, L[0]); gl.uniform3fv(u.u_leakB, L[1]);
    gl.uniform3fv(u.u_leakColA, L[2]); gl.uniform3fv(u.u_leakColB, L[3]);
    gl.uniform1f(u.u_roll, look.roll);
    gl.uniform1f(u.u_sat, look.sat);
    gl.uniform1f(u.u_green, look.green);
    gl.uniform3fv(u.u_shadow, look.shadow);
    gl.uniform3fv(u.u_high, look.high);
    gl.uniform1f(u.u_bw, look.bw);
    gl.uniform3fv(u.u_bwMix, look.bwMix);
    gl.uniform1f(u.u_grain, look.grain);
    gl.uniform1f(u.u_grainSize, look.grainSize);
    gl.uniform1f(u.u_hal, look.hal);
    gl.uniform3fv(u.u_halColor, look.halColor);
    gl.uniform1f(u.u_vig, look.vig);
    gl.uniform1f(u.u_soft, look.soft);
    gl.uniform1f(u.u_mix, look.mix == null ? 1 : look.mix);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
