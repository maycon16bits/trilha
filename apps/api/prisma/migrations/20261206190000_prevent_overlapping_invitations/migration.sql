CREATE EXTENSION IF NOT EXISTS btree_gist;

-- The validity interval includes creation and excludes the expiration instant.
ALTER TABLE "invitations"
ADD CONSTRAINT "invitations_no_overlapping_open_email"
EXCLUDE USING gist (
    "email" WITH =,
    tstzrange("created_at", "expires_at", '[)') WITH &&
)
WHERE ("used_at" IS NULL AND "revoked_at" IS NULL);
