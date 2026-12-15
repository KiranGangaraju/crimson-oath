import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AVATAR_FILE_TYPES } from '@vellum/shared';
import { detectFileType } from './file-signature';

describe('detectFileType', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'vellum-sig-'));
  });
  afterAll(async () => rm(dir, { recursive: true, force: true }));

  const check = async (bytes: Buffer, ext: string, allowed?: typeof AVATAR_FILE_TYPES) => {
    const path = join(dir, `${Math.random()}`);
    await writeFile(path, bytes);
    return detectFileType(path, bytes.length, ext, allowed);
  };

  it.each([
    ['pdf', Buffer.from('%PDF-1.7 rest')],
    ['png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])],
    ['jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])],
    ['jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0, 0])],
    ['webp', Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ', 'latin1')],
    ['csv', Buffer.from('name,amount\nÅsa,10\n')],
    ['md', Buffer.from('# Title\n\nUnicode ✓')],
    ['xlsx', Buffer.from('PK\x03\x04 [Content_Types].xml xl/workbook.xml', 'latin1')],
  ])('accepts genuine .%s content', async (ext, bytes) => {
    await expect(check(bytes, ext)).resolves.toMatchObject({ ok: true });
  });

  it.each([
    ['pdf', Buffer.from('MZ\x90\x00 not a pdf', 'latin1')],
    ['png', Buffer.from('%PDF-1.7')],
    ['txt', Buffer.from([0x68, 0x00, 0x69])],
    ['txt', Buffer.from([0xc3, 0x28, 0x41])],
    ['docx', Buffer.from('PK\x03\x04 [Content_Types].xml xl/workbook.xml', 'latin1')],
  ])('rejects content that does not match .%s', async (ext, bytes) => {
    await expect(check(bytes, ext)).resolves.toMatchObject({ ok: false });
  });

  it('rejects unsupported extensions, empty files and macro-enabled Office files', async () => {
    await expect(check(Buffer.from('<svg/>'), 'svg')).resolves.toEqual({ ok: false, reason: 'This file type is not supported' });
    await expect(check(Buffer.alloc(0), 'pdf')).resolves.toEqual({ ok: false, reason: 'The file is empty' });
    await expect(check(Buffer.from('PK\x03\x04 [Content_Types].xml word/document.xml word/vbaProject.bin', 'latin1'), 'docx')).resolves.toMatchObject({
      ok: false,
      reason: expect.stringMatching(/Macro/),
    });
  });

  it('restricts avatars to image types', async () => {
    await expect(check(Buffer.from('%PDF-1.7'), 'pdf', AVATAR_FILE_TYPES)).resolves.toMatchObject({ ok: false });
  });
});
