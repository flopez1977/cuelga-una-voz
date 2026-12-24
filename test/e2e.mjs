// Recorrido completo como usuario. Uso: node e2e.mjs <url> <carpeta de salida con mic.wav y nota.m4a> <carpeta de playwright>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const [url, out, pw] = process.argv.slice(2);
const { chromium, devices } = createRequire(pw + '/')('playwright');
const b = await chromium.launch({ channel: 'chrome', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${out}/mic.wav`, '--autoplay-policy=no-user-gesture-required', '--use-angle=metal'] });
const probar = async (nombre, opts) => {
  const ctx = await b.newContext({ ...opts, acceptDownloads: true, permissions: ['microphone'] }), page = await ctx.newPage();
  const err = [], fuera = [], R = {};
  page.on('pageerror', e => err.push(String(e))); page.on('console', m => m.type() === 'error' && err.push(m.text()));
  page.on('request', r => { if (!r.url().startsWith(url) && !/^(blob|data):/.test(r.url())) fuera.push(r.url()); });
  const foto = n => page.screenshot({ path: `${out}/${nombre}-${n}.jpg`, quality: 80, type: 'jpeg' });
  const aviso = () => page.textContent('#aviso');
  await page.goto(url); await page.waitForSelector('#grabar:enabled'); await page.waitForTimeout(800); await foto('1-inicio');
  R.baile = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  // Tocar la bola en su centro visible
  const v = page.viewportSize(), movil = v.width <= 820;
  await page.mouse.click(movil ? v.width / 2 : v.width * .72, movil ? v.height * .28 : v.height * .5); await page.waitForTimeout(500);
  R.tocar = await page.textContent('#escuchar'); await foto('2-suena');
  // Micrófono
  await page.click('#grabar'); await page.waitForTimeout(4200); R.grabando = await page.textContent('#grabar'); await foto('3-tallando');
  await page.click('#grabar'); await page.waitForSelector('#tuya:not([hidden])'); R.trasGrabar = await aviso(); await page.waitForTimeout(400); await foto('4-mia');
  // Nota de voz
  await page.setInputFiles('#fAudio', `${out}/nota.m4a`); await page.waitForTimeout(1200); R.nota = await aviso();
  await page.fill('#nombre', 'La abuela Carmen');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#stl')]); await d.saveAs(`${out}/${nombre}.stl`);
  R.stl = d.suggestedFilename() + ' ' + (fs.statSync(`${out}/${nombre}.stl`).size / 1e6).toFixed(1) + ' MB';
  await page.reload(); await page.waitForSelector('#grabar:enabled');
  await page.setInputFiles('#fBola', `${out}/${nombre}.stl`); await page.waitForSelector('#tuya:not([hidden])'); R.abierta = await aviso(); R.nombre = await page.inputValue('#nombre');
  // Vídeo
  await page.click('#video'); await page.waitForTimeout(3000); await foto('5-rodando'); await page.waitForSelector('#bajar:not([hidden])', { timeout: 20000 });
  const [m] = await Promise.all([page.waitForEvent('download'), page.click('#bajar')]); const ext = m.suggestedFilename().split('.').pop(); await m.saveAs(`${out}/${nombre}.${ext}`); R.video = m.suggestedFilename();
  await page.click('#cerrar'); await page.waitForTimeout(300); await foto('6-vuelta');
  // Doble clic en grabar no deja el micrófono abierto; la voz propia sobrevive a un archivo malo
  await page.evaluate(() => { window.pistas = []; const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async x => { const f = await g(x); pistas.push(...f.getTracks()); return f; }; const q = document.getElementById('grabar'); q.click(); q.click(); });
  await page.waitForTimeout(1500); await page.click('#grabar'); await page.waitForTimeout(900); R.pistas = await page.evaluate(() => pistas.map(p => p.readyState).join());
  await page.click('.musica label:nth-of-type(3)'); await page.waitForTimeout(600); R.cambioMusica = await page.textContent('#escuchar'); await foto('9-musica');
  // Archivos malos
  fs.writeFileSync(`${out}/malo.stl`, Buffer.alloc(500)); fs.writeFileSync(`${out}/malo.mp3`, Buffer.alloc(500));
  await page.setInputFiles('#fBola', `${out}/malo.stl`); await page.waitForTimeout(300); R.maloStl = await aviso();
  await page.setInputFiles('#fAudio', `${out}/malo.mp3`); await page.waitForTimeout(500); R.maloAudio = await aviso(); R.sigueMia = await page.isVisible('#tuya');
  await page.evaluate(() => document.querySelector('.prueba').scrollIntoView()); await page.waitForTimeout(400); await foto('7-surco');
  await page.evaluate(() => scrollTo(0, 1e6)); await page.waitForTimeout(300); await foto('8-final');
  R.errores = err; R.peticionesFuera = fuera;
  await ctx.close(); return [nombre, R];
};
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const r = await Promise.all([probar('movil', iphone), probar('escritorio', { viewport: { width: 1440, height: 860 } })]);
console.log(JSON.stringify(Object.fromEntries(r), null, 1));
await b.close();
