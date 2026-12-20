CREATE TABLE "dsgvo_frist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anfrage_ref" text NOT NULL,
	"art" text NOT NULL,
	"eingang_am" timestamp with time zone NOT NULL,
	"frist_am" date NOT NULL,
	"erledigt_am" timestamp with time zone,
	"aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dsgvo_frist_anfrage_ref_unique" UNIQUE("anfrage_ref")
);
--> statement-breakpoint
CREATE TABLE "kennzahl_speicher" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schluessel" text NOT NULL,
	"wert_json" text NOT NULL,
	"stand" timestamp with time zone NOT NULL,
	"geholt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"beispiel" boolean DEFAULT false NOT NULL,
	CONSTRAINT "kennzahl_speicher_schluessel_unique" UNIQUE("schluessel")
);
--> statement-breakpoint
CREATE TABLE "notfall_einsicht" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prepped_konto_ref" text NOT NULL,
	"konto_nummer" text DEFAULT '' NOT NULL,
	"grund" text NOT NULL,
	"von_id" uuid,
	"von_name" text NOT NULL,
	"gestartet_am" timestamp with time zone DEFAULT now() NOT NULL,
	"bis" timestamp with time zone NOT NULL,
	"beendet_am" timestamp with time zone,
	"prepped_einsicht_id" text,
	"admin_pfad" text
);
--> statement-breakpoint
CREATE TABLE "prepped_alarm" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schluessel" text NOT NULL,
	"zeitraum" text NOT NULL,
	"gesendet_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zahlen_grenze" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schluessel" text NOT NULL,
	"wert" double precision NOT NULL,
	"geaendert_von" uuid,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zahlen_grenze_schluessel_unique" UNIQUE("schluessel")
);
--> statement-breakpoint
ALTER TABLE "notfall_einsicht" ADD CONSTRAINT "notfall_einsicht_von_id_konto_id_fk" FOREIGN KEY ("von_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zahlen_grenze" ADD CONSTRAINT "zahlen_grenze_geaendert_von_konto_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notfall_einsicht_konto_idx" ON "notfall_einsicht" USING btree ("prepped_konto_ref");--> statement-breakpoint
CREATE INDEX "notfall_einsicht_zeit_idx" ON "notfall_einsicht" USING btree ("gestartet_am");--> statement-breakpoint
CREATE UNIQUE INDEX "prepped_alarm_eindeutig" ON "prepped_alarm" USING btree ("schluessel","zeitraum");