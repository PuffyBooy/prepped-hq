CREATE TABLE "marke_datei" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"motiv" text NOT NULL,
	"name" text NOT NULL,
	"art" text DEFAULT 'foto' NOT NULL,
	"kanal" text DEFAULT 'instagram' NOT NULL,
	"lizenz" text DEFAULT 'eigen' NOT NULL,
	"freigabe" text DEFAULT 'wartet' NOT NULL,
	"freigegeben_von" uuid,
	"mime" text NOT NULL,
	"groesse" bigint NOT NULL,
	"pfad" text NOT NULL,
	"hochgeladen_von" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marke_vorlage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"format" text DEFAULT '' NOT NULL,
	"hinweis" text DEFAULT '' NOT NULL,
	"link" text NOT NULL,
	"post_format" text DEFAULT 'reel' NOT NULL,
	"reihenfolge" integer DEFAULT 0 NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_datei" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"hochgeladen_von" uuid,
	"name" text NOT NULL,
	"mime" text NOT NULL,
	"groesse" bigint NOT NULL,
	"pfad" text NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_idee" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titel" text NOT NULL,
	"quelle" text DEFAULT '' NOT NULL,
	"autor_id" uuid,
	"stimmen" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'offen' NOT NULL,
	"post_id" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_idee_stimme" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idee_id" uuid NOT NULL,
	"konto_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_kanal_post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"kanal" text NOT NULL,
	"buffer_id" text,
	"status" text DEFAULT 'offen' NOT NULL,
	"fehler" text,
	"kennzahlen_json" text,
	"veroeffentlicht_am" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "social_kommentar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"autor_id" uuid,
	"text" text NOT NULL,
	"system" boolean DEFAULT false NOT NULL,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nummer" integer GENERATED ALWAYS AS IDENTITY (sequence name "social_post_nummer_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 200 CACHE 1),
	"titel" text NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"hashtags" text DEFAULT '' NOT NULL,
	"format" text DEFAULT 'reel' NOT NULL,
	"status" text DEFAULT 'entwurf' NOT NULL,
	"zust_id" uuid,
	"grafik_von" uuid,
	"freigabe_von" uuid,
	"freigabe_am" timestamp with time zone,
	"freigabe_pruefsumme" text,
	"geplant_fuer" timestamp with time zone,
	"aenderung_text" text,
	"aufgabe_id" uuid,
	"erstellt_von" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wissen_favorit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seite_id" uuid NOT NULL,
	"konto_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wissen_kommentar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seite_id" uuid NOT NULL,
	"autor_id" uuid,
	"text" text NOT NULL,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wissen_seite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titel" text NOT NULL,
	"pfad" text NOT NULL,
	"bereich" text DEFAULT 'firma' NOT NULL,
	"sichtbar_fuer" text DEFAULT 'alle' NOT NULL,
	"inhalt_md" text DEFAULT '' NOT NULL,
	"autor_id" uuid,
	"geaendert_von" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	"suchtext" "tsvector" GENERATED ALWAYS AS (to_tsvector('german', coalesce("titel", '') || ' ' || coalesce("inhalt_md", ''))) STORED
);
--> statement-breakpoint
CREATE TABLE "wissen_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seite_id" uuid NOT NULL,
	"nr" integer NOT NULL,
	"titel" text NOT NULL,
	"inhalt_md" text NOT NULL,
	"autor_id" uuid,
	"hinweis" text DEFAULT '' NOT NULL,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "marke_datei" ADD CONSTRAINT "marke_datei_freigegeben_von_konto_id_fk" FOREIGN KEY ("freigegeben_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marke_datei" ADD CONSTRAINT "marke_datei_hochgeladen_von_konto_id_fk" FOREIGN KEY ("hochgeladen_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_datei" ADD CONSTRAINT "social_datei_post_id_social_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."social_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_datei" ADD CONSTRAINT "social_datei_hochgeladen_von_konto_id_fk" FOREIGN KEY ("hochgeladen_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_idee" ADD CONSTRAINT "social_idee_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_idee" ADD CONSTRAINT "social_idee_post_id_social_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."social_post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_idee_stimme" ADD CONSTRAINT "social_idee_stimme_idee_id_social_idee_id_fk" FOREIGN KEY ("idee_id") REFERENCES "public"."social_idee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_idee_stimme" ADD CONSTRAINT "social_idee_stimme_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_kanal_post" ADD CONSTRAINT "social_kanal_post_post_id_social_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."social_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_kommentar" ADD CONSTRAINT "social_kommentar_post_id_social_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."social_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_kommentar" ADD CONSTRAINT "social_kommentar_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_post" ADD CONSTRAINT "social_post_zust_id_konto_id_fk" FOREIGN KEY ("zust_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_post" ADD CONSTRAINT "social_post_grafik_von_konto_id_fk" FOREIGN KEY ("grafik_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_post" ADD CONSTRAINT "social_post_freigabe_von_konto_id_fk" FOREIGN KEY ("freigabe_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_post" ADD CONSTRAINT "social_post_aufgabe_id_aufgabe_id_fk" FOREIGN KEY ("aufgabe_id") REFERENCES "public"."aufgabe"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_post" ADD CONSTRAINT "social_post_erstellt_von_konto_id_fk" FOREIGN KEY ("erstellt_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_favorit" ADD CONSTRAINT "wissen_favorit_seite_id_wissen_seite_id_fk" FOREIGN KEY ("seite_id") REFERENCES "public"."wissen_seite"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_favorit" ADD CONSTRAINT "wissen_favorit_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_kommentar" ADD CONSTRAINT "wissen_kommentar_seite_id_wissen_seite_id_fk" FOREIGN KEY ("seite_id") REFERENCES "public"."wissen_seite"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_kommentar" ADD CONSTRAINT "wissen_kommentar_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_seite" ADD CONSTRAINT "wissen_seite_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_seite" ADD CONSTRAINT "wissen_seite_geaendert_von_konto_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_version" ADD CONSTRAINT "wissen_version_seite_id_wissen_seite_id_fk" FOREIGN KEY ("seite_id") REFERENCES "public"."wissen_seite"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wissen_version" ADD CONSTRAINT "wissen_version_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "marke_datei_freigabe_idx" ON "marke_datei" USING btree ("freigabe");--> statement-breakpoint
CREATE INDEX "social_datei_post_idx" ON "social_datei" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "social_idee_status_idx" ON "social_idee" USING btree ("status","stimmen");--> statement-breakpoint
CREATE UNIQUE INDEX "social_idee_stimme_eindeutig" ON "social_idee_stimme" USING btree ("idee_id","konto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "social_kanal_post_eindeutig" ON "social_kanal_post" USING btree ("post_id","kanal");--> statement-breakpoint
CREATE INDEX "social_kommentar_post_idx" ON "social_kommentar" USING btree ("post_id","zeit");--> statement-breakpoint
CREATE UNIQUE INDEX "social_post_nummer_eindeutig" ON "social_post" USING btree ("nummer");--> statement-breakpoint
CREATE INDEX "social_post_status_idx" ON "social_post" USING btree ("status","geplant_fuer");--> statement-breakpoint
CREATE INDEX "social_post_grafik_idx" ON "social_post" USING btree ("grafik_von");--> statement-breakpoint
CREATE UNIQUE INDEX "wissen_favorit_eindeutig" ON "wissen_favorit" USING btree ("seite_id","konto_id");--> statement-breakpoint
CREATE INDEX "wissen_kommentar_seite_idx" ON "wissen_kommentar" USING btree ("seite_id","zeit");--> statement-breakpoint
CREATE UNIQUE INDEX "wissen_seite_pfad_eindeutig" ON "wissen_seite" USING btree ("pfad");--> statement-breakpoint
CREATE INDEX "wissen_seite_bereich_idx" ON "wissen_seite" USING btree ("bereich");--> statement-breakpoint
CREATE INDEX "wissen_seite_suche_idx" ON "wissen_seite" USING gin ("suchtext");--> statement-breakpoint
CREATE UNIQUE INDEX "wissen_version_eindeutig" ON "wissen_version" USING btree ("seite_id","nr");