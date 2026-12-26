import { IsInt, Max, Min } from "class-validator";

export class CreateClassGroupDto {
  @IsInt()
  @Min(1000)
  @Max(9999)
  schoolYear!: number;
}
