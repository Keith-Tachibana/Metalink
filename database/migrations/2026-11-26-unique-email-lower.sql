-- Make e-mail addresses unique regardless of capitalization.
--
-- The existing "unique_email" constraint is case-sensitive, so
-- "Foo@example.com" and "foo@example.com" could belong to two accounts.
-- The password reset lookup matches e-mails case-insensitively, so such
-- duplicates would make it ambiguous which account gets the reset link.
--
-- Before running, check that no case-insensitive duplicates exist (this must
-- return zero rows, or the index creation below will fail):
--
--   SELECT LOWER("email"), array_agg("userId")
--     FROM "users"
--    GROUP BY LOWER("email")
--   HAVING COUNT(*) > 1;
--
-- Run with: psql $DATABASE_URL < database/migrations/2026-11-26-unique-email-lower.sql
-- Undo with: DROP INDEX "unique_email_lower";

CREATE UNIQUE INDEX IF NOT EXISTS "unique_email_lower" ON "users" (LOWER("email"));
