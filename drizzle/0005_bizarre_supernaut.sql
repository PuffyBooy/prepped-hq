CREATE TABLE "foerderung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stelle" text DEFAULT '' NOT NULL,
	"programm" text NOT NULL,
	"art" text DEFAULT 'foerderung' NOT NULL,
	"betrag" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'idee' NOT NULL,
	"zustaendig_id" uuid,
	"frist_id" uuid,
	"unterlagen_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notizen" text DEFAULT '' NOT NULL,
	"ergebnis" text DEFAULT '' NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "frist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titel" text NOT NULL,
	"datum" date NOT NULL,
	"art" text DEFAULT 'termin' NOT NULL,
	"zust_id" uuid,
	"erinnern_tage" integer[] DEFAULT '{7,1}'::integer[] NOT NULL,
	"erledigt" boolean DEFAULT false NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "frist_erinnerung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"frist_id" uuid NOT NULL,
	"tage" integer NOT NULL,
	"fuer_datum" date NOT NULL,
	"gesendet_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "foerderung" ADD CONSTRAINT "foerderung_zustaendig_id_konto_id_fk" FOREIGN KEY ("zustaendig_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "foerderung" ADD CONSTRAINT "foerderung_frist_id_frist_id_fk" FOREIGN KEY ("frist_id") REFERENCES "public"."frist"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "frist" ADD CONSTRAINT "frist_zust_id_konto_id_fk" FOREIGN KEY ("zust_id") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "frist_erinnerung" ADD CONSTRAINT "frist_erinnerung_frist_id_frist_id_fk" FOREIGN KEY ("frist_id") REFERENCES "public"."frist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "foerderung_status_idx" ON "foerderung" USING btree ("status");--> statement-breakpoint
CREATE INDEX "foerderung_zust_idx" ON "foerderung" USING btree ("zustaendig_id");--> statement-breakpoint
CREATE INDEX "foerderung_frist_idx" ON "foerderung" USING btree ("frist_id");--> statement-breakpoint
CREATE INDEX "frist_datum_idx" ON "frist" USING btree ("datum");--> statement-breakpoint
CREATE INDEX "frist_zust_idx" ON "frist" USING btree ("zust_id");--> statement-breakpoint
CREATE UNIQUE INDEX "frist_erinnerung_eindeutig" ON "frist_erinnerung" USING btree ("frist_id","tage","fuer_datum");