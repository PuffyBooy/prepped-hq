CREATE TABLE "einstellung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schluessel" text NOT NULL,
	"wert_json" jsonb NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "einstellung_schluessel_unique" UNIQUE("schluessel")
);
--> statement-breakpoint
CREATE TABLE "job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"art" text NOT NULL,
	"daten_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'wartet' NOT NULL,
	"versuche" integer DEFAULT 0 NOT NULL,
	"laeuft_ab" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "job_status_idx" ON "job" USING btree ("status","laeuft_ab");