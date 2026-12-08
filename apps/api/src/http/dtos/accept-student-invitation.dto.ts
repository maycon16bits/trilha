import { Type } from "class-transformer";
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from "class-validator";
import { EducationLevel, SchoolSituation, SchoolType } from "../../domain/identity/enums";

class EmergencyContactDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  relationship!: string;

  @IsString()
  @IsNotEmpty()
  phone!: string;

  @IsBoolean()
  isGuardian!: boolean;
}

export class AcceptStudentInvitationDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  birthDate!: string;

  @IsEnum(EducationLevel)
  educationLevel!: EducationLevel;

  @IsString()
  @IsNotEmpty()
  schoolName!: string;

  @IsEnum(SchoolSituation)
  schoolSituation!: SchoolSituation;

  @IsOptional()
  @IsEnum(SchoolType)
  schoolType?: SchoolType | null;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => EmergencyContactDto)
  emergencyContact!: EmergencyContactDto;
}
