CREATE TABLE "youtube_verbindung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"einzig" boolean DEFAULT true NOT NULL,
	"verbunden_von" uuid,
	"kanal_id" text DEFAULT '' NOT NULL,
	"kanal_name" text DEFAULT '' NOT NULL,
	"token_enc" text NOT NULL,
	"fehler" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "youtube_verbindung_einzig_unique" UNIQUE("einzig")
);
--> statement-breakpoint
ALTER TABLE "konto" ADD COLUMN "social_selbst_freigeben" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "youtube_verbindung" ADD CONSTRAINT "youtube_verbindung_verbunden_von_konto_id_fk" FOREIGN KEY ("verbunden_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;