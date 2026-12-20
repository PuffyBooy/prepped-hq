CREATE TABLE "meldung_bearbeitung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prepped_meldung_ref" text NOT NULL,
	"nummer" text DEFAULT '' NOT NULL,
	"gemeldet_am" timestamp with time zone NOT NULL,
	"zust_id" uuid,
	"uebernommen_am" timestamp with time zone,
	"entscheidung" text,
	"entschieden_am" timestamp with time zone,
	"entschieden_von" uuid,
	"grund" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meldung_bearbeitung_prepped_meldung_ref_unique" UNIQUE("prepped_meldung_ref")
);
--> statement-breakpoint
CREATE TABLE "roadmap_thema" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titel" text NOT NULL,
	"beschreibung" text DEFAULT '' NOT NULL,
	"zeitraum" text NOT NULL,
	"status" text DEFAULT 'geplant' NOT NULL,
	"zust_id" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roadmap_thema_aufgabe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thema_id" uuid NOT NULL,
	"aufgabe_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schule_anfrage_entscheidung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anfrage_ref" text NOT NULL,
	"entscheidung" text DEFAULT 'offen' NOT NULL,
	"zust_id" uuid,
	"schule_kontakt_id" uuid,
	"grund" text,
	"von_id" uuid,
	"am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schule_anfrage_entscheidung_anfrage_ref_unique" UNIQUE("anfrage_ref")
);
--> statement-breakpoint
CREATE TABLE "schule_kontakt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prepped_schule_id" text,
	"schul_anfrage_id" text,
	"name" text NOT NULL,
	"ort" text DEFAULT '' NOT NULL,
	"schulform" text DEFAULT 'andere' NOT NULL,
	"bundesland" text DEFAULT '' NOT NULL,
	"ansprechperson" text DEFAULT '' NOT NULL,
	"funktion" text DEFAULT '' NOT NULL,
	"kontakt_mail" text DEFAULT '' NOT NULL,
	"quelle" text DEFAULT 'formular' NOT NULL,
	"status" text DEFAULT 'angefragt' NOT NULL,
	"zust_id" uuid,
	"naechster_schritt" text DEFAULT '' NOT NULL,
	"faellig" date,
	"frist_id" uuid,
	"postfach_gespraech_id" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schule_verlauf" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schule_kontakt_id" uuid NOT NULL,
	"art" text DEFAULT 'notiz' NOT NULL,
	"text" text NOT NULL,
	"autor_id" uuid,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wunsch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"text" text NOT NULL,
	"rolle" text DEFAULT 'unbekannt' NOT NULL,
	"quelle" text DEFAULT 'team' NOT NULL,
	"stimmen" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'neu' NOT NULL,
	"thema_id" uuid,
	"aufgabe_id" uuid,
	"begruendung" text,
	"extern_id" text,
	"erfasst_von" uuid,
	"live_am" timestamp with time zone,
	"live_gemeldet_am" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meldung_bearbeitung" ADD CONSTRAINT "meldung_bearbeitung_zust_id_konto_id_fk" FOREIGN KEY ("zust_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meldung_bearbeitung" ADD CONSTRAINT "meldung_bearbeitung_entschieden_von_konto_id_fk" FOREIGN KEY ("entschieden_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_thema" ADD CONSTRAINT "roadmap_thema_zust_id_konto_id_fk" FOREIGN KEY ("zust_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_thema_aufgabe" ADD CONSTRAINT "roadmap_thema_aufgabe_thema_id_roadmap_thema_id_fk" FOREIGN KEY ("thema_id") REFERENCES "public"."roadmap_thema"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_thema_aufgabe" ADD CONSTRAINT "roadmap_thema_aufgabe_aufgabe_id_aufgabe_id_fk" FOREIGN KEY ("aufgabe_id") REFERENCES "public"."aufgabe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schule_anfrage_entscheidung" ADD CONSTRAINT "schule_anfrage_entscheidung_zust_id_konto_id_fk" FOREIGN KEY ("zust_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schule_anfrage_entscheidung" ADD CONSTRAINT "schule_anfrage_entscheidung_schule_kontakt_id_schule_kontakt_id_fk" FOREIGN KEY ("schule_kontakt_id") REFERENCES "public"."schule_kontakt"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schule_anfrage_entscheidung" ADD CONSTRAINT "schule_anfrage_entscheidung_von_id_konto_id_fk" FOREIGN KEY ("von_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schule_kontakt" ADD CONSTRAINT "schule_kontakt_zust_id_konto_id_fk" FOREIGN KEY ("zust_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schule_kontakt" ADD CONSTRAINT "schule_kontakt_frist_id_frist_id_fk" FOREIGN KEY ("frist_id") REFERENCES "public"."frist"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schule_verlauf" ADD CONSTRAINT "schule_verlauf_schule_kontakt_id_schule_kontakt_id_fk" FOREIGN KEY ("schule_kontakt_id") REFERENCES "public"."schule_kontakt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schule_verlauf" ADD CONSTRAINT "schule_verlauf_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wunsch" ADD CONSTRAINT "wunsch_thema_id_roadmap_thema_id_fk" FOREIGN KEY ("thema_id") REFERENCES "public"."roadmap_thema"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wunsch" ADD CONSTRAINT "wunsch_aufgabe_id_aufgabe_id_fk" FOREIGN KEY ("aufgabe_id") REFERENCES "public"."aufgabe"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wunsch" ADD CONSTRAINT "wunsch_erfasst_von_konto_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meldung_bearbeitung_zust_idx" ON "meldung_bearbeitung" USING btree ("zust_id");--> statement-breakpoint
CREATE UNIQUE INDEX "roadmap_thema_aufgabe_eindeutig" ON "roadmap_thema_aufgabe" USING btree ("thema_id","aufgabe_id");--> statement-breakpoint
CREATE INDEX "schule_kontakt_status_idx" ON "schule_kontakt" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "schule_kontakt_anfrage_idx" ON "schule_kontakt" USING btree ("schul_anfrage_id") WHERE "schule_kontakt"."schul_anfrage_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "schule_kontakt_prepped_idx" ON "schule_kontakt" USING btree ("prepped_schule_id") WHERE "schule_kontakt"."prepped_schule_id" is not null;--> statement-breakpoint
CREATE INDEX "schule_verlauf_schule_idx" ON "schule_verlauf" USING btree ("schule_kontakt_id","zeit");--> statement-breakpoint
CREATE INDEX "wunsch_status_idx" ON "wunsch" USING btree ("status","stimmen");--> statement-breakpoint
CREATE UNIQUE INDEX "wunsch_extern_idx" ON "wunsch" USING btree ("extern_id") WHERE "wunsch"."extern_id" is not null;