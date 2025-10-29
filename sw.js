/* Service Worker para Inventario Pro */

const CACHE_NAME = 'inventario-pro-cache-v1';
const STATIC_ASSETS = [
    './', // Alias para index.html
    './index.html',
    './styles.css',
    './app.js',
    './manifest.webmanifest',
    './icon-192.png',
    './icon-512.png',
    './logo.png' // Asegúrate de tener tu logo.png en la misma carpeta
];

// URLs de CDN que queremos intentar cachear (Network First)
const CDN_URLS = [
    'https://fonts.googleapis.com/',
    'https://fonts.gstatic.com/',
    'https://cdn.tailwindcss.com/',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/',
    'https://cdnjs.cloudflare.com/ajax/libs/xlsx/',
    'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/',
    'https://unpkg.com/html5-qrcode',
    'https://cdnjs.cloudflare.com/ajax/libs/jszip/',
    'https://cdn.jsdelivr.net/npm/interactjs/'
];

// Evento 'install': Se ejecuta cuando el SW se instala por primera vez.
// Aquí cacheamos los archivos estáticos principales de la app.
self.addEventListener('install', event => {
    console.log('[SW] Instalando...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                console.log('[SW] Cacheando archivos estáticos iniciales');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => {
                console.log('[SW] Archivos estáticos cacheados con éxito.');
                return self.skipWaiting(); // Activa el SW inmediatamente
            })
            .catch(error => {
                console.error('[SW] Fallo al cachear archivos estáticos:', error);
            })
    );
});

// Evento 'activate': Se ejecuta cuando el SW se activa (después de 'install' o al actualizar).
// Aquí limpiamos cachés antiguas si las hubiera.
self.addEventListener('activate', event => {
    console.log('[SW] Activando...');
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        console.log('[SW] Limpiando caché antigua:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => self.clients.claim()) // Toma control de las páginas abiertas
    );
});

// Evento 'fetch': Se ejecuta cada vez que la app intenta obtener un recurso (archivo, API, etc.).
// Aquí decidimos si servir desde la caché o desde la red.
self.addEventListener('fetch', event => {
    const requestUrl = new URL(event.request.url);

    // Estrategia: Cache First para nuestros archivos locales
    if (STATIC_ASSETS.includes(requestUrl.pathname) || requestUrl.origin === self.location.origin) {
        event.respondWith(
            caches.match(event.request).then(cachedResponse => {
                // Si está en caché, lo devolvemos
                if (cachedResponse) {
                    // console.log('[SW] Sirviendo desde caché:', event.request.url);
                    return cachedResponse;
                }
                // Si no está, lo pedimos a la red, lo guardamos en caché y lo devolvemos
                // console.log('[SW] Pidiendo a la red (y cacheando):', event.request.url);
                return fetch(event.request).then(networkResponse => {
                    return caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, networkResponse.clone());
                        return networkResponse;
                    });
                }).catch(error => {
                     console.error('[SW] Error al buscar en red (Cache First):', error);
                     // Podríamos devolver una página offline genérica aquí si quisiéramos
                });
            })
        );
    }
    // Estrategia: Network First para CDNs (prioriza la versión más nueva si hay red)
    else if (CDN_URLS.some(cdnUrl => requestUrl.href.startsWith(cdnUrl))) {
         event.respondWith(
            fetch(event.request)
                .then(networkResponse => {
                    // Si la red responde, actualizamos la caché y devolvemos la respuesta
                    // console.log('[SW] Sirviendo desde red (y actualizando caché CDN):', event.request.url);
                    return caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, networkResponse.clone());
                        return networkResponse;
                    });
                })
                .catch(error => {
                    // Si la red falla, intentamos servir desde la caché
                    // console.log('[SW] Red falló para CDN, intentando caché:', event.request.url);
                    return caches.match(event.request).then(cachedResponse => {
                        if (cachedResponse) {
                            return cachedResponse;
                        }
                        // Si tampoco está en caché, simplemente falla (el navegador mostrará el error)
                         console.error('[SW] Error al buscar en red y caché (Network First):', error);
                    });
                })
        );
    }
    // Para otras solicitudes (que no sean nuestros archivos ni CDNs), simplemente las dejamos pasar
    // else {
    //     console.log('[SW] Dejando pasar solicitud:', event.request.url);
    // }
});