import { IsUUID } from "class-validator";

export class ChangeClassSubjectTeacherDto {
  @IsUUID()
  teacherId!: string;
}
