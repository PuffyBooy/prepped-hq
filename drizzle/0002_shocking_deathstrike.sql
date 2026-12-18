CREATE TABLE "benachrichtigung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"konto_id" uuid NOT NULL,
	"art" text NOT NULL,
	"text" text NOT NULL,
	"link" text,
	"gelesen" boolean DEFAULT false NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "benachrichtigung" ADD CONSTRAINT "benachrichtigung_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "benachrichtigung_konto_idx" ON "benachrichtigung" USING btree ("konto_id","gelesen","erstellt_am");