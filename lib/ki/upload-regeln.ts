/** Reine Regeln für die einmaligen Hochlade-Links der KI (Werkzeug `video_hochladelink`), gut testbar ohne Datenbank */

/** So lange gilt ein Link */
export const UPLOAD_MINUTEN = 30;
/** So viele unbenutzte Links darf eine Person gleichzeitig offen haben (Schutz vor Schleifen) */
export const UPLOAD_MAX_OFFEN = 5;

export const uploadAdresse = (basis: string, token: string): string => `${basis.replace(/\/$/, "")}/api/video-upload/${token}`;

/** Der Befehl, den eine KI mit Shell-Zugang ausführen kann (curl schickt die Datei per PUT, folgt Weiterleitungen nie ins Leere) */
export const curlBeispiel = (adresse: string): string => `curl --fail --silent --show-error -X PUT -H "Content-Type: application/octet-stream" --data-binary @/pfad/zum/video.mp4 "${adresse}"`;

export const uploadLaeuftAb = (jetzt: Date): Date => new Date(jetzt.getTime() + UPLOAD_MINUTEN * 60_000);

/** Ein Link ist nutzbar, solange er nicht benutzt und nicht abgelaufen ist */
export const uploadNutzbar = (u: { bis: Date; benutztAm: Date | null }, jetzt: Date): boolean => u.benutztAm === null && u.bis.getTime() > jetzt.getTime();

/** Range-lose Kopf-Prüfung: Ist die angekündigte Größe schon zu groß? (Das eigentliche Limit gilt beim Schreiben.) */
export const angekuendigtZuGross = (contentLength: string | null, maxBytes: number): boolean => {
  const n = Number(contentLength);
  return contentLength !== null && Number.isFinite(n) && n > maxBytes;
};
