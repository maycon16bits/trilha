-- New corrections are authorized by the student session. Keep legacy requests and hashes during the client transition.
ALTER TABLE "student_application_corrections" ALTER COLUMN "token_hash" DROP NOT NULL;
