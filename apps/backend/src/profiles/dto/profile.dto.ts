import { IsOptional, Matches } from 'class-validator';
import { FIELD_LIMITS, PHONE_REGEX } from '@vellum/shared';
import { IsPersonName, TrimmedText } from '../../common/validators';

export class UpdateProfileDto {
  @IsOptional()
  @IsPersonName('First name')
  firstName?: string;

  @IsOptional()
  @IsPersonName('Last name')
  lastName?: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.jobTitleMax)
  jobTitle?: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.departmentMax)
  department?: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.phoneMax)
  @Matches(new RegExp(`(^$)|${PHONE_REGEX.source}`), { message: 'Enter a valid phone number' })
  phone?: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.bioMax)
  bio?: string;

  /** IANA time zone, e.g. Europe/London. Empty string clears it. */
  @IsOptional()
  @TrimmedText(64)
  timezone?: string;

  /** YYYY-MM-DD. Empty string clears it. */
  @IsOptional()
  @TrimmedText(10)
  dateOfBirth?: string;
}
