// Voz <-> relieve. Sin dependencias: funciona igual en el navegador y en Node.
// Una muestra de audio = un vértice de la cresta de una espiral. Su distancia al centro es la onda.
export const SR = 8000, SECONDS = 8, N = SR * SECONDS;
export const PER = 1000, TURNS = N / PER;
export const R = 40;                 // radio en mm
export const AMP = 0.02;             // la voz sube y baja hasta 0,8 mm
const LAT0 = 62 * Math.PI / 180, PITCH = 2 * LAT0 / TURNS, TAU = Math.PI * 2;
const VALLEY = 1 - AMP * 1.15;
const CAP = 10, TOP = 1.238;         // anillos de cada casquete; altura de la argolla en radios

export function buildBall(samples) {
  const nv = N - PER, loop = PER + 2, seg = 48;
  const count = N + nv + 2 * (loop * (CAP - 1) + 1) + seg * 2 + 1 + 32 * 12;
  const pos = new Float32Array(count * 3), kk = new Float32Array(count), idx = [];
  let c = 0;
  const put = (lat, th, r, k) => {
    const q = r * Math.cos(lat);
    pos[c * 3] = q * Math.cos(th); pos[c * 3 + 1] = q * Math.sin(th); pos[c * 3 + 2] = r * Math.sin(lat);
    kk[c] = k; return c++;
  };
  const xyz = (x, y, z, k) => { pos.set([x, y, z], c * 3); kk[c] = k; return c++; };
  const latOf = k => LAT0 - PITCH * k / PER, thOf = k => (k % PER) / PER * TAU;

  for (let k = 0; k < N; k++) {
    const s = Math.max(-1, Math.min(1, samples[k] || 0));
    put(latOf(k), thOf(k), R * (1 + AMP * s), k);
  }
  for (let k = 0; k < nv; k++) put(latOf(k) - PITCH / 2, thOf(k), R * VALLEY, k + PER / 2);
  const V = k => N + k;
  for (let k = 0; k < nv - 1; k++) {
    idx.push(k, V(k), k + 1, k + 1, V(k), V(k + 1));
    idx.push(V(k), k + PER, V(k + 1), V(k + 1), k + PER, k + PER + 1);
  }
  // La última columna del surco se cierra con los casquetes.
  const cap = (ring, sign) => {
    let prev = ring;
    const base = ring.map(i => {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], r = Math.hypot(x, y, z);
      return { r, lat: Math.asin(z / r), th: Math.atan2(y, x), k: kk[i] };
    });
    const tri = (a, b, d) => sign > 0 ? idx.push(a, b, d) : idx.push(a, d, b);
    for (let j = 1; j < CAP; j++) {
      const f = j / CAP, e = Math.min(1, f * 2.5);
      const cur = base.map(b => put(b.lat + (sign * Math.PI / 2 - b.lat) * f, b.th, b.r + (R - b.r) * e, b.k - sign * j * 1500));
      for (let i = 0; i < loop; i++) {
        const n = (i + 1) % loop;
        tri(prev[i], prev[n], cur[i]); tri(cur[i], prev[n], cur[n]);
      }
      prev = cur;
    }
    const pole = xyz(0, 0, sign * R, sign > 0 ? -1e5 : 1e6);
    for (let i = 0; i < loop; i++) tri(prev[i], prev[(i + 1) % loop], pole);
  };
  const top = []; for (let k = 0; k <= PER; k++) top.push(k); top.push(V(0));
  const bot = []; for (let k = nv - 1; k < N; k++) bot.push(k); bot.push(V(nv - 1));
  cap(top, 1); cap(bot, -1);
  const surfaceTris = idx.length / 3;

  // Casquillo y argolla para colgarla (cuerpos cerrados aparte).
  const a0 = c;
  for (const z of [0.96, 1.09]) for (let i = 0; i < seg; i++)
    xyz(R * .13 * Math.cos(i / seg * TAU), R * .13 * Math.sin(i / seg * TAU), R * z, -1e5);
  for (let i = 0; i < seg; i++) {
    const n = (i + 1) % seg;
    idx.push(a0 + i, a0 + n, a0 + seg + i, a0 + seg + i, a0 + n, a0 + seg + n);
    if (i > 0 && i < seg - 1) { idx.push(a0, a0 + i + 1, a0 + i); idx.push(a0 + seg, a0 + seg + i, a0 + seg + i + 1); }
  }
  const t0 = c;
  for (let i = 0; i < 32; i++) for (let j = 0; j < 12; j++) {
    const u = i / 32 * TAU, v = j / 12 * TAU, q = .07 + .018 * Math.cos(v);
    xyz(R * q * Math.cos(u), R * .018 * Math.sin(v), R * (1.15 + q * Math.sin(u)), -1e5);
  }
  for (let i = 0; i < 32; i++) for (let j = 0; j < 12; j++) {
    const A = t0 + i * 12 + j, B = t0 + ((i + 1) % 32) * 12 + j, C = t0 + i * 12 + (j + 1) % 12, D = t0 + ((i + 1) % 32) * 12 + (j + 1) % 12;
    idx.push(A, C, B, B, C, D);
  }
  return { positions: pos.subarray(0, c * 3), k: kk.subarray(0, c), index: new Uint32Array(idx), surfaceTris };
}

// Punto de la superficie -> posición en la grabación.
export function kAt(x, y, z) {
  const lat = Math.asin(z / Math.hypot(x, y, z));
  let f = Math.atan2(y, x) / TAU; if (f < 0) f += 1;
  return (Math.round((LAT0 - lat) / PITCH - f) + f) * PER;
}

