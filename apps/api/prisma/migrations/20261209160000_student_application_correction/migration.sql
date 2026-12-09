ALTER TYPE "approval_status" ADD VALUE 'CORRECTION_REQUESTED' AFTER 'PENDING';

CREATE TABLE "student_application_corrections" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "coordinator_id" UUID NOT NULL,
    "fields" TEXT[],
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "student_application_corrections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "student_application_corrections_student_id_fkey"
        FOREIGN KEY ("student_id") REFERENCES "students"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_application_corrections_coordinator_id_fkey"
        FOREIGN KEY ("coordinator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "student_application_corrections_token_hash_key"
    ON "student_application_corrections"("token_hash");
CREATE INDEX "student_application_corrections_student_id_idx"
    ON "student_application_corrections"("student_id");
