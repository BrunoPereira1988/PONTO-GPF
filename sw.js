/* Service worker do PONTO GPF: deixa o app abrir rápido, instalar no celular e funcionar com internet fraca. */
const VERSAO = 'pontogpf-v8';
const APP = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-192.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];
// reconhecimento facial: arquivos com versão fixa, guardados para não baixar de novo
const CDN = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/';
const IA = [CDN + 'dist/face-api.js', ...['tiny_face_detector_model-weights_manifest.json', 'tiny_face_detector_model.bin',
  'face_landmark_68_model-weights_manifest.json', 'face_landmark_68_model.bin',
  'face_recognition_model-weights_manifest.json', 'face_recognition_model.bin'].map(f => CDN + 'model/' + f)];
const FONTES = ['https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];
// Firebase (versão fixa): guardado para o app abrir sem internet; os dados do banco passam direto
const FIREBASE = 'https://www.gstatic.com/firebasejs/13.4.0/';
const FB_FILES = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js', 'firebase-app-check.js'].map(f => FIREBASE + f);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    await c.addAll(APP.map(u => new Request(u, { cache: 'reload' })));
    // se a internet falhar agora, esses arquivos são guardados no primeiro uso
    await Promise.all([...IA, ...FB_FILES].map(u => c.add(new Request(u, { mode: 'cors' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSAO) await caches.delete(k);
    await self.clients.claim();
  })());
});

const guardar = (req, resp) => { if (resp && (resp.ok || resp.type === 'opaque')) { const copia = resp.clone(); caches.open(VERSAO).then(c => c.put(req, copia)); } return resp; };

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;
  // biblioteca e modelos de IA: cache primeiro (versão fixa)
  if (url.startsWith(CDN) || url.startsWith(FIREBASE)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(resp => guardar(req, resp))));
    return;
  }
  // fontes: usa a guardada e atualiza em segundo plano
  if (FONTES.some(f => url.startsWith(f))) {
    e.respondWith(caches.match(req).then(r => { const rede = fetch(req).then(resp => guardar(req, resp)).catch(() => r); return r || rede; }));
    return;
  }
  if (new URL(url).origin !== location.origin) return;
  // o próprio app: rede primeiro (pega atualizações), cache quando estiver sem internet
  // cache: 'no-cache' confere com o servidor e evita receber uma versão antiga guardada pelo navegador
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(resp => guardar(req, resp)).catch(async () =>
    (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
