import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  CATEGORY_COLORS,
  DOCUMENT_VISIBILITIES,
  FIELD_LIMITS,
  TAG_REGEX,
  type CategoryColor,
  type DocumentVisibility,
} from '@vellum/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { TrimmedText } from '../../common/validators';

/** Multipart sends a single value as a string and repeated values as an array. */
const toArray = Transform(({ value }: { value: unknown }) => {
  if (value === undefined || value === null || value === '') return undefined;
  const list: unknown[] = Array.isArray(value) ? (value as unknown[]) : [value];
  return list.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== '');
});

const emptyToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

export const DOCUMENT_SORT_FIELDS = ['title', 'createdAt', 'updatedAt', 'size'] as const;
export const DOCUMENT_SCOPES = ['all', 'mine', 'shared'] as const;
export const DOCUMENT_KINDS = ['pdf', 'image', 'text', 'office'] as const;

export class DocumentQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== 'none')
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsIn(DOCUMENT_VISIBILITIES)
  visibility?: DocumentVisibility;

  @IsOptional()
  @IsIn(DOCUMENT_SCOPES)
  scope: (typeof DOCUMENT_SCOPES)[number] = 'all';

  @IsOptional()
  @IsIn(DOCUMENT_KINDS)
  kind?: (typeof DOCUMENT_KINDS)[number];

  @IsOptional()
  @IsIn(DOCUMENT_SORT_FIELDS)
  sortBy: (typeof DOCUMENT_SORT_FIELDS)[number] = 'createdAt';
}

class DocumentMetadataFields {
  @IsOptional()
  @TrimmedText(FIELD_LIMITS.documentDescriptionMax)
  description?: string;

  /** Category id, or empty string for no category. */
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsIn(DOCUMENT_VISIBILITIES)
  visibility?: DocumentVisibility;

  @IsOptional()
  @toArray
  @IsArray()
  @ArrayMaxSize(FIELD_LIMITS.tagsMax)
  @IsString({ each: true })
  @MaxLength(FIELD_LIMITS.tagMax, { each: true })
  @Matches(TAG_REGEX, { each: true, message: 'Tags can contain letters, numbers, spaces, - and _' })
  tags?: string[];

  @IsOptional()
  @toArray
  @IsArray()
  @ArrayMaxSize(FIELD_LIMITS.sharesMax)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  sharedWithIds?: string[];

  /** YYYY-MM-DD in the future, or empty string to clear. */
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'reviewDate must be YYYY-MM-DD' })
  reviewDate?: string;
}

export class UploadDocumentDto extends DocumentMetadataFields {
  @TrimmedText(FIELD_LIMITS.documentTitleMax)
  @MinLength(2)
  title!: string;
}

export class UpdateDocumentDto extends DocumentMetadataFields {
  @IsOptional()
  @TrimmedText(FIELD_LIMITS.documentTitleMax)
  @MinLength(2)
  title?: string;
}

export class DownloadQueryDto {
  @IsOptional()
  @emptyToUndefined
  @IsIn(['inline', 'attachment'])
  disposition: 'inline' | 'attachment' = 'attachment';
}

export class CategoryDto {
  @TrimmedText(FIELD_LIMITS.categoryNameMax)
  @MinLength(2)
  name!: string;

  @IsIn(CATEGORY_COLORS)
  color!: CategoryColor;

  @IsOptional()
  @TrimmedText(FIELD_LIMITS.categoryDescriptionMax)
  description?: string;
}
