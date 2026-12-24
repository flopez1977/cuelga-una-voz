import * as THREE from './vendor/three.module.min.js';
import { SR, SECONDS, N, PER, R, buildBall, readVoice, toSTL, fromSTL, kAt, prepare, lengthOf, suavizar, UP } from './surco.js?v=4cec08a';
import { musica, TEMAS, MSR } from './musica.js?v=4cec08a';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const aviso = t => { $('aviso').textContent = t; };

/* ---------- Escena ---------- */
const lienzo = $('lienzo');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true }); }
catch { aviso('Este navegador no puede dibujar en 3D. Prueba con Chrome, Safari o Firefox actualizados.'); throw new Error('Sin WebGL'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, .1, 60);
const LUCES = ['#ff8a1a', '#ffb03a', '#ff3d1f', '#ffa22b', '#ff6a1c'];
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(48);

{ // Lo que se refleja en la laca: una habitación oscura con las luces del árbol y una ventana.
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: '#0e2a22', side: THREE.BackSide })));
  const luz = (color, i, size, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i) }));
    m.position.set(x, y, z); env.add(m);
  };
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.28, h = rnd() * 14 - 6, d = 8 + rnd() * 5;
    luz(LUCES[i % 5], 14, .22 + rnd() * .35, Math.cos(a) * d, h, Math.sin(a) * d);
  }
  const ventana = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9c7').multiplyScalar(7) }));
  ventana.position.set(-9, 6, 8); ventana.lookAt(0, 0, 0); env.add(ventana);
  const relleno = new THREE.Mesh(new THREE.PlaneGeometry(3, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fc7ff').multiplyScalar(2.2) }));
  relleno.position.set(11, 1, 3); relleno.lookAt(0, 0, 0); env.add(relleno);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9d52').multiplyScalar(1.5) }));
  suelo.position.set(-2, -10, 6); suelo.lookAt(0, 0, 0); env.add(suelo);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, .012).texture;
}

const bokeh = [];
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.82, 'rgba(255,255,255,.72)'); gr.addColorStop(.93, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c);
  for (let i = 0; i < 44; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: LUCES[i % 5], transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    m.position.set((rnd() - .5) * 17, (rnd() - .5) * 11, -5 - rnd() * 5);
    m.scale.setScalar(.16 + rnd() ** 2 * .6); m.userData = { base: .05 + rnd() * .13, f: rnd() * 6.28 };
    scene.add(m); bokeh.push(m);
  }
}

