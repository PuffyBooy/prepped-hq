CREATE TABLE "einladung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mail" text NOT NULL,
	"rolle_id" uuid NOT NULL,
	"bereiche" text[],
	"bis" timestamp with time zone,
	"token_hash" text NOT NULL,
	"gueltig_bis" timestamp with time zone NOT NULL,
	"gesendet" timestamp with time zone,
	"angenommen_am" timestamp with time zone,
	"eingeladen_von" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "einladung_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "protokoll" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wer" uuid,
	"wer_name" text NOT NULL,
	"was" text NOT NULL,
	"ziel" text DEFAULT '' NOT NULL,
	"art" text NOT NULL,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zugang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dienst" text NOT NULL,
	"beschreibung" text,
	"konto_id" uuid NOT NULL,
	"besitzer_id" uuid,
	"rolle_dort" text NOT NULL,
	"seit" timestamp with time zone DEFAULT now() NOT NULL,
	"bis" timestamp with time zone,
	"verwaltet_in" text,
	"geprueft_am" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "anmeldeweg" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"konto_ref" text NOT NULL,
	"anbieter" text NOT NULL,
	"konto_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_bis" timestamp with time zone,
	"refresh_token_bis" timestamp with time zone,
	"scope" text,
	"passwort_hash" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bestaetigung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kennung" text NOT NULL,
	"wert" text NOT NULL,
	"laeuft_ab" timestamp with time zone NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bremse" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schluessel" text NOT NULL,
	"anzahl" integer NOT NULL,
	"letzte_anfrage" bigint NOT NULL,
	CONSTRAINT "bremse_schluessel_unique" UNIQUE("schluessel")
);
--> statement-breakpoint
CREATE TABLE "konto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"mail" text NOT NULL,
	"mail_bestaetigt" boolean DEFAULT false NOT NULL,
	"bild" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	"zfa_an" boolean DEFAULT false NOT NULL,
	"rolle_id" uuid,
	"bereiche" jsonb,
	"bis" timestamp with time zone,
	"farbe" text DEFAULT '#e9e9e1' NOT NULL,
	"status" text DEFAULT 'aktiv' NOT NULL,
	CONSTRAINT "konto_mail_unique" UNIQUE("mail")
);
--> statement-breakpoint
CREATE TABLE "passkey" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text,
	"public_key" text NOT NULL,
	"konto_id" uuid NOT NULL,
	"credential_id" text NOT NULL,
	"zaehler" integer NOT NULL,
	"geraetetyp" text NOT NULL,
	"gesichert" boolean NOT NULL,
	"transporte" text,
	"erstellt_am" timestamp with time zone DEFAULT now(),
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "rolle" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schluessel" text,
	"name" text NOT NULL,
	"eigen" boolean DEFAULT false NOT NULL,
	"gesperrt" boolean DEFAULT false NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rolle_schluessel_unique" UNIQUE("schluessel"),
	CONSTRAINT "rolle_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "rolle_recht" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rolle_id" uuid NOT NULL,
	"bereich" text NOT NULL,
	"stufe" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_sitzung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"laeuft_ab" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"zuletzt" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" text,
	"geraet" text,
	"konto_id" uuid NOT NULL,
	CONSTRAINT "team_sitzung_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "zweiter_faktor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"geheimnis" text NOT NULL,
	"ersatzcodes" text NOT NULL,
	"konto_id" uuid NOT NULL,
	"bestaetigt" boolean DEFAULT true NOT NULL,
	"fehlversuche" integer DEFAULT 0 NOT NULL,
	"gesperrt_bis" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "einladung" ADD CONSTRAINT "einladung_rolle_id_rolle_id_fk" FOREIGN KEY ("rolle_id") REFERENCES "public"."rolle"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "einladung" ADD CONSTRAINT "einladung_eingeladen_von_konto_id_fk" FOREIGN KEY ("eingeladen_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protokoll" ADD CONSTRAINT "protokoll_wer_konto_id_fk" FOREIGN KEY ("wer") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zugang" ADD CONSTRAINT "zugang_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zugang" ADD CONSTRAINT "zugang_besitzer_id_konto_id_fk" FOREIGN KEY ("besitzer_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anmeldeweg" ADD CONSTRAINT "anmeldeweg_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "konto" ADD CONSTRAINT "konto_rolle_id_rolle_id_fk" FOREIGN KEY ("rolle_id") REFERENCES "public"."rolle"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rolle_recht" ADD CONSTRAINT "rolle_recht_rolle_id_rolle_id_fk" FOREIGN KEY ("rolle_id") REFERENCES "public"."rolle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_sitzung" ADD CONSTRAINT "team_sitzung_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zweiter_faktor" ADD CONSTRAINT "zweiter_faktor_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "protokoll_zeit_idx" ON "protokoll" USING btree ("zeit");--> statement-breakpoint
CREATE UNIQUE INDEX "rolle_recht_eindeutig" ON "rolle_recht" USING btree ("rolle_id","bereich");--> statement-breakpoint
CREATE INDEX "team_sitzung_konto_idx" ON "team_sitzung" USING btree ("konto_id");