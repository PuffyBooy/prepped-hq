CREATE TABLE "aufgabe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nummer" integer GENERATED ALWAYS AS IDENTITY (sequence name "aufgabe_nummer_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 100 CACHE 1),
	"titel" text NOT NULL,
	"beschreibung" text DEFAULT '' NOT NULL,
	"projekt_id" uuid,
	"kanal_id" uuid,
	"zustaendig_id" uuid,
	"prio" text DEFAULT 'mittel' NOT NULL,
	"status" text DEFAULT 'eingang' NOT NULL,
	"frist" date,
	"quelle" text DEFAULT 'manuell' NOT NULL,
	"quelle_id" uuid,
	"eltern_id" uuid,
	"erstellt_von" uuid,
	"geaendert_von" uuid,
	"letzte_aenderung" text DEFAULT '' NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	"erledigt_am" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "aufgabe_gesehen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aufgabe_id" uuid NOT NULL,
	"konto_id" uuid NOT NULL,
	"gesehen_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aufgabe_kommentar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aufgabe_id" uuid NOT NULL,
	"autor_id" uuid,
	"text" text NOT NULL,
	"system" boolean DEFAULT false NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projekt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'aktiv' NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aufgabe" ADD CONSTRAINT "aufgabe_projekt_id_projekt_id_fk" FOREIGN KEY ("projekt_id") REFERENCES "public"."projekt"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe" ADD CONSTRAINT "aufgabe_kanal_id_kanal_id_fk" FOREIGN KEY ("kanal_id") REFERENCES "public"."kanal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe" ADD CONSTRAINT "aufgabe_zustaendig_id_konto_id_fk" FOREIGN KEY ("zustaendig_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe" ADD CONSTRAINT "aufgabe_eltern_id_aufgabe_id_fk" FOREIGN KEY ("eltern_id") REFERENCES "public"."aufgabe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe" ADD CONSTRAINT "aufgabe_erstellt_von_konto_id_fk" FOREIGN KEY ("erstellt_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe" ADD CONSTRAINT "aufgabe_geaendert_von_konto_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe_gesehen" ADD CONSTRAINT "aufgabe_gesehen_aufgabe_id_aufgabe_id_fk" FOREIGN KEY ("aufgabe_id") REFERENCES "public"."aufgabe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe_gesehen" ADD CONSTRAINT "aufgabe_gesehen_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe_kommentar" ADD CONSTRAINT "aufgabe_kommentar_aufgabe_id_aufgabe_id_fk" FOREIGN KEY ("aufgabe_id") REFERENCES "public"."aufgabe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aufgabe_kommentar" ADD CONSTRAINT "aufgabe_kommentar_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "aufgabe_nummer_eindeutig" ON "aufgabe" USING btree ("nummer");--> statement-breakpoint
CREATE INDEX "aufgabe_zustaendig_idx" ON "aufgabe" USING btree ("zustaendig_id");--> statement-breakpoint
CREATE INDEX "aufgabe_projekt_idx" ON "aufgabe" USING btree ("projekt_id");--> statement-breakpoint
CREATE INDEX "aufgabe_kanal_idx" ON "aufgabe" USING btree ("kanal_id");--> statement-breakpoint
CREATE INDEX "aufgabe_eltern_idx" ON "aufgabe" USING btree ("eltern_id");--> statement-breakpoint
CREATE INDEX "aufgabe_status_idx" ON "aufgabe" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "aufgabe_gesehen_eindeutig" ON "aufgabe_gesehen" USING btree ("aufgabe_id","konto_id");--> statement-breakpoint
CREATE INDEX "aufgabe_kommentar_idx" ON "aufgabe_kommentar" USING btree ("aufgabe_id","erstellt_am");--> statement-breakpoint
CREATE UNIQUE INDEX "projekt_name_eindeutig" ON "projekt" USING btree (lower("name"));