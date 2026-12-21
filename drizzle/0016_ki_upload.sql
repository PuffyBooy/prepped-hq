CREATE TABLE "ki_upload" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"konto_id" uuid NOT NULL,
	"motiv" text NOT NULL,
	"thema" text DEFAULT '' NOT NULL,
	"stil" text DEFAULT '' NOT NULL,
	"stimme" text DEFAULT '' NOT NULL,
	"skript" text DEFAULT '' NOT NULL,
	"bis" timestamp with time zone NOT NULL,
	"benutzt_am" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ki_upload_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "ki_upload" ADD CONSTRAINT "ki_upload_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;