const uni = { uHead: { value: -1e4 }, uGlow: { value: 0 } };
const laca = new THREE.MeshPhysicalMaterial({ color: '#a50f26', metalness: .55, roughness: .3, clearcoat: .7, clearcoatRoughness: .16, envMapIntensity: 1.15 });
laca.onBeforeCompile = s => {
  Object.assign(s.uniforms, uni);
  s.vertexShader = 'attribute float aK; attribute float aE; varying float vK; varying float vE;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK; vE = aE;');
  s.fragmentShader = 'uniform float uHead; uniform float uGlow; varying float vK; varying float vE;\n' + s.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93,.60,.22), smoothstep(.03,.55,vE)*.92);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float d = uHead - vK;
      float cola = d > 0. ? exp(-d / 1300.) : 0.;
      totalEmissiveRadiance += vec3(1.,.62,.22) * cola * uGlow * (.55 + 3.2 * vE);`);
};
const metal = new THREE.MeshStandardMaterial({ color: '#d9a95a', metalness: 1, roughness: .28 });
const pivote = new THREE.Group(), giro = new THREE.Group();   // pivote: el balanceo del hilo; giro: la bola sobre sí misma
const LARGO = 5; pivote.position.y = LARGO; giro.position.y = -LARGO;
scene.add(pivote); pivote.add(giro);
const cuerpo = new THREE.Group(); cuerpo.rotation.x = -Math.PI / 2; cuerpo.scale.setScalar(1 / R); giro.add(cuerpo);
const hilo = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, LARGO - 1.22, 6), new THREE.MeshBasicMaterial({ color: '#b98f4e' }));
hilo.position.y = -(LARGO - 1.22) / 2; pivote.add(hilo);

let bola = null, malla = null, voz = new Float32Array(N), fin = 0, sonido = null, esTuya = false;

function colgar(samples) {
  bola = buildBall(samples);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(bola.positions, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(bola.k, 1));
  const env = envolvente(samples), e = new Float32Array(bola.k.length);
  for (let i = 0; i < N; i++) e[i] = env[i];
  for (let i = 0; i < N - PER; i++) e[N + i] = Math.min(env[i], env[i + PER]) * .35;
  g.setAttribute('aE', new THREE.BufferAttribute(e, 1));
  g.setIndex(new THREE.BufferAttribute(bola.index, 1));
  g.computeVertexNormals();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 1.4);
  const corte = bola.surfaceTris * 3;
  g.addGroup(0, corte, 0); g.addGroup(corte, bola.index.length - corte, 1);
  if (malla) { malla.geometry.dispose(); cuerpo.remove(malla); }
  malla = new THREE.Mesh(g, [laca, metal]); cuerpo.add(malla);
  voz = readVoice(bola.positions);          // lo que suena se lee del relieve, no de la grabación original
  fin = lengthOf(voz); sonido = suavizar(voz, fin);
  dibujarSurco();
}

function envolvente(s) {
  const o = new Float32Array(N); let e = 0;
  for (let i = 0; i < N; i++) { e = Math.max(Math.abs(s[i] || 0), e * .994); o[i] = e; }
  for (let i = N - 2; i >= 0; i--) o[i] = Math.max(o[i], o[i + 1] * .985);
  return o;
}

/* ---------- Surco desenrollado ---------- */
function dibujarSurco() {
  const c = $('surco'), dpr = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext('2d'); g.scale(dpr, dpr); g.lineWidth = .9; g.lineJoin = 'round';
  const step = h / (N / PER + 2);
  for (let t = 0; t < N / PER; t++) {
    const y = step * (t + 1.5); let m = 0;
    g.beginPath();
    for (let i = 0; i <= PER; i++) { const v = voz[Math.min(N - 1, t * PER + i)]; m = Math.max(m, Math.abs(v)); g.lineTo(i / PER * w, y - v * step * 1.5); }
    g.strokeStyle = m > .05 ? '#a5142a' : '#b9ae97'; g.stroke();
  }
}

/* ---------- Sonido ---------- */
let ac = null, sonando = null, frio = true;   // frio: el altavoz acaba de despertar o viene del micrófono
const sesion = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };   // iPhone: suena aunque esté en silencio
function audio() {
  if (!ac) { sesion('playback'); ac = new (window.AudioContext || window.webkitAudioContext)(); }
  if (ac.state !== 'running') { ac.resume(); frio = true; }
  return ac;
}
function parar() { if (sonando) { sonando.ultima.onended = null; const { fuentes, salida } = sonando, g = salida.gain, t = ac.currentTime; sonando = null;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + .015);   // sin chasquido al cortar
  for (const f of fuentes) try { f.stop(t + .03); } catch {} setTimeout(() => salida.disconnect(), 120); } $('escuchar').textContent = esTuya ? 'Escuchar' : 'Escuchar esta'; }
const tema = () => document.querySelector('[name=musica]:checked').value;
const ENTRADA = 1.9, COLA = 2.6, FONDO = .2;   // segundos de música antes y después; volumen mientras habla
function tocar(desde = 0, destino) {
  if (!voz || !fin) return;
  parar(); const c = audio(), onda = musica(tema()); sesion('playback');
  if (desde >= fin - 200) desde = 0;
  const salida = c.createGain(); salida.gain.value = 0; salida.connect(c.destination); if (destino) salida.connect(destino);
  const fuente = (datos, tasa, a) => { const b = c.createBuffer(1, datos.length, tasa), f = c.createBufferSource(); b.copyToChannel(datos, 0); f.buffer = b; f.connect(a); return f; };
  const m0 = c.currentTime + (frio ? .3 : .04), entrada = onda && !desde ? ENTRADA : 0, t0 = m0 + entrada, tFin = t0 + (fin - desde) / SR;
  frio = false; salida.gain.setValueAtTime(0, m0); salida.gain.linearRampToValueAtTime(.95, m0 + .008);
  const src = fuente(sonido, SR * UP, salida); src.start(t0, desde / SR);
  const fuentes = [src]; let salto = 0;
  if (onda) {
    const nodo = c.createGain(); nodo.connect(salida);
    const v = nodo.gain, mus = fuente(onda, MSR, nodo);
    if (entrada) { v.setValueAtTime(.9, m0); v.setValueAtTime(.9, t0 - .1); v.linearRampToValueAtTime(FONDO, t0 + .2); }   // la música cede cuando la voz ya ha entrado: si baja antes, se oye un hueco
    else { salto = ENTRADA + desde / SR; v.setValueAtTime(0, m0); v.linearRampToValueAtTime(FONDO, m0 + .2); }
    v.setValueAtTime(FONDO, tFin); v.linearRampToValueAtTime(.75, tFin + .5); v.setValueAtTime(.75, tFin + 1.2); v.linearRampToValueAtTime(0, tFin + COLA);
    mus.start(m0, salto); mus.stop(tFin + COLA + .05); fuentes.push(mus);
  }
  const ultima = fuentes.at(-1);
  sonando = { fuentes, ultima, salida, t0, m0, salto, desde, onda };
  ultima.onended = () => { parar(); alAcabar?.(); };
  $('escuchar').textContent = 'Parar';
}
let alAcabar = null;
const cabeza = () => sonando ? Math.max(sonando.desde, sonando.desde + (ac.currentTime - sonando.t0) * SR) : -1e4;
for (const i of document.querySelectorAll('[name=musica]')) i.onchange = () => { if (!rec && !pidiendo && !rodaje) tocar(); };

/* ---------- Grabar ---------- */
let rec = null, pidiendo = false;
async function grabar() {
  if (rec) return rec.parar();
  if (pidiendo) return;
  parar(); const c = audio(); sesion('play-and-record'); frio = true;
  if (!window.MediaRecorder || !navigator.mediaDevices) return aviso('Este navegador no permite grabar aquí. Usa una nota de voz.');
  let flujo; pidiendo = true;
  try { flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { aviso(e.name === 'NotFoundError' ? 'No encuentro ningún micrófono. Usa una nota de voz.' : 'No tengo permiso para usar el micrófono. Actívalo en el navegador o usa una nota de voz.'); return; }
  finally { pidiendo = false; }
  parar(); const previa = esTuya ? voz.slice() : null;
  const trozos = [], mr = new MediaRecorder(flujo), an = c.createAnalyser(), fuente = c.createMediaStreamSource(flujo);
  an.fftSize = 8192; fuente.connect(an);
  colgar(new Float32Array(N));
  const attP = malla.geometry.attributes.position, attE = malla.geometry.attributes.aE, base = attP.array.slice(0, N * 3);
  const t0 = performance.now();
  rec = { t0, an, k: 0, e: 0, td: new Float32Array(8192), attP, attE, base, rate: c.sampleRate, parar() { clearTimeout(rec.fin); if (mr.state !== 'inactive') mr.stop(); } };
  document.body.classList.add('grabando');
  aviso('Habla cerca del micrófono. Se está tallando.');
  mr.ondataavailable = e => e.data.size && trozos.push(e.data);
  mr.onstop = async () => {
    flujo.getTracks().forEach(t => t.stop()); fuente.disconnect();
    rec = null; document.body.classList.remove('grabando'); $('grabar').textContent = 'Grabar otra voz';
    await tallar(new Blob(trozos, { type: mr.mimeType }), () => previa ? colgar(previa) : ejemplo(false));
  };
  mr.start();
  rec.fin = setTimeout(() => rec?.parar(), SECONDS * 1000);
}
function tallarEnVivo() {
  const s = (performance.now() - rec.t0) / 1000, hasta = Math.min(N, Math.floor(s * SR));
  $('grabar').textContent = `Terminar (${Math.max(0, Math.ceil(SECONDS - s))} s)`;
  rec.an.getFloatTimeDomainData(rec.td);
  const paso = rec.rate / SR, p = rec.attP.array;
  for (let k = Math.max(rec.k, hasta - Math.floor(8000 / paso)); k < hasta; k++) {
    const v = Math.tanh(rec.td[Math.max(0, 8191 - Math.round((hasta - k) * paso))] * 4);
    rec.e = Math.max(Math.abs(v), rec.e * .994);
    const f = 1 + .02 * v; p[k * 3] = rec.base[k * 3] * f; p[k * 3 + 1] = rec.base[k * 3 + 1] * f; p[k * 3 + 2] = rec.base[k * 3 + 2] * f;
    rec.attE.array[k] = rec.e;
  }
  rec.attP.needsUpdate = rec.attE.needsUpdate = true;
  rec.k = hasta; nivel = Math.max(nivel, rec.e);
}

async function aMuestras(blob) {
  const c = audio(), b = await c.decodeAudioData(await blob.arrayBuffer());
  if (b.duration > 600) throw new Error('largo');
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(b.duration * SR)), SR), s = off.createBufferSource();
  s.buffer = b; s.connect(off.destination); s.start();
  return (await off.startRendering()).getChannelData(0);
}
async function tallar(blob, deshacer = () => {}) {
  aviso('Tallando…');
  let s = null;
  try { s = await aMuestras(blob); } catch { aviso('No he podido leer ese audio. Prueba con otro archivo o graba con el micrófono.'); return deshacer(); }
  const larga = s.length > N + SR, lista = prepare(s);
  if (!lista) { aviso('No he oído nada. Acércate al micrófono y prueba otra vez.'); return deshacer(); }
  mia(lista, larga ? 'Solo caben los ocho primeros segundos. Ya están en la bola.' : 'Ya está en la bola. Toca cualquier punto y suena desde ahí.');
}
function mia(samples, texto, nombre, mus) {
  if (mus) document.querySelector(`[name=musica][value=${mus}]`).checked = true;
  colgar(samples); esTuya = true;
  $('intro').hidden = true; $('tuya').hidden = false; $('grabar').textContent = 'Grabar otra voz';
  $('grabar').className = 'segundo'; $('escuchar').className = 'principal';
  if (nombre !== undefined) $('nombre').value = nombre;
  aviso(texto); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  if (ac?.state === 'running') tocar(); else { parar(); aviso(texto + ' Pulsa «Escuchar».'); }
}

/* ---------- Guardar y abrir ---------- */
const IDS = ['nada', ...Object.keys(TEMAS)];
const nombre = () => $('nombre').value.trim();
const archivo = ext => 'voz-' + ((nombre() || 'en-una-bola').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'en-una-bola') + '.' + ext;
function bajar(blob, n) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
$('stl').onclick = () => { bajar(new Blob([toSTL(bola, nombre(), IDS.indexOf(tema()))], { type: 'model/stl' }), archivo('stl')); aviso('Bola guardada. Para volver a oírla, ábrela aquí con «Abrir una bola guardada».'); };
async function abrirBola(f) {
  const r = f.size < 61e6 ? fromSTL(await f.arrayBuffer()) : null;
  if (!r) return aviso('Ese archivo no es una bola de esta página, o alguien le ha cambiado la forma.');
  audio(); mia(r.samples, r.name ? `La voz de ${r.name}, leída del relieve.` : 'Voz recuperada, leída del relieve.', r.name, IDS[r.musica]);
}
const recibir = f => { if (!f || rec || pidiendo || rodaje) return; parar(); /\.stl$/i.test(f.name) ? abrirBola(f) : (audio(), tallar(f)); };
for (const [b, i] of [['audio', 'fAudio'], ['abrir', 'fBola']]) { $(b).onclick = () => { audio(); $(i).click(); }; $(i).onchange = e => { const f = e.target.files[0]; e.target.value = ''; recibir(f); }; }
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); recibir(e.dataTransfer.files[0]); });

/* ---------- Vídeo vertical ---------- */
const cine = $('cine'), cg = cine.getContext('2d');
let rodaje = null, resultado = null;
const TACTIL = matchMedia('(pointer: coarse)').matches;   // en ordenador, Chrome abre el menú de compartir fuera de la ventana y sin WhatsApp: allí se guarda
function filmar() {
  if (!window.MediaRecorder || !cine.captureStream) return aviso('Este navegador no graba vídeo. Guarda la bola y comparte el archivo.');
  const c = audio(), salida = c.createMediaStreamDestination(), flujo = cine.captureStream(30);
  salida.stream.getAudioTracks().forEach(t => flujo.addTrack(t));
  const tipo = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  let mr; const trozos = [];
  try { mr = new MediaRecorder(flujo, { mimeType: tipo, videoBitsPerSecond: 6e6 }); } catch { return aviso('Este navegador no graba vídeo. Guarda la bola y comparte el archivo.'); }
  resultado = null; $('bajar').className = 'principal'; $('hojaT').textContent = 'Grabando el vídeo…'; $('compartir').hidden = $('bajar').hidden = true; $('cerrar').textContent = 'Cancelar';
  parar(); lienzo.style.visibility = 'hidden'; rodaje = { mr, cancelado: false }; tamano(); $('hoja').showModal();
  mr.ondataavailable = e => e.data.size && trozos.push(e.data);
  mr.onstop = () => {
    const r = rodaje; lienzo.style.visibility = ''; rodaje = null; alAcabar = null; flujo.getTracks().forEach(t => t.stop()); tamano(); if (r?.cancelado) return;
    const ext = mr.mimeType.includes('mp4') ? 'mp4' : 'webm';
    resultado = new File([new Blob(trozos, { type: mr.mimeType.split(';')[0] })], archivo(ext), { type: mr.mimeType.split(';')[0] });
    $('hojaT').textContent = 'Vídeo listo'; $('bajar').hidden = false; $('cerrar').textContent = 'Cerrar';
    if (TACTIL && navigator.canShare?.({ files: [resultado] })) { $('compartir').hidden = false; $('bajar').className = 'segundo'; }
  };
  // Sin una fuente activa desde el principio, la pista de sonido empieza tarde y se adelanta a la imagen.
  const hilo = c.createConstantSource(); hilo.offset.value = 0; hilo.connect(salida); hilo.start();
  mr.addEventListener('stop', () => hilo.stop());
  mr.start();
  rodaje.t = setTimeout(() => { tocar(0, salida); alAcabar = () => { rodaje.t = setTimeout(() => mr.state !== 'inactive' && mr.stop(), 1300); }; }, 900);
}
function cerrarHoja() { if (rodaje) { rodaje.cancelado = true; clearTimeout(rodaje.t); alAcabar = null; parar(); if (rodaje.mr.state !== 'inactive') rodaje.mr.stop(); } $('hoja').close(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && rodaje) { cerrarHoja(); aviso('El vídeo se paró al salir de la página. Hazlo otra vez sin cambiar de pestaña.'); } });
$('video').onclick = filmar; $('cerrar').onclick = cerrarHoja; $('hoja').oncancel = e => { e.preventDefault(); cerrarHoja(); };
$('bajar').onclick = () => { bajar(resultado, resultado.name); if (!TACTIL) $('hojaT').textContent = 'Guardado. Arrástralo a WhatsApp Web o a un correo.'; };
$('compartir').onclick = async () => {
  try { await navigator.share({ files: [resultado] }); }
  catch (e) {
    if (e.name === 'AbortError') return;   // la persona ha cerrado el menú
    $('hojaT').textContent = 'No se ha podido compartir. Guárdalo y mándalo desde tu galería o tus archivos.';
    $('compartir').hidden = true; $('bajar').className = 'principal';
  }
};
function componer() {
  cg.drawImage(lienzo, 0, 0, 720, 1280);
  cg.textAlign = 'center'; cg.fillStyle = '#f4ead6';
  let t = 62; const quien = nombre() || 'Una voz en una bola';
  do cg.font = `${t}px "Young Serif", Georgia, serif`; while (cg.measureText(quien).width > 620 && (t -= 2) > 26);
  cg.fillText(quien, 360, 1010);
  cg.font = '500 27px Figtree, sans-serif'; cg.fillStyle = '#e3b566'; cg.fillText('Su voz está tallada en la bola', 360, 1066);
  cg.fillStyle = '#b5c4b4'; cg.font = '500 24px Figtree, sans-serif'; cg.fillText('voz.snsdesigns.es', 360, 1200);
}

/* ---------- Encuadre, gesto y bucle ---------- */
function tamano() {
  if (rodaje) {
    renderer.setPixelRatio(1); renderer.setSize(720, 1280, false);
    camera.aspect = 720 / 1280; camera.position.z = 9.2; camera.setViewOffset(720, 1280, 0, 130, 720, 1280); return;
  }
  const w = $('escena').clientWidth, h = $('escena').clientHeight, movil = innerWidth <= 820;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
  camera.aspect = w / h;
  if (movil) {
    const alto = $('escena').querySelector('.mando').firstElementChild.offsetTop;             // la bola vive en la mitad de arriba
    const px = Math.min(alto * .74, w * .8);
    camera.position.z = h / px * 2 / (2 * Math.tan(14 * Math.PI / 180)) ;
    camera.setViewOffset(w, h, 0, h / 2 - alto * .56, w, h);
  } else {
    const px = Math.min(h * .68, w * .44);
    camera.position.z = h / px * 2 / (2 * Math.tan(14 * Math.PI / 180));
    camera.setViewOffset(w, h, -w * .22, -h * .03, w, h);
  }
  dibujarSurco();
}
new ResizeObserver(() => { if (!rodaje) tamano(); }).observe($('escena'));

const rayo = new THREE.Raycaster(), esfera = new THREE.Sphere(new THREE.Vector3(), 1), pt = new THREE.Vector3();
let gesto = null, vel = .12, balanceo = 0, vBal = 0;
function puntoEn(e) {
  const r = lienzo.getBoundingClientRect();
  rayo.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
  giro.getWorldPosition(esfera.center);
  return rayo.ray.intersectSphere(esfera, pt) ? cuerpo.worldToLocal(pt.clone()) : null;
}
lienzo.addEventListener('pointerdown', e => { if (puntoEn(e)) { gesto = { x: e.clientX, y: e.clientY, ult: e.clientX, mov: false }; lienzo.setPointerCapture(e.pointerId); } });
lienzo.addEventListener('pointermove', e => {
  if (!gesto) { lienzo.style.cursor = puntoEn(e) ? 'pointer' : 'default'; return; }
  const dx = e.clientX - gesto.ult; gesto.ult = e.clientX;
  if (Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) > 8) gesto.mov = true;
  if (gesto.mov) { giro.rotation.y += dx * .009; vel = dx * .35; }
});
lienzo.addEventListener('pointerup', e => {
  const p = gesto && !gesto.mov && puntoEn(e); gesto = null;
  if (p && !rec) { vBal += (e.clientX > innerWidth / 2 ? -1 : 1) * .012; tocar(Math.max(0, Math.min(N, kAt(p.x, p.y, p.z)))); }
});
lienzo.addEventListener('pointercancel', () => { gesto = null; });
lienzo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!rec) sonando ? parar() : tocar(); } });
$('grabar').onclick = grabar;
$('escuchar').onclick = () => sonando ? parar() : tocar();

let nivel = 0, antes = performance.now(), visible = true;
new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe($('escena'));
function cuadro(t) {
  requestAnimationFrame(cuadro);
  const dt = Math.min(.05, (t - antes) / 1000); antes = t;
  if (!visible && !rodaje && !rec) return;
  nivel *= Math.exp(-dt * 7);
  if (rec) tallarEnVivo();
  const k = rec ? rec.k : cabeza(), activo = rec || sonando;
  if (sonando) { let m = 0; for (let i = Math.max(0, k | 0); i < Math.min(fin, k + 300); i += 6) m = Math.max(m, Math.abs(voz[i])); nivel = Math.max(nivel, m);
    if (sonando.onda && (ac.currentTime < sonando.t0 || k > fin)) { const j = Math.floor((ac.currentTime - sonando.m0 + sonando.salto) * MSR); let q = 0; for (let i = Math.max(0, j); i < j + 500; i += 5) q = Math.max(q, Math.abs(sonando.onda[i] || 0)); nivel = Math.max(nivel, q * 1.3); } }
  uni.uGlow.value += ((activo ? 1 : 0) - uni.uGlow.value) * Math.min(1, dt * 5);
  if (activo) uni.uHead.value = k;
  if (!gesto) { vel += ((calm ? 0 : activo ? .5 : .12) - vel) * Math.min(1, dt * 1.6); giro.rotation.y += vel * dt; }
  if (!calm) { vBal += (-balanceo * 3.6 - vBal * .5) * dt; balanceo += vBal * dt * 3; pivote.rotation.z = balanceo + Math.sin(t / 2300) * .004; }
  for (const b of bokeh) b.material.opacity = b.userData.base * (1 + (calm ? 0 : .35 * Math.sin(t / 900 + b.userData.f)) + nivel * 2.2);
  renderer.render(scene, camera);
  if (rodaje) componer();
}
scene.background = new THREE.Color('#0b1a16');

async function ejemplo(conTexto = true) {
  try {
    const d = new DataView(await (await fetch('ejemplo.wav?v=4cec08a')).arrayBuffer()); let o = 12;       // WAV propio: PCM mono de 16 bits a 8 kHz
    while (d.getUint32(o, false) !== 0x64617461) o += 8 + d.getUint32(o + 4, true);
    const n = d.getUint32(o + 4, true) / 2, s = Float32Array.from({ length: n }, (_, i) => d.getInt16(o + 8 + i * 2, true) / 32768);
    esTuya = false; $('tuya').hidden = true; $('intro').hidden = false; $('grabar').className = 'principal'; $('grabar').textContent = 'Grabar una voz'; $('escuchar').className = 'segundo';
    colgar(prepare(s)); parar(); if (conTexto) aviso('Esta ya guarda una voz. Tócala.');
  } catch { colgar(new Float32Array(N)); if (conTexto) aviso('Graba una voz para empezar.'); }
  $('grabar').disabled = $('escuchar').disabled = false;
}
await ejemplo(); tamano(); requestAnimationFrame(cuadro);
document.fonts?.ready.then(tamano);
document.fonts?.load('40px "Young Serif"');
setTimeout(() => musica(tema()), 500);   // se compone antes de que haga falta
