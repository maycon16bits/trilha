-- CreateIndex
CREATE UNIQUE INDEX "attempts_one_first_per_student_question"
ON "attempts"("student_id", "question_id")
WHERE "is_first" = true;
