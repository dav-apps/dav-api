-- Additive deployment step; run against the intended database before deploying.
-- Links users to accounts of external identity providers such as Google.
CREATE TYPE "identity_provider" AS ENUM ('GOOGLE', 'APPLE');
CREATE TABLE "user_identities" (
    "id" BIGSERIAL PRIMARY KEY,
    "user_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "provider" "identity_provider" NOT NULL,
    "provider_user_id" VARCHAR NOT NULL,
    "email" VARCHAR,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "index_user_identities_on_provider_and_provider_user_id" ON "user_identities"("provider", "provider_user_id");
CREATE INDEX "index_user_identities_on_user_id" ON "user_identities"("user_id");
