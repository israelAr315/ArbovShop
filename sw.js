const APP_VERSION = '1.0.0';
const CACHE_NAME = `arbovshop-cache-v${APP_VERSION}`;
const ASSETS_TO_CACHE = ['./', './index.html', './styles.css', './app.js', './manifest.json', './data/prices.json'];

self.addEventListener('install', (e) =&gt; {
  e.waitUntil(caches.open(CACHE_NAME).then((c) =&gt; c.addAll(ASSETS_TO_CACHE)));
});

self.addEventListener('activate', (e) =&gt; {
  e.waitUntil(
    caches.keys().then((keys) =&gt;
      Promise.all(keys.filter((k) =&gt; k.startsWith('arbovshop-cache-') &amp;&amp; k !== CACHE_NAME).map((k) =&gt; caches.delete(k)))
    ).then(() =&gt; self.clients.claim())
  );
});

self.addEventListener('message', (e) =&gt; {
  if (e.data &amp;&amp; e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) =&gt; {
  const url = new URL(e.request.url);
  if (url.hostname.includes('supabase.co')) return;
  if (url.pathname.endsWith('prices.json')) {
    e.respondWith(
      fetch(e.request).then((res) =&gt; {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) =&gt; c.put(e.request, clone));
        return res;
      }).catch(() =&gt; caches.match(e.request))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((cached) =&gt; {
      const net = fetch(e.request).then((res) =&gt; {
        if (res &amp;&amp; res.status === 200 &amp;&amp; e.request.method === 'GET') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) =&gt; c.put(e.request, clone));
        }
        return res;
      }).catch(() =&gt; cached);
      return cached || net;
    })
  );
});