// Service worker لـ DURACOM: يخلّي التطبيق ينفتح حتى بدون إنترنت
const CACHE = 'duracom-v110';
const CORE = ['./', './index.html', './map/', './map/index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/logo.jpg', './vendor/tailwind.css', './vendor/xlsx.full.min.js', './vendor/exceljs.min.js', './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-firestore-compat.js', './vendor/jszip.min.js', './vendor/tpl/faults.pptx', './vendor/tpl/central.pptx', './vendor/tpl/tech.pptx', './vendor/tpl/isam.pptx', './vendor/tpl/types.pptx', './map.webmanifest', './icons/map-192.png', './icons/map-512.png', './vendor/leaflet/leaflet.js', './vendor/leaflet/leaflet.css', './vendor/leaflet/jsQR.js', './icons/map/acc-done.png', './icons/map/acc.png', './icons/map/cmp-done.png', './icons/map/cmp.png', './icons/map/cmpf-done.png', './icons/map/cmpf.png', './icons/map/corp-done.png', './icons/map/corp.png', './icons/map/dsc-done.png', './icons/map/dsc.png', './icons/map/ext-done.png', './icons/map/ext.png', './icons/map/fib-done.png', './icons/map/fib.png', './icons/map/isam-done.png', './icons/map/isam.png', './icons/map/lmt-done.png', './icons/map/lmt.png', './icons/map/other-done.png', './icons/map/other.png', './icons/map/pmo-done.png', './icons/map/pmo.png', './icons/map/pol-done.png', './icons/map/pol.png', './icons/map/rep-done.png', './icons/map/rep.png', './icons/map/wot-done.png', './icons/map/wot.png'];
const TILES = 'dx-tiles', TILE_MAX = 6000;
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
  // v90: cache: 'reload' عشان النسخة الجديدة ما تاخذ ملفات قديمة من كاش المتصفح
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
  // v90: المكتبات والأيقونات (ثابتة لكل نسخة، وبتنحمّل من جديد مع كل تحديث) من الكاش أولاً: التطبيق بيفتح أسرع بالنت الضعيف
  if (url.origin === location.origin && /\/(vendor|icons)\//.test(url.pathname)) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })));
    return;
  }
  if (req.mode === 'navigate' || url.origin === location.origin) {
    // الصفحة: من الشبكة أولاً (عشان التحديثات توصل)، وإذا ما في نت من الكاش.
    // v90: إذا النت بطيء كثير (أكثر من 4 ثواني) بنفتح النسخة المحفوظة، والتحميل بيكمّل بالخلفية للمرة الجاية
    const net = fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; });
    const cached = () => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
    e.respondWith(new Promise(res => {
      let done = false; const fin = r => { if (!done && r) { done = true; res(r); } };
      const t = setTimeout(() => cached().then(fin), 4000);
      net.then(r => { clearTimeout(t); fin(r); }).catch(() => { clearTimeout(t); cached().then(r => r ? fin(r) : (done = true, res(Response.error()))); });
    }));
    e.waitUntil(net.catch(() => {}));
    return;
  }
  // المكتبات الخارجية (tailwind, xlsx, firebase, الخطوط): من الكاش أولاً
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })));
});

