import { Transform } from "class-transformer";
import { IsBoolean, IsString, Length, ValidateIf } from "class-validator";

export class UpdateSubjectDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @Length(1, 100)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  allowsEssay?: boolean;
}
