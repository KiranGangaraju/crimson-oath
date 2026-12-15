import { Injectable, StreamableFile } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  NOTIFICATION_TYPES,
  type AccentColor,
  type CalendarEventItem,
  type EventProjectRef,
  type FieldError,
} from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import { can, type AuthUser, type RequestContext } from '../common/auth-user';
import { contentDisposition } from '../common/utils/http';
import { blankToNull, slugify } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { NotificationCenterService, type NotifyInput } from '../notification-center/notification-center.service';
import { AppConfigService } from '../config/app-config.service';
import { toUserRef, userRefSelect } from '../users/user.mapper';
import {
  canEditEvent,
  describeWhen,
  diffAttendees,
  rangeErrors,
  resolveEventWindow,
  scheduleChanged,
  visibleEventWhere,
  type Viewer,
} from './calendar.rules';
import { buildIcs } from './ics';
import type { EventDto, EventRangeQueryDto, RescheduleEventDto, RsvpDto } from './dto/calendar.dto';

const projectRefSelect = { id: true, key: true, name: true, color: true } satisfies Prisma.ProjectSelect;

const eventInclude = {
  organizer: { select: userRefSelect },
  project: { select: projectRefSelect },
  attendees: {
    include: { user: { select: userRefSelect } },
    orderBy: [{ user: { firstName: 'asc' } }, { user: { lastName: 'asc' } }],
  },
} satisfies Prisma.CalendarEventInclude;

type EventRecord = Prisma.CalendarEventGetPayload<{ include: typeof eventInclude }>;

const viewerOf = (user: AuthUser): Viewer => ({ id: user.id, manager: can(user, 'calendar.manage') });
const eventLink = (id: string) => `/calendar?event=${id}`;

