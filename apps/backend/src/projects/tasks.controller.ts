import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { MyTask, TaskComment, TaskDetail, TaskSummary } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import { CommentDto, MoveTaskDto, MyTasksQueryDto, UpdateTaskDto } from './dto/projects.dto';
import { TasksService } from './tasks.service';

@ApiTags('Tasks')
@ApiCookieAuth('access-token')
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  // Declared before ':id' so that "mine" is not parsed as an id.
  @Get('mine')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Open tasks assigned to me across my active projects, soonest due first' })
  mine(@CurrentUser() user: AuthUser, @Query() query: MyTasksQueryDto): Promise<MyTask[]> {
    return this.tasks.mine(user, query.limit);
  }

  @Get(':id')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Task details' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string): Promise<TaskDetail> {
    return this.tasks.get(user, id);
  }

  @Patch(':id')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Edit a task (owner or editor); a new assignee is notified' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: UpdateTaskDto, @ReqContext() ctx: RequestContext): Promise<TaskDetail> {
    return this.tasks.update(user, id, dto, ctx);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Delete a task (owner or editor)' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    return this.tasks.remove(user, id, ctx);
  }

  @Put(':id/position')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Move a task to a column and position (drag and drop)', description: 'Send afterId (task above) and/or beforeId (task below); neither appends to the column.' })
  move(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: MoveTaskDto, @ReqContext() ctx: RequestContext): Promise<TaskSummary> {
    return this.tasks.move(user, id, dto, ctx);
  }

  @Get(':id/comments')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: "A task's comments, oldest first" })
  comments(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string): Promise<TaskComment[]> {
    return this.tasks.comments(user, id);
  }

  @Post(':id/comments')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Comment on a task (owner or editor); the assignee and reporter are notified' })
  addComment(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: CommentDto, @ReqContext() ctx: RequestContext): Promise<TaskComment> {
    return this.tasks.addComment(user, id, dto, ctx);
  }

  @Patch(':taskId/comments/:commentId')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Edit your own comment' })
  editComment(
    @CurrentUser() user: AuthUser,
    @Param('taskId', ParseIdPipe) taskId: string,
    @Param('commentId', ParseIdPipe) commentId: string,
    @Body() dto: CommentDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<TaskComment> {
    return this.tasks.editComment(user, taskId, commentId, dto, ctx);
  }

  @Delete(':taskId/comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Delete a comment (author, project owner or projects.manage)' })
  deleteComment(
    @CurrentUser() user: AuthUser,
    @Param('taskId', ParseIdPipe) taskId: string,
    @Param('commentId', ParseIdPipe) commentId: string,
    @ReqContext() ctx: RequestContext,
  ): Promise<void> {
    return this.tasks.deleteComment(user, taskId, commentId, ctx);
  }
}
