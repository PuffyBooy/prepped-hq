ALTER TABLE "marke_datei" ADD COLUMN "stil" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "marke_datei" ADD COLUMN "thema" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "marke_datei" ADD COLUMN "stimme" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "marke_datei" ADD COLUMN "skript" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "marke_datei" ADD COLUMN "video_status" text DEFAULT 'bereit' NOT NULL;--> statement-breakpoint
ALTER TABLE "marke_datei" ADD COLUMN "verwendet_am" timestamp with time zone;