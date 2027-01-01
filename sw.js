// Keeps a copy of every game on the device, so the site also works without internet.
// It finds the pages by following the links from the two menus, so new games need no changes here.
const STORE = 'small-games', READY = './offline-ready', MENUS = ['index.html', 'kids/index.html'], WAIT = 3500;
const HOME = new URL('./', self.location).href, full = (path, from = HOME) => new URL(path, from).href;
const tidy = url => { const u = new URL(url); u.hash = ''; if (u.pathname.endsWith('/')) u.pathname += 'index.html'; if (u.pathname.endsWith('.html')) u.search = ''; return u.href; };

async function fetchText(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${r.status} ${url}`); return [r.clone(), await r.text()]; }
const links = (html, from, wanted) => [...html.matchAll(/(?:href|src)="([^"#]+)"/g)].map(m => full(m[1], from)).filter(u => u.startsWith(HOME) && wanted.test(u));

let busy = null;
const collect = () => busy ||= (async () => {
  const cache = await caches.open(STORE), keep = new Set([full(READY)]), pages = new Set(MENUS.map(p => full(p)));
  for (const menu of [...pages]) for (const u of links((await fetchText(menu))[1], menu, /\.html$/)) pages.add(tidy(u));
  const list = [...pages], saved = new Map();
  const asset = u => { if (!saved.has(u)) saved.set(u, (async () => { keep.add(u); if (/[?]v=/.test(u) && await cache.match(u)) return; const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); await cache.put(u, r); })()); return saved.get(u); };
  const one = async page => { // a page is stored only once everything it needs is
    const [copy, html] = await fetchText(page); await Promise.all(links(html, page, /\.(js|css|png|webmanifest)([?]|$)/).map(asset)); keep.add(page); await cache.put(page, copy);
  };
  await Promise.all(Array.from({ length: 5 }, async () => { while (list.length) await one(list.shift()); }));
  for (const r of await cache.keys()) if (!keep.has(r.url)) await cache.delete(r);
  await cache.put(full(READY), new Response(String(pages.size - MENUS.length)));
  for (const c of await self.clients.matchAll()) c.postMessage({ offline: true });
})().finally(() => { busy = null; });

addEventListener('install', () => self.skipWaiting());
addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// The menu asks for a copy when there isn't one yet.
addEventListener('message', e => { if (e.data === 'collect') e.waitUntil(caches.match(full(READY)).then(r => r || collect()).catch(() => {})); });

// Pages: the newest version when online, the saved one when offline or on a very slow connection.
async function page(e) {
  const url = tidy(e.request.url), cache = await caches.open(STORE), old = await cache.match(url);
  const fresh = fetch(e.request).then(async r => {
    if (r.ok) { const copy = r.clone(), now = r.clone(); if (MENUS.some(m => url === full(m))) { const text = await copy.text(); if (old && await old.clone().text() !== text) e.waitUntil(collect().catch(() => {})); } await cache.put(url, now); }
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  if (!old) return fresh;
  return Promise.race([fresh, new Promise((_, no) => setTimeout(no, WAIT))]).catch(() => old.clone());
}
// Everything else has a version number in its address, so a saved copy is always the right one.
async function file(request) {
  const cache = await caches.open(STORE), old = await cache.match(request.url); if (old) return old;
  try { const r = await fetch(request); if (r.ok) await cache.put(request.url, r.clone()); return r; } catch (err) { const near = await cache.match(request.url, { ignoreSearch: true }); if (near) return near; throw err; }
}
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HOME)) return;
  if (e.request.mode === 'navigate' || /(\/|\.html)$/.test(u.pathname)) e.respondWith(page(e)); else if (/\.(js|css|png|webmanifest)$/.test(u.pathname) && !u.pathname.endsWith('/sw.js')) e.respondWith(file(e.request));
});
