import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ProjectBoard, ProjectDetail, ProjectSummary, TaskDetail, TaskSummary } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import type { Paginated } from '../common/utils/pagination';
import { BoardQueryDto, CreateProjectDto, CreateTaskDto, ProjectQueryDto, ReplaceMembersDto, TaskQueryDto, UpdateProjectDto } from './dto/projects.dto';
import { ProjectsService } from './projects.service';
import { TasksService } from './tasks.service';

@ApiTags('Projects')
@ApiCookieAuth('access-token')
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly tasks: TasksService,
  ) {}

  @Get()
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Search, filter, sort and paginate projects you belong to (all projects with projects.manage)' })
  list(@CurrentUser() user: AuthUser, @Query() query: ProjectQueryDto): Promise<Paginated<ProjectSummary>> {
    return this.projects.list(user, query);
  }

  @Post()
  @RequirePermissions('projects.create')
  @ApiOperation({ summary: 'Create a project; the creator becomes an owner and added members are notified', description: 'Returns 409 when the key is taken.' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto, @ReqContext() ctx: RequestContext): Promise<ProjectDetail> {
    return this.projects.create(user, dto, ctx);
  }

  @Get(':id')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Project details with members, roles and task counts' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string): Promise<ProjectDetail> {
    return this.projects.get(user, id);
  }

  @Patch(':id')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Edit name, description, colour or status (project owner or projects.manage)' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: UpdateProjectDto, @ReqContext() ctx: RequestContext): Promise<ProjectDetail> {
    return this.projects.update(user, id, dto, ctx);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Delete a project and its tasks (project owner or projects.manage)' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    return this.projects.remove(user, id, ctx);
  }

  @Put(':id/members')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Replace the member list (project owner or projects.manage); at least one owner must remain' })
  replaceMembers(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: ReplaceMembersDto, @ReqContext() ctx: RequestContext): Promise<ProjectDetail> {
    return this.projects.replaceMembers(user, id, dto, ctx);
  }

  @Get(':id/board')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Kanban board: tasks grouped by status and ordered by position' })
  board(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Query() query: BoardQueryDto): Promise<ProjectBoard> {
    return this.tasks.board(user, id, query);
  }

  @Get(':id/tasks')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Paginated task list with filters and sorting' })
  listTasks(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Query() query: TaskQueryDto): Promise<Paginated<TaskSummary>> {
    return this.tasks.list(user, id, query);
  }

  @Post(':id/tasks')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Create a task (owner or editor); the assignee is notified' })
  createTask(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: CreateTaskDto, @ReqContext() ctx: RequestContext): Promise<TaskDetail> {
    return this.tasks.create(user, id, dto, ctx);
  }
}