// ===== v90: إشعارات والتطبيق مسكّر (قراءة بس) =====
// التطبيق بيكتب بـ dx-nt-meta: اسم الموظف (n) ومشروع Firebase (p) والمفتاح (k) ورمز الجلسة (rt) ووقت آخر مرة فتح فيها التطبيق (at).
// الفحص الدوري بياخذ رمز دخول، وبيقرا إشعارات الموظف من recs (t = 'n'، o = اسمه) — قراءة بس، ما في ولا كتابة على السيرفر.
const NT = 'dx-nt-meta', NT_META = '/__dx-nt-meta.json', NT_SEEN = '/__dx-nt-seen.json';
async function ntGet(key) { try { const c = await caches.open(NT); const r = await c.match(key); return r ? await r.json() : null; } catch (e) { return null; } }
async function ntPut(key, v) { try { const c = await caches.open(NT); await c.put(key, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {} }
const NT_TXT = n => {
  const k = n.kind || '';
  if (k === 'urgent') return '⚡ عينات مستعجلة' + (n.due ? ' (لـ ' + n.due + ')' : '') + (n.note ? ': ' + String(n.note).slice(0, 80) : '');
  if (k === 'recv') return '📥 وصلك ' + (n.n || '') + ' عينة جديدة' + (n.type ? ' — ' + n.type : '');
  if (k === 'fin') return n.state === 'un' ? '💰 المطالبة المالية بدها تعديل' : '💰 انعتمدت مطالبتك المالية';
  if (k === 'isam') return '🧹 مطلوب فحص فلاتر الأيسامات';
  if (k === 'sgd') return '📌 ملاحظة على عينة' + (n.num ? ' #' + n.num : '');
  return '🔔 إشعار جديد' + (n.by ? ' من ' + n.by : '');
};
function fsVal(v) { if (!v) return null; if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue; return null; }
async function ntCheck() {
  const m = await ntGet(NT_META);
  if (!m || !m.n || !m.p || !m.k || !m.rt) return { ok: false, why: 'no-meta' };
  const tr = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(m.k), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(m.rt) });
  if (!tr.ok) return { ok: false, why: 'token' };
  const tok = (await tr.json()).id_token; if (!tok) return { ok: false, why: 'token' };
  const q = { structuredQuery: { from: [{ collectionId: 'recs' }], where: { compositeFilter: { op: 'AND', filters: [
    { fieldFilter: { field: { fieldPath: 'o' }, op: 'EQUAL', value: { stringValue: m.n } } },
    { fieldFilter: { field: { fieldPath: 't' }, op: 'EQUAL', value: { stringValue: 'n' } } }] } } } };
  const qr = await fetch('https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(m.p) + '/databases/(default)/documents:runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(q) });
  if (!qr.ok) return { ok: false, why: 'query' };
  const rows = await qr.json(), list = [];
  for (const r of rows || []) { const d = r && r.document; if (!d || !d.fields) continue; try { const n = JSON.parse(fsVal(d.fields.j) || 'null'); if (n && n.id) list.push(n); } catch (e) {} }
  const seen = await ntGet(NT_SEEN);
  const ids = new Set((seen && seen.ids) || []);
  const since = Math.max(+(m.at || 0), +((seen && seen.t) || 0));
  const fresh = seen ? list.filter(n => !ids.has(n.id) && n.by !== m.n && n.kind !== 'mappt' && n.kind !== 'msg' && (+n.t0 || 0) > since - 60000) : [];
  await ntPut(NT_SEEN, { t: Date.now(), ids: list.map(n => n.id).slice(-2000) });
  if (fresh.length) {
    const body = fresh.slice(0, 4).map(NT_TXT).join('\n') + (fresh.length > 4 ? '\n… و' + (fresh.length - 4) + ' كمان' : '');
    await self.registration.showNotification('DURACOM', { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'dx-nt', renotify: true, data: { url: './' } });
  }
  return { ok: true, n: list.length, fresh: fresh.length, first: !seen };
}
self.addEventListener('periodicsync', e => { if (e.tag === 'dx-nt-chk') e.waitUntil(ntCheck().catch(() => {})); });
self.addEventListener('message', e => {
  const d = e.data || {}, src = e.source;
  if (d.t === 'dx-nt-test') e.waitUntil(self.registration.showNotification('DURACOM', { body: d.body || '🔔 تجربة الإشعارات: شغالة', icon: 'icons/icon-192.png', tag: 'dx-nt-test' }).catch(() => {}).then(() => { try { src && src.postMessage({ t: 'dx-nt-test-ok' }); } catch (x) {} }));
  if (d.t === 'dx-nt-run') e.waitUntil(ntCheck().catch(() => ({ ok: false, why: 'error' })).then(r => { try { src && src.postMessage({ t: 'dx-nt-run-done', r }); } catch (x) {} }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { const w = ws.find(x => !/map=1/.test(x.url)) || ws[0]; if (w) return w.focus(); return self.clients.openWindow('./'); }));
});
