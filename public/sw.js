/*
 * Service Worker von Prepped HQ. Er tut genau eins: Ist das Netz weg, zeigt er statt der Browser-Fehlerseite
 * den Hinweis aus /offline.html. Er speichert KEINE Seiten, KEINE Daten und KEINE Antworten des Servers
 * (Datenschutz: Chat, Mails und Aufgaben liegen nie im Browser-Speicher). Nur die Offline-Seite selbst wird beim
 * Installieren abgelegt. Alle anderen Anfragen gehen unverändert ans Netz.
 */
const OFFLINE = "/offline.html";
const SPEICHER = "hq-offline-v1";

self.addEventListener("install", (ereignis) => {
  ereignis.waitUntil(caches.open(SPEICHER).then((speicher) => speicher.add(new Request(OFFLINE, { cache: "reload" }))));
  self.skipWaiting();
});

self.addEventListener("activate", (ereignis) => {
  ereignis.waitUntil(
    caches
      .keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== SPEICHER).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (ereignis) => {
  const anfrage = ereignis.request;
  // Nur das Laden einer Seite, und nur wenn das Netz fehlt. Alles andere (Daten, Echtzeit, Dateien) nie anfassen.
  if (anfrage.mode !== "navigate") return;
  ereignis.respondWith(fetch(anfrage).catch(() => caches.open(SPEICHER).then((s) => s.match(OFFLINE)).then((r) => r || Response.error())));
});
