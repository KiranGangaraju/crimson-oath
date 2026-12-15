import { open } from 'node:fs/promises';
import { DOCUMENT_FILE_TYPES, type FileTypeDefinition } from '@vellum/shared';

const HEAD_BYTES = 64 * 1024;
const ZIP_TAIL_BYTES = 128 * 1024;

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  buf.length >= offset + bytes.length && bytes.every((b, i) => buf[offset + i] === b);

const OFFICE_MARKERS: Record<string, string> = {
  docx: 'word/document.xml',
  xlsx: 'xl/workbook.xml',
  pptx: 'ppt/presentation.xml',
};

async function readRange(path: string, size: number): Promise<{ head: Buffer; tail: Buffer }> {
  const handle = await open(path, 'r');
  try {
    const headLength = Math.min(size, HEAD_BYTES);
    const head = Buffer.alloc(headLength);
    await handle.read(head, 0, headLength, 0);
    const tailLength = Math.min(size, ZIP_TAIL_BYTES);
    const tail = Buffer.alloc(tailLength);
    await handle.read(tail, 0, tailLength, size - tailLength);
    return { head, tail };
  } finally {
    await handle.close();
  }
}

function isUtf8Text(head: Buffer, truncated: boolean): boolean {
  if (head.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(head, { stream: truncated });
    return true;
  } catch {
    return false;
  }
}

/**
 * Determines whether the file's actual content matches the type implied by its extension.
 * Never trusts the client-supplied MIME type. Returns the canonical type or a rejection reason.
 */
export async function detectFileType(
  path: string,
  size: number,
  extension: string,
  allowed: readonly FileTypeDefinition[] = DOCUMENT_FILE_TYPES,
): Promise<{ ok: true; type: FileTypeDefinition } | { ok: false; reason: string }> {
  const type = allowed.find((t) => t.extension === extension);
  if (!type) return { ok: false, reason: 'This file type is not supported' };
  if (size === 0) return { ok: false, reason: 'The file is empty' };

  const { head, tail } = await readRange(path, size);
  let matches = false;

  switch (type.extension) {
    case 'pdf':
      matches = head.subarray(0, 5).toString('latin1') === '%PDF-';
      break;
    case 'png':
      matches = startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case 'jpg':
    case 'jpeg':
      matches = startsWith(head, [0xff, 0xd8, 0xff]);
      break;
    case 'webp':
      matches = head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WEBP';
      break;
    case 'txt':
    case 'md':
    case 'csv':
      matches = isUtf8Text(head, size > HEAD_BYTES);
      break;
    case 'docx':
    case 'xlsx':
    case 'pptx': {
      if (!startsWith(head, [0x50, 0x4b, 0x03, 0x04])) break;
      const index = tail.toString('latin1');
      const marker = OFFICE_MARKERS[type.extension];
      if (index.includes('vbaProject.bin')) {
        return { ok: false, reason: 'Macro-enabled Office files are not allowed' };
      }
      matches = index.includes('[Content_Types].xml') && marker !== undefined && index.includes(marker);
      break;
    }
  }

  return matches
    ? { ok: true, type }
    : { ok: false, reason: `The file content does not match a valid .${extension} file` };
}
