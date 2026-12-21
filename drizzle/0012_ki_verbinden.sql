CREATE TABLE "ki_aktion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verbindung_id" uuid,
	"konto_id" uuid NOT NULL,
	"ki" text DEFAULT 'andere' NOT NULL,
	"werkzeug" text NOT NULL,
	"bereich" text NOT NULL,
	"art" text NOT NULL,
	"was" text NOT NULL,
	"ziel" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	"braucht_bestaetigung" boolean DEFAULT false NOT NULL,
	"payload_json" text,
	"bestaetigt_von" uuid,
	"entschieden_am" timestamp with time zone,
	"ergebnis" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ki_client" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" text NOT NULL,
	"name" text NOT NULL,
	"redirect_uris_json" text NOT NULL,
	"ki" text DEFAULT 'andere' NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ki_client_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "ki_code" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"client_id" text NOT NULL,
	"konto_id" uuid NOT NULL,
	"redirect_uri" text NOT NULL,
	"code_challenge" text NOT NULL,
	"ressource" text NOT NULL,
	"bis" timestamp with time zone NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ki_code_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "ki_person" (
	"konto_id" uuid PRIMARY KEY NOT NULL,
	"entzogen" boolean DEFAULT false NOT NULL,
	"aus_json" text DEFAULT '[]' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ki_recht" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rolle_id" uuid NOT NULL,
	"bereich" text NOT NULL,
	"stufe" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ki_token" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verbindung_id" uuid NOT NULL,
	"art" text NOT NULL,
	"token_hash" text NOT NULL,
	"bis" timestamp with time zone NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ki_token_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "ki_verbindung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"konto_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"ki" text DEFAULT 'andere' NOT NULL,
	"name" text NOT NULL,
	"zuletzt" timestamp with time zone,
	"gesperrt" boolean DEFAULT false NOT NULL,
	"getrennt_am" timestamp with time zone,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ki_aktion" ADD CONSTRAINT "ki_aktion_verbindung_id_ki_verbindung_id_fk" FOREIGN KEY ("verbindung_id") REFERENCES "public"."ki_verbindung"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_aktion" ADD CONSTRAINT "ki_aktion_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_aktion" ADD CONSTRAINT "ki_aktion_bestaetigt_von_konto_id_fk" FOREIGN KEY ("bestaetigt_von") REFERENCES "public"."konto"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_code" ADD CONSTRAINT "ki_code_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_person" ADD CONSTRAINT "ki_person_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_recht" ADD CONSTRAINT "ki_recht_rolle_id_rolle_id_fk" FOREIGN KEY ("rolle_id") REFERENCES "public"."rolle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_token" ADD CONSTRAINT "ki_token_verbindung_id_ki_verbindung_id_fk" FOREIGN KEY ("verbindung_id") REFERENCES "public"."ki_verbindung"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ki_verbindung" ADD CONSTRAINT "ki_verbindung_konto_id_konto_id_fk" FOREIGN KEY ("konto_id") REFERENCES "public"."konto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ki_aktion_konto_idx" ON "ki_aktion" USING btree ("konto_id","erstellt_am");--> statement-breakpoint
CREATE INDEX "ki_aktion_status_idx" ON "ki_aktion" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "ki_recht_eindeutig" ON "ki_recht" USING btree ("rolle_id","bereich");--> statement-breakpoint
CREATE INDEX "ki_token_verbindung_idx" ON "ki_token" USING btree ("verbindung_id");--> statement-breakpoint
CREATE INDEX "ki_verbindung_konto_idx" ON "ki_verbindung" USING btree ("konto_id");