// Lee la voz SOLO de los vértices: da igual su orden, la escala o dónde esté colocada la pieza.
export function readVoice(p) {
  let lo = Infinity, hi = -Infinity, south = 0;
  for (let i = 2; i < p.length; i += 3) { if (p[i] < lo) { lo = p[i]; south = i - 2; } if (p[i] > hi) hi = p[i]; }
  const r0 = (hi - lo) / (1 + TOP), cx = p[south], cy = p[south + 1], cz = lo + r0;
  const sum = new Float32Array(N), n = new Uint16Array(N);
  if (!(r0 > 0) || !isFinite(r0)) return null;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2] - cz, r = Math.hypot(x, y, z);
    if (!(r > r0 * .9 && r < r0 * 1.1)) continue;
    const lat = Math.asin(z / r);
    let f = Math.atan2(y, x) / TAU; if (f < 0) f += 1;
    let col = Math.round(f * PER); if (col === PER) { col = 0; f -= 1; }
    if (Math.abs(f * PER - col) > .2) continue;
    const t = (LAT0 - lat) / PITCH - col / PER, turn = Math.round(t);
    if (Math.abs(t - turn) > .2 || turn < 0 || turn >= TURNS) continue;
    const k = turn * PER + col;
    sum[k] += (r / r0 - 1) / AMP; n[k]++;
  }
  let got = 0, last = 0;
  for (let k = 0; k < N; k++) { if (n[k]) { got++; last = sum[k] / n[k]; } sum[k] = last; }
  return got > N * .9 ? sum : null;
}

export function toSTL({ positions: p, index }, name = '', musica = 0) {
  const n = index.length / 3, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
  const bytes = new TextEncoder().encode('VOZ1' + name.slice(0, 28));
  new Uint8Array(buf).set(bytes.subarray(0, 78)); dv.setUint8(79, musica);
  dv.setUint32(80, n, true);
  for (let t = 0, o = 84; t < n; t++, o += 50) {
    const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
    let q = o + 12;
    for (const v of [a, b, c]) for (let i = 0; i < 3; i++, q += 4) dv.setFloat32(q, p[v + i], true);
  }
  return buf;
}

export function fromSTL(buf) {
  if (buf.byteLength < 84) return null;
  const dv = new DataView(buf), n = dv.getUint32(80, true);
  if (n === 0 || n > 1200000 || buf.byteLength !== 84 + n * 50) return null;
  const p = new Float32Array(n * 9);
  for (let t = 0, o = 96, w = 0; t < n; t++, o += 50) for (let i = 0; i < 9; i++) p[w++] = dv.getFloat32(o + i * 4, true);
  const samples = readVoice(p);
  if (!samples) return null;
  const head = new TextDecoder().decode(new Uint8Array(buf, 0, 78)).replace(/\0+$/, ''), nuestra = head.startsWith('VOZ1');
  return { samples, name: nuestra ? head.slice(4).replace(/[\u0000-\u001f\ufffd]/g, '').trim().slice(0, 28) : '', musica: nuestra ? dv.getUint8(79) : 0 };
}

// Deja la voz lista para tallar: sin silencios en los extremos, sin graves inaudibles y a buen volumen.
export function prepare(input) {
  const x = Float32Array.from(input); let lp = 0, peak = 0;
  for (let i = 0; i < x.length; i++) { lp += .06 * (x[i] - lp); x[i] -= lp; peak = Math.max(peak, Math.abs(x[i])); }
  if (peak < .004) return null;
  const W = 160, th = peak * .06; let a = 0, b = x.length;
  const loud = i => { let m = 0; for (let j = i; j < Math.min(i + W, x.length); j++) m = Math.max(m, Math.abs(x[j])); return m > th; };
  while (a < x.length && !loud(a)) a += W;
  while (b > a + W && !loud(b - W)) b -= W;
  a = Math.max(0, a - 400); b = Math.min(x.length, b + 800, a + N);
  let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i];
  let pico = 0; for (let i = a; i < b; i++) pico = Math.max(pico, Math.abs(x[i]));
  const g = Math.min(.2 / Math.sqrt(e / (b - a)), 1.3 / pico, 60), out = new Float32Array(N);
  for (let i = a; i < b; i++) out[i - a] = tope(x[i] * g) * Math.min(1, (i - a) / 80, (b - i) / 200);
  return out;
}

// Limpio hasta 0,6; solo redondea los picos.
const tope = v => { const m = Math.abs(v); return m < .6 ? v : Math.sign(v) * (.6 + .38 * Math.tanh((m - .6) / .38)); };

// Pasa de 8.000 a 48.000 muestras por segundo con un filtro sinc. El navegador lo haría en línea recta y suena metálico.
export const UP = 6;
export function suavizar(s, n) {
  const T = 20, o = new Float32Array(n * UP);
  for (let f = 0; f < UP; f++) {
    const h = new Float32Array(2 * T); let suma = 0;
    for (let j = 0; j < 2 * T; j++) {
      const d = j - T + 1 - f / UP, w = d / T, a = Math.PI * d * .96;
      h[j] = (Math.abs(d) < 1e-9 ? 1 : Math.sin(a) / a) * (.42 + .5 * Math.cos(Math.PI * w) + .08 * Math.cos(2 * Math.PI * w)); suma += h[j];
    }
    for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < 2 * T; j++) v += h[j] * (s[i + j - T + 1] || 0); o[i * UP + f] = v / suma; }
  }
  return o;
}

export function lengthOf(s) { let e = N; while (e > 0 && Math.abs(s[e - 1]) < .01) e--; return Math.min(N, e + 400); }
