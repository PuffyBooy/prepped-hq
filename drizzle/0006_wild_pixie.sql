CREATE TABLE "google_loeschung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"konto_id" uuid NOT NULL,
	"google_id" text NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "google_verbindung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"konto_id" uuid NOT NULL,
	"kalender_id" text DEFAULT 'primary' NOT NULL,
	"google_mail" text DEFAULT '' NOT NULL,
	"token_enc" text NOT NULL,
	"sync_stand" text,
	"letzter_sync" timestamp with time zone,
	"fehler" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_verbindung_konto_id_unique" UNIQUE("konto_id")
);
--> statement-breakpoint
CREATE TABLE "termin" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quelle" text DEFAULT 'hq' NOT NULL,
	"titel" text NOT NULL,
	"start" timestamp with time zone NOT NULL,
	"ende" timestamp with time zone NOT NULL,
	"ganztag" boolean DEFAULT false NOT NULL,
	"ebene" text DEFAULT 'team' NOT NULL,
	"wiederholung" text DEFAULT 'keine' NOT NULL,
	"erinnerung_min" integer DEFAULT 0 NOT NULL,
	"notiz" text DEFAULT '' NOT NULL,
	"ersteller_id" uuid,
	"google_id" text,
	"google_etag" text,
	"google_gesendet_am" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "termin_erinnerung" (
	"termin_id" uuid NOT NULL,
	"vorkommen_start" timestamp with time zone NOT NULL,
	"gesendet_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "termin_erinnerung_termin_id_vorkommen_start_pk" PRIMARY KEY("termin_id","vorkommen_start")
);
--> statement-breakpoint
CREATE TABLE "termin_teilnehmer" (
	"termin_id" uuid NOT NULL,
	"konto_id" uuid NOT NULL,
	CONSTRAINT "termin_teilnehmer_termin_id_konto_id_pk" PRIMARY KEY("termin_id","konto_id")
);
--> statement-breakpoint
ALTER TABLE "google_loeschung" ADD CONSTRAINT "google_loeschung_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_verbindung" ADD CONSTRAINT "google_verbindung_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "termin" ADD CONSTRAINT "termin_ersteller_id_konto_id_fk" FOREIGN KEY ("ersteller_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "termin_erinnerung" ADD CONSTRAINT "termin_erinnerung_termin_id_termin_id_fk" FOREIGN KEY ("termin_id") REFERENCES "public"."termin"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "termin_teilnehmer" ADD CONSTRAINT "termin_teilnehmer_termin_id_termin_id_fk" FOREIGN KEY ("termin_id") REFERENCES "public"."termin"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "termin_teilnehmer" ADD CONSTRAINT "termin_teilnehmer_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "termin_start_idx" ON "termin" USING btree ("start");--> statement-breakpoint
CREATE INDEX "termin_ersteller_idx" ON "termin" USING btree ("ersteller_id");--> statement-breakpoint
CREATE UNIQUE INDEX "termin_google_eindeutig" ON "termin" USING btree ("ersteller_id","google_id");--> statement-breakpoint
CREATE INDEX "termin_teilnehmer_konto_idx" ON "termin_teilnehmer" USING btree ("konto_id");