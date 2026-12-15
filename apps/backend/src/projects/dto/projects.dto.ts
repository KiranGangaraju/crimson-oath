import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ACCENT_COLORS,
  PROJECT_KEY_REGEX,
  PROJECT_LIMITS,
  PROJECT_ROLES,
  PROJECT_SCOPES,
  PROJECT_SORT_FIELDS,
  PROJECT_STATUSES,
  TAG_REGEX,
  TASK_PRIORITIES,
  TASK_SORT_FIELDS,
  TASK_STATUSES,
  type AccentColor,
  type ProjectRole,
  type ProjectScope,
  type ProjectSortField,
  type ProjectStatus,
  type TaskPriority,
  type TaskSortField,
  type TaskStatus,
} from '@vellum/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { TrimmedText } from '../../common/validators';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const upperTrim = Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value));
const lowerLabels = Transform(({ value }: { value: unknown }) =>
  Array.isArray(value) ? value.map((v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : v)) : value,
);
const emptyToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

// ─── Projects ────────────────────────────────────────────────────────────────

export class ProjectQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PROJECT_STATUSES })
  @IsOptional()
  @emptyToUndefined
  @IsIn(PROJECT_STATUSES)
  status?: ProjectStatus;

  @ApiPropertyOptional({ enum: PROJECT_SCOPES, default: 'all' })
  @IsOptional()
  @IsIn(PROJECT_SCOPES)
  scope: ProjectScope = 'all';

  @ApiPropertyOptional({ enum: PROJECT_SORT_FIELDS, default: 'updatedAt' })
  @IsOptional()
  @IsIn(PROJECT_SORT_FIELDS)
  sortBy: ProjectSortField = 'updatedAt';
}

export class ProjectMemberDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  userId!: string;

  @ApiProperty({ enum: PROJECT_ROLES })
  @IsIn(PROJECT_ROLES)
  role!: ProjectRole;
}

export class CreateProjectDto {
  @ApiProperty({ minLength: PROJECT_LIMITS.nameMin, maxLength: PROJECT_LIMITS.nameMax })
  @TrimmedText(PROJECT_LIMITS.nameMax)
  @MinLength(PROJECT_LIMITS.nameMin)
  name!: string;

  @ApiProperty({ example: 'VEL', description: '2–6 letters; stored upper-case; unique across the workspace' })
  @upperTrim
  @IsString()
  @Matches(PROJECT_KEY_REGEX, { message: 'key must be 2–6 letters (A–Z)' })
  key!: string;

  @ApiPropertyOptional({ maxLength: PROJECT_LIMITS.descriptionMax })
  @IsOptional()
  @TrimmedText(PROJECT_LIMITS.descriptionMax)
  description?: string;

  @ApiProperty({ enum: ACCENT_COLORS })
  @IsIn(ACCENT_COLORS)
  color!: AccentColor;

  @ApiPropertyOptional({ type: [ProjectMemberDto], description: 'The creator is always added as an OWNER' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROJECT_LIMITS.membersMax)
  @ValidateNested({ each: true })
  @Type(() => ProjectMemberDto)
  members?: ProjectMemberDto[];
}

export class UpdateProjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @TrimmedText(PROJECT_LIMITS.nameMax)
  @MinLength(PROJECT_LIMITS.nameMin)
  name?: string;

  @ApiPropertyOptional({ description: 'Empty string clears the description' })
  @IsOptional()
  @TrimmedText(PROJECT_LIMITS.descriptionMax)
  description?: string;

  @ApiPropertyOptional({ enum: ACCENT_COLORS })
  @IsOptional()
  @IsIn(ACCENT_COLORS)
  color?: AccentColor;

  @ApiPropertyOptional({ enum: PROJECT_STATUSES, description: 'ARCHIVED makes the project read-only' })
  @IsOptional()
  @IsIn(PROJECT_STATUSES)
  status?: ProjectStatus;
}

