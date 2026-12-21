ALTER TABLE "meldung_bearbeitung" DROP CONSTRAINT "meldung_bearbeitung_prepped_meldung_ref_unique";--> statement-breakpoint
ALTER TABLE "schule_anfrage_entscheidung" DROP CONSTRAINT "schule_anfrage_entscheidung_anfrage_ref_unique";--> statement-breakpoint
ALTER TABLE "dsgvo_frist" DROP CONSTRAINT "dsgvo_frist_anfrage_ref_unique";--> statement-breakpoint
DROP INDEX "schule_kontakt_anfrage_idx";--> statement-breakpoint
DROP INDEX "schule_kontakt_prepped_idx";--> statement-breakpoint
DROP INDEX "wunsch_extern_idx";--> statement-breakpoint
DROP INDEX "notfall_einsicht_konto_idx";--> statement-breakpoint
DROP INDEX "prepped_alarm_eindeutig";--> statement-breakpoint
ALTER TABLE "meldung_bearbeitung" ADD COLUMN "installation" text DEFAULT 'prepped' NOT NULL;--> statement-breakpoint
ALTER TABLE "schule_anfrage_entscheidung" ADD COLUMN "installation" text DEFAULT 'prepped' NOT NULL;--> statement-breakpoint
ALTER TABLE "schule_kontakt" ADD COLUMN "installation" text DEFAULT 'prepped' NOT NULL;--> statement-breakpoint
ALTER TABLE "wunsch" ADD COLUMN "installation" text DEFAULT 'prepped' NOT NULL;--> statement-breakpoint
ALTER TABLE "dsgvo_frist" ADD COLUMN "installation" text DEFAULT 'prepped' NOT NULL;--> statement-breakpoint
ALTER TABLE "notfall_einsicht" ADD COLUMN "installation" text DEFAULT 'prepped' NOT NULL;--> statement-breakpoint
ALTER TABLE "prepped_alarm" ADD COLUMN "installation" text DEFAULT 'prepped' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "meldung_bearbeitung_ref_idx" ON "meldung_bearbeitung" USING btree ("installation","prepped_meldung_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "schule_anfrage_entscheidung_ref_idx" ON "schule_anfrage_entscheidung" USING btree ("installation","anfrage_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "dsgvo_frist_eindeutig" ON "dsgvo_frist" USING btree ("installation","anfrage_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "schule_kontakt_anfrage_idx" ON "schule_kontakt" USING btree ("installation","schul_anfrage_id") WHERE "schule_kontakt"."schul_anfrage_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "schule_kontakt_prepped_idx" ON "schule_kontakt" USING btree ("installation","prepped_schule_id") WHERE "schule_kontakt"."prepped_schule_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "wunsch_extern_idx" ON "wunsch" USING btree ("installation","extern_id") WHERE "wunsch"."extern_id" is not null;--> statement-breakpoint
CREATE INDEX "notfall_einsicht_konto_idx" ON "notfall_einsicht" USING btree ("installation","prepped_konto_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "prepped_alarm_eindeutig" ON "prepped_alarm" USING btree ("installation","schluessel","zeitraum");