// Assistente: lê o quadro (luz, tremida, assunto) e o giroscópio (nível)
// para dizer se é o momento e o enquadramento certos.

export class Motion {
  constructor() {
    this.available = false;
    this.roll = 0;        // graus; positivo = celular girado no sentido horário
    this.rollErr = 0;     // distância até ficar nivelado (retrato ou paisagem)
    this.orientation = 0; // 0 = em pé, 90 / -90 = deitado
    this.flat = false;    // apontando pro chão ou pro céu
    this._on = e => this._handle(e);
  }
  async requestPermission() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') return false;
      }
      window.removeEventListener('deviceorientation', this._on);
      window.addEventListener('deviceorientation', this._on);
      return true;
    } catch { return false; }
  }
  _handle(e) {
    if (e.beta == null || e.gamma == null) return;
    const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
    // vetor gravidade no referencial do aparelho
    const gx = Math.sin(g) * Math.cos(b), gy = -Math.sin(b), gz = -Math.cos(b) * Math.cos(g);
    this.available = true;
    this.flat = Math.abs(gz) > 0.85;
    const roll = Math.atan2(gx, -gy) * 180 / Math.PI;
    this.roll = this.roll * 0.6 + roll * 0.4;
    if (Math.abs(roll - this.roll) > 90) this.roll = roll; // evita salto em ±180
    const r = this.roll;
    const near = Math.round(r / 90) * 90;
    this.rollErr = r - near;
    this.orientation = Math.abs(r) < 45 ? 0 : (r >= 45 && r < 135 ? 90 : (r <= -45 && r > -135 ? -90 : 0));
  }
}

export class Analyzer {
  constructor() {
    this.c = document.createElement('canvas');
    this.ctx = this.c.getContext('2d', { willReadFrequently: true });
    this.prev = null;
    this.shake = 0;
    this.subj = null;
  }

  // luz medida num ponto (x,y de 0 a 1 dentro do quadro), em EV
  spot(x, y) {
    if (!this.L) return null;
    const cx = Math.round(x * (this.W - 1)), cy = Math.round(y * (this.H - 1));
    let s = 0, n = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const px = cx + dx, py = cy + dy;
      if (px < 0 || py < 0 || px >= this.W || py >= this.H) continue;
      s += Math.pow(this.L[py * this.W + px], 2.2); n++;
    }
    return n ? Math.log2(Math.max(s / n, 1e-4) / 0.18) : null;
  }

  analyze(el, crop, square) {
    const W = 40, H = Math.max(24, Math.round(40 * crop.h / crop.w));
    if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; this.prev = null; }
    try { this.ctx.drawImage(el, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H); } catch { return null; }
    const d = this.ctx.getImageData(0, 0, W, H).data;
    const N = W * H;
    const L = new Float32Array(N), S = new Float32Array(N);
    let cr = 0, cg = 0, cb = 0, cn = 0;
    let wsum = 0, lsum = 0, clip = 0, rS = 0, bS = 0, cSum = 0, cN = 0, eSum = 0, eN = 0, diff = 0, plain = 0;
    for (let y = 0, i = 0; y < H; y++) {
      for (let x = 0; x < W; x++, i++) {
        const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255;
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        L[i] = l; S[i] = mx - mn;
        const nx = x / (W - 1) - 0.5, ny = y / (H - 1) - 0.5;
        const dist2 = nx * nx + ny * ny;
        const w = 1 + 2 * Math.exp(-dist2 / 0.06);
        lsum += Math.pow(l, 2.2) * w; wsum += w;
        plain += l;
        if (mx > 0.97) clip++;
        else if (l > 0.05) { cr += r; cg += g; cb += b; cn++; }
        rS += r; bS += b;
        if (dist2 < 0.04) { cSum += l; cN++; } else if (dist2 > 0.12) { eSum += l; eN++; }
        if (this.prev) diff += Math.abs(l - this.prev[i]);
      }
    }
    const ev = Math.log2(Math.max(lsum / wsum, 1e-4) / 0.18);
    this.L = L; this.W = W; this.H = H;
    const meanL = plain / N;
    if (this.prev) {
      const s = diff / N * 255;
      this.shake = this.shake * 0.55 + s * 0.45;
    }
    this.prev = L;

    // mapa de saliência: contraste local de brilho e cor
    const blur = (A) => {
      const o = new Float32Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let s = 0, n = 0;
        for (let dy = -2; dy <= 2; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue;
          for (let dx = -2; dx <= 2; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; s += A[yy * W + xx]; n++; } }
        o[y * W + x] = s / n;
      }
      return o;
    };
    const bL = blur(L), bS2 = blur(S);
    const sal = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const edge = x < 2 || y < 2 || x >= W - 2 || y >= H - 2;
      sal[i] = edge ? 0 : Math.abs(L[i] - bL[i]) + 0.7 * Math.abs(S[i] - bS2[i]) + 0.12 * S[i];
    }
    const sorted = Array.from(sal).sort((a, b) => b - a);
    const thr = sorted[Math.floor(N * 0.1)] || 0;
    let sx = 0, sy = 0, sw = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = sal[y * W + x];
      if (v >= thr && v > 0.02) { const w = v * v; sx += x * w; sy += y * w; sw += w; }
    }
    let subject = null;
    if (sw > 0) {
      const cx = sx / sw / (W - 1), cy = sy / sw / (H - 1);
      let vx = 0, vy = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = sal[y * W + x];
        if (v >= thr && v > 0.02) { const w = v * v; vx += (x / (W - 1) - cx) ** 2 * w; vy += (y / (H - 1) - cy) ** 2 * w; }
      }
      const spread = Math.sqrt((vx + vy) / sw);
      if (spread < 0.2) {
        if (this.subj && Math.hypot(this.subj.x - cx, this.subj.y - cy) < 0.25) {
          this.subj = { x: this.subj.x * 0.7 + cx * 0.3, y: this.subj.y * 0.7 + cy * 0.3 };
        } else this.subj = { x: cx, y: cy };
        subject = this.subj;
      } else this.subj = null;
    } else this.subj = null;

    let target = null, aligned = false;
    if (subject) {
      const pts = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]];
      if (square) pts.push([0.5, 0.5]);
      let best = 9;
      for (const [px, py] of pts) {
        const dd = Math.hypot(px - subject.x, py - subject.y);
        if (dd < best) { best = dd; target = { x: px, y: py }; }
      }
      aligned = best < 0.07;
    }

    const center = cN ? cSum / cN : meanL, edgeL = eN ? eSum / eN : meanL;
    return {
      ev,
      clip: clip / N,
      shake: this.shake,
      steady: this.shake < 4.5,
      subject, target, aligned,
      golden: rS / Math.max(bS, 1e-3) > 1.28 && meanL > 0.22 && meanL < 0.75,
      backlit: edgeL - center > 0.22,
      dark: meanL < 0.12,
      cast: cn > 20 ? [cr / cn, cg / cn, cb / cn] : null,
    };
  }
}
