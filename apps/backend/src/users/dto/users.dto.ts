import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { FIELD_LIMITS, USER_STATUSES, type UserStatus } from '@vellum/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { IsAccountEmail, IsPersonName, TrimmedText } from '../../common/validators';

export const USER_SORT_FIELDS = ['name', 'email', 'createdAt', 'lastLoginAt', 'status'] as const;

export class UserQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: UserStatus;

  @IsOptional()
  @IsIn(USER_SORT_FIELDS)
  sortBy: (typeof USER_SORT_FIELDS)[number] = 'createdAt';
}

export class DirectoryQueryDto {
  @IsOptional()
  @TrimmedText(FIELD_LIMITS.searchMax)
  search?: string;
}

export class CreateUserDto {
  @IsAccountEmail()
  email!: string;

  @IsPersonName('First name')
  firstName!: string;

  @IsPersonName('Last name')
  lastName!: string;

  @IsUUID('4', { message: 'Choose a role' })
  roleId!: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.jobTitleMax)
  jobTitle?: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.departmentMax)
  department?: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsPersonName('First name')
  firstName?: string;

  @IsOptional()
  @IsPersonName('Last name')
  lastName?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Choose a role' })
  roleId?: string;

  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: UserStatus;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.jobTitleMax)
  jobTitle?: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.departmentMax)
  department?: string;
}
