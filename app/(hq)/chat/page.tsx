import { z } from "zod";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { SeitenHinweisServer } from "@/components/seiten-hinweis-server";
import { meineKanaele } from "@/lib/chat/kanaele";
import { istAdminOderOwner, istExtern } from "@/lib/chat/zugriff";
import { darf } from "@/lib/rechte";
import { seitenZugriff } from "@/lib/sitzung";
import { ChatSeite } from "./chat-seite";

export const metadata = { title: "Chat" };
export const dynamic = "force-dynamic";

const uuid = z.string().uuid().optional().catch(undefined);

/**
 * Chat (docs/SEITEN.md): Kanäle und Direktnachrichten links, Verlauf in der Mitte, Thread/Details/Suche im Seitenpanel.
 * Die Seite lädt nur die Liste meiner Kanäle; Verlauf, Details und alles Weitere holt der Browser per Server-Action
 * (jede prüft Mitgliedschaft und Recht selbst). Aus einer Benachrichtigung kommt man mit ?kanal=…&thread=…&nachricht=… hierher.
 */
export default async function Chat({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const person = await seitenZugriff("chat");
  const sp = await searchParams;
  const kanaele = await meineKanaele(person);
  const wunsch = uuid.parse(sp.kanal);
  const start = kanaele.find((k) => k.id === wunsch) ?? kanaele.find((k) => k.name === "general") ?? kanaele[0];
  // Thread und Nachricht nur beachten, wenn der Kanal auch der gewünschte ist (sonst gehören sie zu einem fremden Kanal)
  const passt = Boolean(start && start.id === wunsch);
  const thread = passt ? (uuid.parse(sp.thread) ?? null) : null;
  const nachricht = passt ? (uuid.parse(sp.nachricht) ?? null) : null;

  return (
    <Seitenrahmen seite="Chat">
      <SeitenHinweisServer seite="chat" kontoId={person.konto.id} />
      <h1 className="nur-screenreader">Chat</h1>
      <ChatSeite
        key={`${start?.id ?? "-"}|${thread ?? ""}|${nachricht ?? ""}`}
        ich={{ id: person.konto.id, name: person.konto.name, farbe: person.konto.farbe }}
        moderator={istAdminOderOwner(person)}
        extern={istExtern(person)}
        darfSchreiben={darf(person, "chat", "schreiben")}
        darfAufgaben={darf(person, "aufgaben", "lesen")}
        darfAufgabeAnlegen={darf(person, "aufgaben", "schreiben") && !istExtern(person)}
        kanaeleStart={kanaele}
        anfang={{ kanal: start?.id ?? null, thread, nachricht }}
      />
    </Seitenrahmen>
  );
}
