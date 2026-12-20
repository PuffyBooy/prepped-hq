CREATE TABLE "antwort_vorlage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titel" text NOT NULL,
	"text" text NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "antwort_vorlage_titel_unique" UNIQUE("titel")
);
--> statement-breakpoint
CREATE TABLE "postfach_adresse" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adresse" text NOT NULL,
	"art" text DEFAULT 'team' NOT NULL,
	"stalwart_id" text,
	"brevo_absender" text,
	"weiterleitung" text,
	"status" text DEFAULT 'aktiv' NOT NULL,
	"fehler" text,
	"jmap_stand" text,
	"zuletzt_abgeholt_am" timestamp with time zone,
	"speicher_mb" integer,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "postfach_adresse_adresse_unique" UNIQUE("adresse")
);
--> statement-breakpoint
CREATE TABLE "postfach_einrichtung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adresse_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"bis" timestamp with time zone NOT NULL,
	"benutzt_am" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "postfach_einrichtung_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "postfach_gespraech" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quelle" text DEFAULT 'mail' NOT NULL,
	"adresse_id" uuid,
	"extern_id" text,
	"betreff" text DEFAULT '(ohne Betreff)' NOT NULL,
	"kategorie" text DEFAULT 'sonstiges' NOT NULL,
	"prio" text DEFAULT 'mittel' NOT NULL,
	"zust_id" uuid,
	"status" text DEFAULT 'offen' NOT NULL,
	"von_name" text DEFAULT '' NOT NULL,
	"von_adresse" text DEFAULT '' NOT NULL,
	"prepped_konto_ref" text,
	"verknuepft_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"letzter_eingang_am" timestamp with time zone DEFAULT now() NOT NULL,
	"erledigt_am" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "postfach_nachricht" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gespraech_id" uuid NOT NULL,
	"richtung" text NOT NULL,
	"message_id" text,
	"in_reply_to" text,
	"jmap_id" text,
	"adresse_id" uuid,
	"von" text DEFAULT '' NOT NULL,
	"an" text DEFAULT '' NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"html" text,
	"intern" boolean DEFAULT false NOT NULL,
	"autor_id" uuid,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "postfach_signatur" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adresse_id" uuid NOT NULL,
	"vorlage" text NOT NULL,
	"name" text NOT NULL,
	"rolle" text DEFAULT '' NOT NULL,
	"telefon" text DEFAULT '' NOT NULL,
	"gross_html" text NOT NULL,
	"kompakt_html" text NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "postfach_signatur_adresse_id_unique" UNIQUE("adresse_id")
);
--> statement-breakpoint
CREATE TABLE "postfach_zugriff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adresse_id" uuid NOT NULL,
	"konto_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "postfach_einrichtung" ADD CONSTRAINT "postfach_einrichtung_adresse_id_postfach_adresse_id_fk" FOREIGN KEY ("adresse_id") REFERENCES "public"."postfach_adresse"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_gespraech" ADD CONSTRAINT "postfach_gespraech_adresse_id_postfach_adresse_id_fk" FOREIGN KEY ("adresse_id") REFERENCES "public"."postfach_adresse"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_gespraech" ADD CONSTRAINT "postfach_gespraech_zust_id_konto_id_fk" FOREIGN KEY ("zust_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_nachricht" ADD CONSTRAINT "postfach_nachricht_gespraech_id_postfach_gespraech_id_fk" FOREIGN KEY ("gespraech_id") REFERENCES "public"."postfach_gespraech"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_nachricht" ADD CONSTRAINT "postfach_nachricht_adresse_id_postfach_adresse_id_fk" FOREIGN KEY ("adresse_id") REFERENCES "public"."postfach_adresse"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_nachricht" ADD CONSTRAINT "postfach_nachricht_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_signatur" ADD CONSTRAINT "postfach_signatur_adresse_id_postfach_adresse_id_fk" FOREIGN KEY ("adresse_id") REFERENCES "public"."postfach_adresse"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_zugriff" ADD CONSTRAINT "postfach_zugriff_adresse_id_postfach_adresse_id_fk" FOREIGN KEY ("adresse_id") REFERENCES "public"."postfach_adresse"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postfach_zugriff" ADD CONSTRAINT "postfach_zugriff_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "postfach_gespraech_status_idx" ON "postfach_gespraech" USING btree ("status","letzter_eingang_am");--> statement-breakpoint
CREATE INDEX "postfach_gespraech_adresse_idx" ON "postfach_gespraech" USING btree ("adresse_id");--> statement-breakpoint
CREATE INDEX "postfach_gespraech_zust_idx" ON "postfach_gespraech" USING btree ("zust_id");--> statement-breakpoint
CREATE UNIQUE INDEX "postfach_gespraech_extern_idx" ON "postfach_gespraech" USING btree ("quelle","extern_id") WHERE "postfach_gespraech"."extern_id" is not null;--> statement-breakpoint
CREATE INDEX "postfach_nachricht_gespraech_idx" ON "postfach_nachricht" USING btree ("gespraech_id","zeit");--> statement-breakpoint
CREATE INDEX "postfach_nachricht_msgid_idx" ON "postfach_nachricht" USING btree ("message_id");--> statement-breakpoint
CREATE UNIQUE INDEX "postfach_nachricht_eindeutig" ON "postfach_nachricht" USING btree ("adresse_id","message_id") WHERE "postfach_nachricht"."message_id" is not null and "postfach_nachricht"."adresse_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "postfach_zugriff_eindeutig" ON "postfach_zugriff" USING btree ("adresse_id","konto_id");