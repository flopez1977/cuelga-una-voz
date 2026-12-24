// Villancicos de dominio público tocados por una caja de música sintetizada. Nada de audio descargado.
export const MSR = 24000, DUR = 14;
const n = t => t.trim().split(/\s+/).map(x => x.split(':').map(Number));
// melodía: nota MIDI:duración en pulsos · acordes: fundamental MIDI y tipo, uno por compás
export const TEMAS = {
  noche: { nombre: 'Noche de paz', pulso: .37, compas: 6, previo: 0,
    mel: n('79:1.5 81:.5 79:1 76:3 79:1.5 81:.5 79:1 76:3 86:2 86:1 83:3 84:2 84:1 79:3 81:2 81:1 84:1.5 83:.5 81:1 79:1.5 81:.5 79:1 76:3'),
    ac: [[60, 4], [60, 4], [55, 4], [60, 4], [53, 4], [60, 4]] },
  adeste: { nombre: 'Adeste fideles', pulso: .42, compas: 4, previo: 1,
    mel: n('79:1 79:2 74:1 79:1 81:2 74:2 83:1 81:1 83:1 84:1 83:2 81:1 79:1 79:2 78:1 76:1 78:1 79:1 81:1 83:1 78:2 76:1.5 74:.5 74:3'),
    ac: [[55, 4], [50, 4], [55, 4], [55, 4], [52, 3], [50, 4], [57, 4], [50, 4]] },
  jingle: { nombre: 'Jingle Bells', pulso: .3, compas: 4, previo: 0, cascabel: true,
    mel: n('76:1 76:1 76:2 76:1 76:1 76:2 76:1 79:1 72:1.5 74:.5 76:4 77:1 77:1 77:1.5 77:.5 77:1 76:1 76:1 76:.5 76:.5 76:1 74:1 74:1 76:1 74:2 79:2 76:1 76:1 76:2 76:1 76:1 76:2 76:1 79:1 72:1.5 74:.5 76:4'),
    ac: [[60, 4], [60, 4], [60, 4], [60, 4], [53, 4], [60, 4], [50, 4], [55, 4], [60, 4], [60, 4], [60, 4], [60, 4]] },
};
const hechas = {};
export function musica(id) {
  const T = TEMAS[id]; if (!T) return null;
  if (hechas[id]) return hechas[id];
  const o = new Float32Array(MSR * DUR);
  const pua = (midi, t, vol, cae) => {
    const f = 440 * 2 ** ((midi - 69) / 12), i0 = Math.round(t * MSR), m = Math.min(o.length, i0 + Math.round(cae * 5 * MSR));
    for (const [r, a, d] of [[1, 1, 1], [2.003, .32, .55], [4.1, .16, .22], [6.8, .07, .1]]) {
      const w = 2 * Math.PI * f * r / MSR; if (w > 2.6) continue;
      for (let i = i0; i < m; i++) { const s = (i - i0) / MSR; o[i] += vol * a * Math.sin(w * (i - i0)) * Math.exp(-s / (cae * d)) * Math.min(1, s * 500); }
    }
  };
  let b = 0; for (const [m, d] of T.mel) { pua(m, b * T.pulso, .5, .75); b += d; }
  T.ac.forEach(([raiz, ter], c) => {
    const notas = [0, ter, 7, 12, 7, ter];
    for (let i = 0; i < T.compas; i++) pua(raiz + notas[i % 6], (T.previo + c * T.compas + i) * T.pulso, i ? .1 : .17, .6);
  });
  if (T.cascabel) {
    let r = 7, ant = 0; const azar = () => (r = r * 16807 % 2147483647) / 1073741823.5 - 1;
    for (let p = 0; p * T.pulso < DUR - .3; p++) {
      const i0 = Math.round(p * T.pulso * MSR);
      for (let i = 0; i < 2600; i++) { const x = azar(), alto = x - ant; ant = x; o[i0 + i] += alto * (p % 2 ? .02 : .035) * Math.exp(-i / 520); }
    }
  }
  const eco = Math.round(.11 * MSR); for (let i = eco; i < o.length; i++) o[i] += o[i - eco] * .22;
  let e = 0; for (const v of o) e += v * v;
  const g = .12 / Math.sqrt(e / o.length); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * g);
  return hechas[id] = o;
}
