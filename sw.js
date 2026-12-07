// Service worker لـ DURACOM: يخلّي التطبيق ينفتح حتى بدون إنترنت
const CACHE = 'duracom-v89';
const CORE = ['./', './index.html', './map/', './map/index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/logo.jpg', './vendor/tailwind.css', './vendor/xlsx.full.min.js', './vendor/exceljs.min.js', './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-firestore-compat.js', './vendor/jszip.min.js', './vendor/tpl/faults.pptx', './vendor/tpl/central.pptx', './vendor/tpl/tech.pptx', './vendor/tpl/isam.pptx', './map.webmanifest', './icons/map-192.png', './icons/map-512.png', './vendor/leaflet/leaflet.js', './vendor/leaflet/leaflet.css', './vendor/leaflet/jsQR.js', './icons/map/acc-done.png', './icons/map/acc.png', './icons/map/cmp-done.png', './icons/map/cmp.png', './icons/map/cmpf-done.png', './icons/map/cmpf.png', './icons/map/corp-done.png', './icons/map/corp.png', './icons/map/dsc-done.png', './icons/map/dsc.png', './icons/map/ext-done.png', './icons/map/ext.png', './icons/map/fib-done.png', './icons/map/fib.png', './icons/map/isam-done.png', './icons/map/isam.png', './icons/map/lmt-done.png', './icons/map/lmt.png', './icons/map/other-done.png', './icons/map/other.png', './icons/map/pmo-done.png', './icons/map/pmo.png', './icons/map/pol-done.png', './icons/map/pol.png', './icons/map/rep-done.png', './icons/map/rep.png', './icons/map/wot-done.png', './icons/map/wot.png'];
const TILES = 'dx-tiles', TILE_MAX = 3000;
let tileN = 0;
async function tile(req) {
  const c = await caches.open(TILES);
  try {
    const r = await fetch(req);
    if (r && r.ok && r.type === 'cors') { c.put(req, r.clone()).catch(() => {}); if (++tileN % 100 === 0) trimTiles(c); }
    return r;
  } catch (err) {
    const hit = await c.match(req, { ignoreVary: true }); if (hit) return hit; throw err;
  }
}
async function trimTiles(c) { try { const ks = await c.keys(); for (let i = 0; i < ks.length - TILE_MAX; i++) await c.delete(ks[i]); } catch (e) {} }
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // v89: كاش الخريطة (dx-tiles) وبيانات الإشعارات (dx-nt-meta) ما بينمسحوا مع التحديث
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== TILES && k !== 'dx-nt-meta').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // لا نتدخل بطلبات قاعدة البيانات وتسجيل الدخول
  if (/firestore\.googleapis|identitytoolkit|securetoken|googleapis\.com\/(v1|identity)/.test(url.href)) return;
  // v89: مربعات الخريطة العادية (CARTO/OSM) اللي شفتها بتنحفظ بحد أعلى، عشان المناطق اللي زرتها تضل تبين بدون نت.
  // الصور الجوية وجوجل ما بتنحفظ (شروط الاستخدام)، وخدمة الطرق كمان لا.
  if (/basemaps\.cartocdn\.com|tile\.openstreetmap\.org/.test(url.host)) { e.respondWith(tile(req)); return; }
  if (/maps\.googleapis\.com|maps\.gstatic\.com|arcgisonline\.com|router\.project-osrm\.org/.test(url.host)) return;
  if (req.mode === 'navigate' || url.origin === location.origin) {
    // الصفحة: من الشبكة أولاً (عشان التحديثات توصل)، وإذا ما في نت من الكاش
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  // المكتبات الخارجية (tailwind, xlsx, firebase, الخطوط): من الكاش أولاً
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })));
});
