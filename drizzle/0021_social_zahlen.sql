CREATE TABLE "social_buffer_post" (
	"buffer_id" text PRIMARY KEY NOT NULL,
	"kanal" text NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"gesendet_am" timestamp with time zone NOT NULL,
	"zahlen_json" text,
	"zahlen_stand" timestamp with time zone,
	"abgeglichen_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "social_buffer_post_gesendet" ON "social_buffer_post" USING btree ("gesendet_am");