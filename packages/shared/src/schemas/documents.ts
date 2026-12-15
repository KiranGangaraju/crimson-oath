import { z } from 'zod';
import {
  DOCUMENT_FILE_TYPES,
  DOCUMENT_VISIBILITIES,
  FIELD_LIMITS,
  UPLOAD_LIMITS,
  CATEGORY_COLORS,
} from '../constants';
import { TAG_REGEX, fileExtension, formatBytes, isFutureDate } from '../validation';
import { uuidOrEmpty } from './common';

const allowedExtensions = new Set(DOCUMENT_FILE_TYPES.map((t) => t.extension));

export const documentMetadataSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Title must be at least 2 characters')
      .max(FIELD_LIMITS.documentTitleMax, `Title must be at most ${FIELD_LIMITS.documentTitleMax} characters`),
    description: z
      .string()
      .trim()
      .max(FIELD_LIMITS.documentDescriptionMax, `Description must be at most ${FIELD_LIMITS.documentDescriptionMax} characters`),
    categoryId: uuidOrEmpty,
    visibility: z.enum(DOCUMENT_VISIBILITIES),
    tags: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(FIELD_LIMITS.tagMax, `Tags must be at most ${FIELD_LIMITS.tagMax} characters`)
          .regex(TAG_REGEX, 'Tags can contain letters, numbers, spaces, - and _'),
      )
      .max(FIELD_LIMITS.tagsMax, `Use at most ${FIELD_LIMITS.tagsMax} tags`),
    sharedWithIds: z.array(z.uuid()).max(FIELD_LIMITS.sharesMax, `Share with at most ${FIELD_LIMITS.sharesMax} people`),
    reviewDate: z.string().trim(),
  })
  .superRefine((data, ctx) => {
    if (data.visibility === 'SHARED' && data.sharedWithIds.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['sharedWithIds'], message: 'Choose at least one person to share with' });
    }
    if (new Set(data.tags.map((t) => t.toLowerCase())).size !== data.tags.length) {
      ctx.addIssue({ code: 'custom', path: ['tags'], message: 'Tags must be unique' });
    }
    if (data.reviewDate && !isFutureDate(data.reviewDate)) {
      ctx.addIssue({ code: 'custom', path: ['reviewDate'], message: 'Review date must be in the future' });
    }
  });
export type DocumentMetadataInput = z.infer<typeof documentMetadataSchema>;

export function validateDocumentFile(file: { name: string; size: number }): string | null {
  if (file.size === 0) return 'The file is empty';
  if (file.size > UPLOAD_LIMITS.documentMaxBytes) {
    return `Files must be ${formatBytes(UPLOAD_LIMITS.documentMaxBytes)} or smaller`;
  }
  if (!allowedExtensions.has(fileExtension(file.name))) {
    return 'This file type is not supported';
  }
  return null;
}

const fileField = z.custom<File>(
  (value) => typeof File !== 'undefined' && value instanceof File,
  'Choose a file to upload',
);

export const documentUploadSchema = z
  .object({ file: fileField.nullable() })
  .and(documentMetadataSchema)
  .superRefine((data, ctx) => {
    if (!data.file) {
      ctx.addIssue({ code: 'custom', path: ['file'], message: 'Choose a file to upload' });
      return;
    }
    const problem = validateDocumentFile(data.file);
    if (problem) ctx.addIssue({ code: 'custom', path: ['file'], message: problem });
  });
export type DocumentUploadInput = z.infer<typeof documentUploadSchema>;

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(FIELD_LIMITS.categoryNameMax, `Name must be at most ${FIELD_LIMITS.categoryNameMax} characters`),
  color: z.enum(CATEGORY_COLORS),
  description: z
    .string()
    .trim()
    .max(FIELD_LIMITS.categoryDescriptionMax, `Description must be at most ${FIELD_LIMITS.categoryDescriptionMax} characters`),
});
export type CategoryInput = z.infer<typeof categorySchema>;