@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogsService,
    private readonly notifications: NotificationCenterService,
    private readonly config: AppConfigService,
  ) {}

  /** Events overlapping [from, to) that the user can see. */
  async list(user: AuthUser, query: EventRangeQueryDto): Promise<CalendarEventItem[]> {
    const from = new Date(query.from);
    const to = new Date(query.to);
    const errors = rangeErrors(from, to);
    if (errors.length) throw AppException.validation(errors);
    const rows = await this.prisma.calendarEvent.findMany({
      where: { AND: [visibleEventWhere(viewerOf(user)), { startsAt: { lt: to } }, { endsAt: { gt: from } }] },
      include: eventInclude,
      orderBy: [{ startsAt: 'asc' }, { endsAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map((r) => this.toItem(r, user));
  }

  /** The next events the user organises or attends (declined invitations are left out). */
  async upcoming(user: AuthUser, limit: number): Promise<CalendarEventItem[]> {
    const rows = await this.prisma.calendarEvent.findMany({
      where: {
        endsAt: { gt: new Date() },
        OR: [{ organizerId: user.id }, { attendees: { some: { userId: user.id, response: { not: 'DECLINED' } } } }],
      },
      include: eventInclude,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map((r) => this.toItem(r, user));
  }

  async get(user: AuthUser, id: string): Promise<CalendarEventItem> {
    return this.toItem(await this.findVisible(user, id), user);
  }

  /** Projects the user may link an event to. */
  async projectOptions(user: AuthUser): Promise<EventProjectRef[]> {
    const rows = await this.prisma.project.findMany({
      where: { status: 'ACTIVE', OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] },
      select: projectRefSelect,
      orderBy: { name: 'asc' },
    });
    return rows.map((p) => ({ ...p, color: p.color as AccentColor }));
  }

  async create(user: AuthUser, dto: EventDto, ctx: RequestContext): Promise<CalendarEventItem> {
    const { startsAt, endsAt, attendeeIds, projectId } = await this.validate(user, dto, { organizerId: user.id, projectId: null });
    const event = await this.prisma.calendarEvent.create({
      data: {
        title: dto.title,
        description: blankToNull(dto.description),
        location: blankToNull(dto.location),
        startsAt,
        endsAt,
        allDay: dto.allDay,
        color: dto.color,
        visibility: dto.visibility,
        organizerId: user.id,
        projectId,
        attendees: attendeeIds.length ? { create: attendeeIds.map((userId) => ({ userId })) } : undefined,
      },
      include: eventInclude,
    });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.EVENT_CREATED,
      actorId: user.id,
      entityType: 'event',
      entityId: event.id,
      entityLabel: event.title,
      metadata: { attendees: attendeeIds.length, allDay: event.allDay },
      ipAddress: ctx.ipAddress,
    });
    const actor = await this.actorName(user.id);
    await this.notifications.notify(
      attendeeIds.map((userId) => this.notice(userId, user.id, NOTIFICATION_TYPES.EVENT_INVITED, `${actor} invited you to “${event.title}”`, event)),
    );
    return this.toItem(event, user);
  }

  async replace(user: AuthUser, id: string, dto: EventDto, ctx: RequestContext): Promise<CalendarEventItem> {
    const existing = await this.findEditable(user, id);
    const { startsAt, endsAt, attendeeIds, projectId } = await this.validate(user, dto, existing);
    const current = existing.attendees.map((a) => a.userId);
    const { added, kept, removed } = diffAttendees(current, attendeeIds, existing.organizerId);
    const moved = scheduleChanged(existing, { startsAt, endsAt, allDay: dto.allDay });

    const event = await this.prisma.$transaction(async (tx) => {
      if (removed.length) await tx.eventAttendee.deleteMany({ where: { eventId: id, userId: { in: removed } } });
      if (added.length) await tx.eventAttendee.createMany({ data: added.map((userId) => ({ eventId: id, userId })) });
      if (moved && kept.length) {
        await tx.eventAttendee.updateMany({ where: { eventId: id, userId: { in: kept } }, data: { response: 'PENDING', respondedAt: null } });
      }
      return tx.calendarEvent.update({
        where: { id },
        data: {
          title: dto.title,
          description: blankToNull(dto.description),
          location: blankToNull(dto.location),
          startsAt,
          endsAt,
          allDay: dto.allDay,
          color: dto.color,
          visibility: dto.visibility,
          projectId,
        },
        include: eventInclude,
      });
    });

    await this.activity.record({
      action: ACTIVITY_ACTIONS.EVENT_UPDATED,
      actorId: user.id,
      entityType: 'event',
      entityId: id,
      entityLabel: event.title,
      metadata: { rescheduled: moved, added: added.length, removed: removed.length },
      ipAddress: ctx.ipAddress,
    });
    const actor = await this.actorName(user.id);
    const updatedTitle = moved ? `${actor} rescheduled “${event.title}”` : `${actor} updated “${event.title}”`;
    await this.notifications.notify([
      ...kept.map((userId) => this.notice(userId, user.id, NOTIFICATION_TYPES.EVENT_UPDATED, updatedTitle, event)),
      ...added.map((userId) => this.notice(userId, user.id, NOTIFICATION_TYPES.EVENT_INVITED, `${actor} invited you to “${event.title}”`, event)),
      ...removed.map((userId) => ({
        userId,
        actorId: user.id,
        type: NOTIFICATION_TYPES.EVENT_CANCELLED,
        title: `${actor} removed you from “${event.title}”`,
        body: describeWhen(event),
        link: null,
      })),
      ...this.organizerNotice(user, existing.organizerId, updatedTitle, event),
    ]);
    return this.toItem(event, user);
  }

  async reschedule(user: AuthUser, id: string, dto: RescheduleEventDto, ctx: RequestContext): Promise<CalendarEventItem> {
    const existing = await this.findEditable(user, id);
    const allDay = dto.allDay ?? existing.allDay;
    const window = resolveEventWindow({ startsAt: dto.startsAt, endsAt: dto.endsAt, allDay });
    if (window.errors.length) throw AppException.validation(window.errors);
    const moved = scheduleChanged(existing, { startsAt: window.startsAt, endsAt: window.endsAt, allDay });
    if (!moved) return this.toItem(existing, user);

    const event = await this.prisma.$transaction(async (tx) => {
      await tx.eventAttendee.updateMany({ where: { eventId: id }, data: { response: 'PENDING', respondedAt: null } });
      return tx.calendarEvent.update({
        where: { id },
        data: { startsAt: window.startsAt, endsAt: window.endsAt, allDay },
        include: eventInclude,
      });
    });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.EVENT_UPDATED,
      actorId: user.id,
      entityType: 'event',
      entityId: id,
      entityLabel: event.title,
      metadata: { rescheduled: true, startsAt: event.startsAt.toISOString() },
      ipAddress: ctx.ipAddress,
    });
    const actor = await this.actorName(user.id);
    const title = `${actor} rescheduled “${event.title}”`;
    await this.notifications.notify([
      ...event.attendees.map((a) => this.notice(a.userId, user.id, NOTIFICATION_TYPES.EVENT_UPDATED, title, event)),
      ...this.organizerNotice(user, existing.organizerId, title, event),
    ]);
    return this.toItem(event, user);
  }

  async remove(user: AuthUser, id: string, ctx: RequestContext): Promise<void> {
    const existing = await this.findEditable(user, id);
    const actor = await this.actorName(user.id);
    const title = `${actor} cancelled “${existing.title}”`;
    // Notify first: once the event is gone its attendee rows are too.
    await this.notifications.notify([
      ...existing.attendees.map((a) => ({
        userId: a.userId,
        actorId: user.id,
        type: NOTIFICATION_TYPES.EVENT_CANCELLED,
        title,
        body: describeWhen(existing),
        link: null,
      })),
      ...this.organizerNotice(user, existing.organizerId, title, existing, NOTIFICATION_TYPES.EVENT_CANCELLED),
    ]);
    await this.prisma.calendarEvent.delete({ where: { id } });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.EVENT_DELETED,
      actorId: user.id,
      entityType: 'event',
      entityId: id,
      entityLabel: existing.title,
      metadata: { attendees: existing.attendees.length },
      ipAddress: ctx.ipAddress,
    });
  }

  async rsvp(user: AuthUser, id: string, dto: RsvpDto, ctx: RequestContext): Promise<CalendarEventItem> {
    const existing = await this.findVisible(user, id);
    if (!existing.attendees.some((a) => a.userId === user.id)) {
      throw AppException.forbidden('Only invited attendees can respond to this event');
    }
    await this.prisma.eventAttendee.update({
      where: { eventId_userId: { eventId: id, userId: user.id } },
      data: { response: dto.response, respondedAt: new Date() },
    });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.EVENT_RSVP,
      actorId: user.id,
      entityType: 'event',
      entityId: id,
      entityLabel: existing.title,
      metadata: { response: dto.response },
      ipAddress: ctx.ipAddress,
    });
    return this.get(user, id);
  }

  async ics(user: AuthUser, id: string): Promise<StreamableFile> {
    const event = await this.findVisible(user, id);
    const body = buildIcs({
      uid: `${event.id}@vellum`,
      title: event.title,
      description: event.description,
      location: event.location,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      allDay: event.allDay,
      visibility: event.visibility,
      organizer: { name: `${event.organizer.firstName} ${event.organizer.lastName}`, email: event.organizer.email },
      attendees: event.attendees.map((a) => ({ name: `${a.user.firstName} ${a.user.lastName}`, email: a.user.email, response: a.response })),
      url: `${this.config.frontendUrl}${eventLink(event.id)}`,
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
    });
    const buffer = Buffer.from(body, 'utf8');
    return new StreamableFile(buffer, {
      type: 'text/calendar; charset=utf-8',
      disposition: contentDisposition('attachment', `${slugify(event.title) || 'event'}.ics`),
      length: buffer.length,
    });
  }

  private async findVisible(user: AuthUser, id: string): Promise<EventRecord> {
    const event = await this.prisma.calendarEvent.findFirst({
      where: { AND: [{ id }, visibleEventWhere(viewerOf(user))] },
      include: eventInclude,
    });
    // 404 rather than 403 so that ids of events the user cannot see are not confirmed to exist.
    if (!event) throw AppException.notFound('Event');
    return event;
  }

  private async findEditable(user: AuthUser, id: string): Promise<EventRecord> {
    const event = await this.findVisible(user, id);
    const subject = { organizerId: event.organizerId, visibility: event.visibility, attendeeIds: event.attendees.map((a) => a.userId) };
    if (!canEditEvent(viewerOf(user), subject)) throw AppException.forbidden('Only the organiser can change this event');
    return event;
  }

  /** Business rules beyond the DTO: the time window, active attendees and project membership. */
  private async validate(
    user: AuthUser,
    dto: EventDto,
    existing: { organizerId: string; projectId: string | null },
  ): Promise<{ startsAt: Date; endsAt: Date; attendeeIds: string[]; projectId: string | null }> {
    const window = resolveEventWindow(dto);
    const errors: FieldError[] = [...window.errors];

    const attendeeIds = [...new Set(dto.attendeeIds)].filter((id) => id !== existing.organizerId);
    if (attendeeIds.length) {
      const active = await this.prisma.user.count({ where: { id: { in: attendeeIds }, status: 'ACTIVE' } });
      if (active !== attendeeIds.length) errors.push({ field: 'attendeeIds', message: 'Some attendees are not active members' });
    }

    const projectId = dto.projectId ?? null;
    // Keeping an existing link is always allowed (e.g. a manager editing someone else's event).
    if (projectId && projectId !== existing.projectId) {
      const member = await this.prisma.project.count({
        where: { id: projectId, OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] },
      });
      if (!member) errors.push({ field: 'projectId', message: 'Choose a project you are a member of' });
    }

    if (errors.length) throw AppException.validation(errors);
    return { startsAt: window.startsAt, endsAt: window.endsAt, attendeeIds, projectId };
  }

  private async actorName(userId: string): Promise<string> {
    const actor = await this.prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true } });
    return actor ? `${actor.firstName} ${actor.lastName}` : 'Someone';
  }

  private notice(
    userId: string,
    actorId: string,
    type: NotifyInput['type'],
    title: string,
    event: { id: string; startsAt: Date; endsAt: Date; allDay: boolean },
  ): NotifyInput {
    return { userId, actorId, type, title, body: describeWhen(event), link: eventLink(event.id) };
  }

  /** When a manager changes someone else's event, the organiser hears about it too. */
  private organizerNotice(
    user: AuthUser,
    organizerId: string,
    title: string,
    event: { id: string; startsAt: Date; endsAt: Date; allDay: boolean },
    type: NotifyInput['type'] = NOTIFICATION_TYPES.EVENT_UPDATED,
  ): NotifyInput[] {
    if (organizerId === user.id) return [];
    const notice = this.notice(organizerId, user.id, type, title, event);
    return [type === NOTIFICATION_TYPES.EVENT_CANCELLED ? { ...notice, link: null } : notice];
  }

  private toItem(row: EventRecord, user: AuthUser): CalendarEventItem {
    const mine = row.attendees.find((a) => a.userId === user.id);
    const subject = { organizerId: row.organizerId, visibility: row.visibility, attendeeIds: row.attendees.map((a) => a.userId) };
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      location: row.location,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      allDay: row.allDay,
      color: row.color as AccentColor,
      visibility: row.visibility,
      organizer: toUserRef(row.organizer),
      project: row.project ? { ...row.project, color: row.project.color as AccentColor } : null,
      attendees: row.attendees.map((a) => ({ user: toUserRef(a.user), response: a.response, respondedAt: a.respondedAt?.toISOString() ?? null })),
      myResponse: mine?.response ?? null,
      isOrganizer: row.organizerId === user.id,
      canEdit: canEditEvent(viewerOf(user), subject),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
