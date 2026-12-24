CREATE TABLE "einrichtung_vorlage" (
	"schluessel" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"titel" text NOT NULL,
	"beschreibung" text NOT NULL,
	"geaendert_von" uuid,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "einrichtung_vorlage" ADD CONSTRAINT "einrichtung_vorlage_geaendert_von_konto_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;