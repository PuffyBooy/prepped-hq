CREATE TABLE "release_notiz" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quelle_id" text NOT NULL,
	"art" text DEFAULT 'pr' NOT NULL,
	"nummer" integer,
	"titel" text NOT NULL,
	"github_text" text DEFAULT '' NOT NULL,
	"url" text,
	"gemergt_am" timestamp with time zone NOT NULL,
	"bereich" text DEFAULT 'schueler' NOT NULL,
	"text_md" text NOT NULL,
	"text_bearbeitet" boolean DEFAULT false NOT NULL,
	"oeffentlich" boolean DEFAULT false NOT NULL,
	"gepostet_chat_am" timestamp with time zone,
	"gepostet_chat_von" uuid,
	"social_post_id" uuid,
	"beispiel" boolean DEFAULT false NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wochenbericht" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kw" integer NOT NULL,
	"jahr" integer NOT NULL,
	"von" text NOT NULL,
	"bis" text NOT NULL,
	"titel" text NOT NULL,
	"status" text DEFAULT 'entwurf' NOT NULL,
	"zahlen_json" text NOT NULL,
	"inhalt_md" text DEFAULT '' NOT NULL,
	"kommentar" text DEFAULT '' NOT NULL,
	"ausgeblendet_json" text DEFAULT '[]' NOT NULL,
	"geprueft_von" uuid,
	"geprueft_am" timestamp with time zone,
	"mail_am" timestamp with time zone,
	"mail_anzahl" integer DEFAULT 0 NOT NULL,
	"chat_am" timestamp with time zone,
	"gesendet_von" uuid,
	"beispiel" boolean DEFAULT false NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "release_notiz" ADD CONSTRAINT "release_notiz_gepostet_chat_von_konto_id_fk" FOREIGN KEY ("gepostet_chat_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release_notiz" ADD CONSTRAINT "release_notiz_social_post_id_social_post_id_fk" FOREIGN KEY ("social_post_id") REFERENCES "public"."social_post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wochenbericht" ADD CONSTRAINT "wochenbericht_geprueft_von_konto_id_fk" FOREIGN KEY ("geprueft_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wochenbericht" ADD CONSTRAINT "wochenbericht_gesendet_von_konto_id_fk" FOREIGN KEY ("gesendet_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "release_notiz_quelle_eindeutig" ON "release_notiz" USING btree ("quelle_id");--> statement-breakpoint
CREATE INDEX "release_notiz_datum_idx" ON "release_notiz" USING btree ("gemergt_am");--> statement-breakpoint
CREATE UNIQUE INDEX "wochenbericht_woche_eindeutig" ON "wochenbericht" USING btree ("jahr","kw");