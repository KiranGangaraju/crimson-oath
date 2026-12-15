import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { dueState, isValidProjectKey, suggestProjectKey, taskKey } from '@vellum/shared';
import { CreateProjectDto, MoveTaskDto, ReplaceMembersDto, UpdateTaskDto } from './dto/projects.dto';

const errorsFor = async <T extends object>(cls: new () => T, plain: object) =>
  (await validate(plainToInstance(cls, plain), { whitelist: true, forbidNonWhitelisted: true })).map((e) => e.property);

describe('project keys', () => {
  it('accepts 2–6 upper-case letters only', () => {
    expect(['VE', 'VEL', 'ABCDEF'].every(isValidProjectKey)).toBe(true);
    expect(['V', 'ABCDEFG', 'vel', 'VE1', 'V-L', ''].some(isValidProjectKey)).toBe(false);
  });

  it('suggests a key from the project name', () => {
    expect(suggestProjectKey('Vellum Launch Plan')).toBe('VLP');
    expect(suggestProjectKey('Atlas')).toBe('ATLA');
    expect(suggestProjectKey('Q4 roadmap')).toBe('QR');
    expect(suggestProjectKey('Één twee drie vier vijf zes zeven')).toBe('ETDVVZ');
    expect(suggestProjectKey('42')).toBe('');
    expect(isValidProjectKey(suggestProjectKey('Moonlit garden redesign'))).toBe(true);
  });

  it('formats task keys', () => {
    expect(taskKey('VEL', 12)).toBe('VEL-12');
  });

  it('normalises the key in the create DTO and rejects invalid ones', async () => {
    const valid = { name: 'Launch', key: ' vel ', color: 'sakura' };
    expect(plainToInstance(CreateProjectDto, valid).key).toBe('VEL');
    expect(await errorsFor(CreateProjectDto, valid)).toEqual([]);
    expect(await errorsFor(CreateProjectDto, { ...valid, key: 'V1' })).toEqual(['key']);
    expect(await errorsFor(CreateProjectDto, { ...valid, key: 'TOOLONG' })).toEqual(['key']);
    expect(await errorsFor(CreateProjectDto, { ...valid, color: '#ff0000' })).toEqual(['color']);
    expect(await errorsFor(CreateProjectDto, { ...valid, ownerId: 'x' })).toEqual(['ownerId']);
  });

  it('validates nested members, task updates and moves', async () => {
    expect(await errorsFor(ReplaceMembersDto, { members: [{ userId: 'nope', role: 'OWNER' }] })).toEqual(['members']);
    expect(await errorsFor(ReplaceMembersDto, { members: [{ userId: '3f1c2a4e-8b7d-4c6e-9a1b-2d3e4f5a6b7c', role: 'ADMIN' }] })).toEqual(['members']);
    expect(await errorsFor(UpdateTaskDto, { assigneeId: null, dueDate: '' })).toEqual([]);
    expect(await errorsFor(UpdateTaskDto, { dueDate: '12/01/2030' })).toEqual(['dueDate']);
    expect(await errorsFor(UpdateTaskDto, { labels: ['ok', '<b>'] })).toEqual(['labels']);
    expect(plainToInstance(UpdateTaskDto, { labels: [' UI '] }).labels).toEqual(['ui']);
    expect(await errorsFor(MoveTaskDto, { status: 'BLOCKED' })).toEqual(['status']);
  });

  it('classifies due dates', () => {
    expect(dueState('2030-01-01', 'TODO', '2030-01-02')).toBe('overdue');
    expect(dueState('2030-01-04', 'TODO', '2030-01-02')).toBe('due-soon');
    expect(dueState('2030-02-01', 'TODO', '2030-01-02')).toBe('upcoming');
    expect(dueState('2030-01-01', 'DONE', '2030-01-02')).toBe('done');
    expect(dueState(null, 'TODO', '2030-01-02')).toBe('none');
  });
});
