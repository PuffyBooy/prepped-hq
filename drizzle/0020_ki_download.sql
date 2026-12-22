CREATE TABLE "ki_download" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"konto_id" uuid NOT NULL,
	"datei_id" uuid NOT NULL,
	"bis" timestamp with time zone NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ki_download_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "ki_download" ADD CONSTRAINT "ki_download_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_download" ADD CONSTRAINT "ki_download_datei_id_marke_datei_id_fk" FOREIGN KEY ("datei_id") REFERENCES "public"."marke_datei"("id") ON DELETE cascade ON UPDATE no action;