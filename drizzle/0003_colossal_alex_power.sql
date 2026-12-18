CREATE TABLE "anhang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nachricht_id" uuid,
	"kanal_id" uuid NOT NULL,
	"hochgeladen_von" uuid NOT NULL,
	"name" text NOT NULL,
	"mime" text NOT NULL,
	"groesse" bigint NOT NULL,
	"pfad" text NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gespeichert" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"konto_id" uuid NOT NULL,
	"nachricht_id" uuid NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kanal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text,
	"art" text DEFAULT 'kanal' NOT NULL,
	"beschreibung" text DEFAULT '' NOT NULL,
	"privat" boolean DEFAULT false NOT NULL,
	"archiviert" boolean DEFAULT false NOT NULL,
	"standard" text,
	"erstellt_von" uuid,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kanal_mitglied" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kanal_id" uuid NOT NULL,
	"konto_id" uuid NOT NULL,
	"gelesen_bis" timestamp with time zone DEFAULT now() NOT NULL,
	"meldungen" text DEFAULT 'erwaehnungen' NOT NULL,
	"seit" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nachricht" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kanal_id" uuid NOT NULL,
	"autor_id" uuid NOT NULL,
	"text" text NOT NULL,
	"eltern_id" uuid,
	"angeheftet" boolean DEFAULT false NOT NULL,
	"geloest" boolean DEFAULT false NOT NULL,
	"geloescht_am" timestamp with time zone,
	"bearbeitet_am" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"suchtext" "tsvector" GENERATED ALWAYS AS (to_tsvector('german', coalesce("text", ''))) STORED
);
--> statement-breakpoint
CREATE TABLE "nachricht_reaktion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nachricht_id" uuid NOT NULL,
	"konto_id" uuid NOT NULL,
	"zeichen" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "anhang" ADD CONSTRAINT "anhang_nachricht_id_nachricht_id_fk" FOREIGN KEY ("nachricht_id") REFERENCES "public"."nachricht"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anhang" ADD CONSTRAINT "anhang_kanal_id_kanal_id_fk" FOREIGN KEY ("kanal_id") REFERENCES "public"."kanal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anhang" ADD CONSTRAINT "anhang_hochgeladen_von_konto_id_fk" FOREIGN KEY ("hochgeladen_von") REFERENCES "public"."konto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gespeichert" ADD CONSTRAINT "gespeichert_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gespeichert" ADD CONSTRAINT "gespeichert_nachricht_id_nachricht_id_fk" FOREIGN KEY ("nachricht_id") REFERENCES "public"."nachricht"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kanal" ADD CONSTRAINT "kanal_erstellt_von_konto_id_fk" FOREIGN KEY ("erstellt_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kanal_mitglied" ADD CONSTRAINT "kanal_mitglied_kanal_id_kanal_id_fk" FOREIGN KEY ("kanal_id") REFERENCES "public"."kanal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kanal_mitglied" ADD CONSTRAINT "kanal_mitglied_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nachricht" ADD CONSTRAINT "nachricht_kanal_id_kanal_id_fk" FOREIGN KEY ("kanal_id") REFERENCES "public"."kanal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nachricht" ADD CONSTRAINT "nachricht_autor_id_konto_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."konto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nachricht" ADD CONSTRAINT "nachricht_eltern_id_nachricht_id_fk" FOREIGN KEY ("eltern_id") REFERENCES "public"."nachricht"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nachricht_reaktion" ADD CONSTRAINT "nachricht_reaktion_nachricht_id_nachricht_id_fk" FOREIGN KEY ("nachricht_id") REFERENCES "public"."nachricht"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nachricht_reaktion" ADD CONSTRAINT "nachricht_reaktion_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "anhang_nachricht_idx" ON "anhang" USING btree ("nachricht_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gespeichert_eindeutig" ON "gespeichert" USING btree ("konto_id","nachricht_id");--> statement-breakpoint
CREATE UNIQUE INDEX "kanal_name_eindeutig" ON "kanal" USING btree (lower("name")) WHERE "kanal"."art" = 'kanal';--> statement-breakpoint
CREATE UNIQUE INDEX "kanal_standard_eindeutig" ON "kanal" USING btree ("standard") WHERE "kanal"."standard" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "kanal_mitglied_eindeutig" ON "kanal_mitglied" USING btree ("kanal_id","konto_id");--> statement-breakpoint
CREATE INDEX "kanal_mitglied_konto_idx" ON "kanal_mitglied" USING btree ("konto_id");--> statement-breakpoint
CREATE INDEX "nachricht_kanal_zeit_idx" ON "nachricht" USING btree ("kanal_id","erstellt_am");--> statement-breakpoint
CREATE INDEX "nachricht_eltern_idx" ON "nachricht" USING btree ("eltern_id");--> statement-breakpoint
CREATE INDEX "nachricht_suche_idx" ON "nachricht" USING gin ("suchtext");--> statement-breakpoint
CREATE UNIQUE INDEX "reaktion_eindeutig" ON "nachricht_reaktion" USING btree ("nachricht_id","konto_id","zeichen");