export class ReplaceMembersDto {
  @ApiProperty({ type: [ProjectMemberDto] })
  @IsArray()
  @ArrayMaxSize(PROJECT_LIMITS.membersMax)
  @ValidateNested({ each: true })
  @Type(() => ProjectMemberDto)
  members!: ProjectMemberDto[];
}

// ─── Tasks ───────────────────────────────────────────────────────────────────

/** Filters shared by the board and the list view. */
export class TaskFilterDto {
  @ApiPropertyOptional({ description: 'A member id, "me", or "none" for unassigned tasks' })
  @IsOptional()
  @emptyToUndefined
  @ValidateIf((_, v) => v !== 'none' && v !== 'me')
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @IsOptional()
  @emptyToUndefined
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @emptyToUndefined
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @MaxLength(PROJECT_LIMITS.labelMax)
  label?: string;

  @ApiPropertyOptional({ description: 'Matches the title, or a task key such as VEL-12' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}

export class BoardQueryDto extends TaskFilterDto {}

export class TaskQueryDto extends PaginationQueryDto {
  @IsOptional()
  @emptyToUndefined
  @ValidateIf((_, v) => v !== 'none' && v !== 'me')
  @IsUUID()
  assigneeId?: string;

  @IsOptional()
  @emptyToUndefined
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @IsOptional()
  @emptyToUndefined
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @IsOptional()
  @emptyToUndefined
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @MaxLength(PROJECT_LIMITS.labelMax)
  label?: string;

  @ApiPropertyOptional({ enum: TASK_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(TASK_SORT_FIELDS)
  sortBy: TaskSortField = 'createdAt';
}

export class MyTasksQueryDto {
  @ApiPropertyOptional({ default: 10, maximum: PROJECT_LIMITS.myTasksMax })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PROJECT_LIMITS.myTasksMax)
  limit: number = 10;
}

class TaskFields {
  @ApiPropertyOptional({ maxLength: PROJECT_LIMITS.taskDescriptionMax })
  @IsOptional()
  @TrimmedText(PROJECT_LIMITS.taskDescriptionMax)
  description?: string;

  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'A project member; null or empty string unassigns' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  assigneeId?: string | null;

  @ApiPropertyOptional({ format: 'date', nullable: true, description: 'YYYY-MM-DD; null or empty string clears' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @ValidateIf((_, v) => v !== null)
  @Matches(DATE_RE, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @lowerLabels
  @IsArray()
  @ArrayMaxSize(PROJECT_LIMITS.labelsMax)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(PROJECT_LIMITS.labelMax, { each: true })
  @Matches(TAG_REGEX, { each: true, message: 'Labels can contain letters, numbers, spaces, - and _' })
  labels?: string[];
}

export class CreateTaskDto extends TaskFields {
  @ApiProperty({ maxLength: PROJECT_LIMITS.taskTitleMax })
  @TrimmedText(PROJECT_LIMITS.taskTitleMax)
  @MinLength(1)
  title!: string;
}

export class UpdateTaskDto extends TaskFields {
  @ApiPropertyOptional({ maxLength: PROJECT_LIMITS.taskTitleMax })
  @IsOptional()
  @TrimmedText(PROJECT_LIMITS.taskTitleMax)
  @MinLength(1)
  title?: string;
}

export class MoveTaskDto {
  @ApiProperty({ enum: TASK_STATUSES, description: 'Target column' })
  @IsIn(TASK_STATUSES)
  status!: TaskStatus;

  @ApiPropertyOptional({ format: 'uuid', description: 'Place the task directly before (above) this task' })
  @IsOptional()
  @IsUUID()
  beforeId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Place the task directly after (below) this task' })
  @IsOptional()
  @IsUUID()
  afterId?: string;
}

export class CommentDto {
  @ApiProperty({ maxLength: PROJECT_LIMITS.commentMax })
  @TrimmedText(PROJECT_LIMITS.commentMax)
  @MinLength(1, { message: 'Write a comment first' })
  body!: string;
}

export { DATE_RE };
