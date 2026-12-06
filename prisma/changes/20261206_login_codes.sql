-- Additive deployment step; run against the intended database before deploying.
-- Login codes for users without a password.
ALTER TABLE "users"
    ADD COLUMN "login_code" VARCHAR,
    ADD COLUMN "login_code_expires_at" TIMESTAMP(6),
    ADD COLUMN "login_code_attempts" INTEGER NOT NULL DEFAULT 0;
