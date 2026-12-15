import { ArrayMinSize, ArrayUnique, IsArray, IsIn, IsOptional, MinLength } from 'class-validator';
import { ALL_PERMISSIONS, FIELD_LIMITS, type Permission } from '@vellum/shared';
import { TrimmedText } from '../../common/validators';

export class CreateRoleDto {
  @TrimmedText(FIELD_LIMITS.roleNameMax)
  @MinLength(2)
  name!: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.roleDescriptionMax)
  description?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Grant at least one permission' })
  @ArrayUnique()
  @IsIn(ALL_PERMISSIONS, { each: true })
  permissions!: Permission[];
}

export class UpdateRoleDto {
  @IsOptional()
  @TrimmedText(FIELD_LIMITS.roleNameMax)
  @MinLength(2)
  name?: string;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.roleDescriptionMax)
  description?: string;
}

export class ReplaceRolePermissionsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Grant at least one permission' })
  @ArrayUnique()
  @IsIn(ALL_PERMISSIONS, { each: true })
  permissions!: Permission[];
}
