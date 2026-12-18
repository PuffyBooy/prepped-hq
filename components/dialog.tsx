"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Gemeinsame Hülle für Dialog (Mitte) und Seitenpanel (rechts) auf Basis des nativen <dialog>-Elements:
 * Fokus-Falle, Escape und Hintergrund kommen vom Browser. Klick auf den Hintergrund schließt.
 */
function Huelle({
  art,
  offen,
  beiSchliessen,
  titel,
  children,
  fuss,
}: {
  art: "dialog" | "panel";
  offen: boolean;
  beiSchliessen: () => void;
  titel: string;
  children: ReactNode;
  fuss?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titelId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (offen && !el.open) el.showModal();
    if (!offen && el.open) el.close();
  }, [offen]);

  // Hat der Inhalt ein Feld mit `data-autofokus`, bekommt es beim Öffnen den Fokus (sonst der erste Knopf des Dialogs)
  useEffect(() => {
    if (offen) ref.current?.querySelector<HTMLElement>("[data-autofokus]")?.focus();
  }, [offen]);

  const kopf = art === "panel" ? "panel-kopf" : "dialog-kopf";
  const inhalt = art === "panel" ? "panel-inhalt" : "dialog-inhalt";

  return (
    <dialog
      ref={ref}
      className={art}
      aria-labelledby={titelId}
      onClose={beiSchliessen}
      onClick={(e) => {
        if (e.target === ref.current) beiSchliessen();
      }}
    >
      <div className={kopf}>
        <h2 id={titelId}>{titel}</h2>
        <button type="button" className="kn" onClick={beiSchliessen} aria-label="Schließen">
          Schließen
        </button>
      </div>
      <div className={inhalt}>{children}</div>
      {fuss ? <div className="dialog-fuss">{fuss}</div> : null}
    </dialog>
  );
}

export function Dialog(props: Omit<Parameters<typeof Huelle>[0], "art">) {
  return <Huelle art="dialog" {...props} />;
}

export function Seitenpanel(props: Omit<Parameters<typeof Huelle>[0], "art">) {
  return <Huelle art="panel" {...props} />;
}
