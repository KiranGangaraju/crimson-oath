import { NOTIFICATION_TYPE_LABELS, NOTIFICATION_TYPE_VALUES } from '@vellum/shared';
import { isAppRelativeLink, mergePreferences, preferenceProblems } from './notification.rules';

describe('mergePreferences', () => {
  it('returns one row per known type with defaults when nothing is stored', () => {
    const rows = mergePreferences([]);
    expect(rows.map((r) => r.type)).toEqual(NOTIFICATION_TYPE_VALUES);
    for (const row of rows) {
      expect(row).toEqual({ type: row.type, label: NOTIFICATION_TYPE_LABELS[row.type], inApp: true, email: false });
    }
  });

  it('lets stored choices override the defaults and ignores unknown stored types', () => {
    const rows = mergePreferences([
      { type: 'task.assigned', inApp: false, email: true },
      { type: 'legacy.removed', inApp: false, email: true },
    ]);
    expect(rows).toHaveLength(NOTIFICATION_TYPE_VALUES.length);
    expect(rows.find((r) => r.type === 'task.assigned')).toMatchObject({ inApp: false, email: true });
    expect(rows.find((r) => r.type === 'document.shared')).toMatchObject({ inApp: true, email: false });
    expect(rows.some((r) => (r.type as string) === 'legacy.removed')).toBe(false);
  });
});

describe('preferenceProblems', () => {
  it('accepts a list of distinct known types', () => {
    expect(preferenceProblems([{ type: 'task.assigned' }, { type: 'system.announcement' }])).toEqual([]);
    expect(preferenceProblems([])).toEqual([]);
  });

  it('reports unknown types and duplicates with their index', () => {
    expect(preferenceProblems([{ type: 'task.assigned' }, { type: 'nope' }, { type: 'task.assigned' }])).toEqual([
      { field: 'preferences.1.type', message: 'Unknown notification type' },
      { field: 'preferences.2.type', message: 'Each notification type can appear only once' },
    ]);
  });
});

describe('isAppRelativeLink', () => {
  it.each(['/', '/documents', '/documents/0b6f?tab=activity', '/projects/1#task'])('accepts %s', (link) => {
    expect(isAppRelativeLink(link)).toBe(true);
  });

  it.each([
    'https://evil.test',
    'javascript:alert(1)',
    '//evil.test/path',
    '/\\evil.test',
    '/docs\\..\\x',
    'documents',
    '',
    '/with space',
    '/tab\tinside',
    `/${'a'.repeat(300)}`,
  ])('rejects %s', (link) => {
    expect(isAppRelativeLink(link)).toBe(false);
  });
});
