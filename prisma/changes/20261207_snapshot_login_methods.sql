-- Additive deployment step; run against the intended database before deploying.
-- Counts how users log in: only with their email, with Google or with Apple.
ALTER TABLE "user_snapshots"
    ADD COLUMN "email_login" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "google_login" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "apple_login" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "app_user_snapshots"
    ADD COLUMN "email_login" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "google_login" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "apple_login" INTEGER NOT NULL DEFAULT 0;
