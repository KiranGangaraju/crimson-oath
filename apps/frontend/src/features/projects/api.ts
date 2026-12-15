import type {
  CreateTaskRequest,
  CreateProjectRequest,
  MoveTaskRequest,
  ProjectBoard,
  ProjectDetail,
  ProjectMemberInput,
  TaskComment,
  TaskDetail,
  TaskSummary,
  UpdateProjectRequest,
  UpdateTaskRequest,
} from '@vellum/shared';
import { api } from '@/lib/api/client';

/** Every projects query key starts with this prefix, so invalidating it refreshes the whole module. */
export const PROJECTS_KEY = 'projects';

export const projectKeys = {
  list: (query: object) => `${PROJECTS_KEY}:list:${JSON.stringify(query)}`,
  detail: (id: string) => `${PROJECTS_KEY}:detail:${id}`,
  board: (id: string, filters: object) => `${PROJECTS_KEY}:board:${id}:${JSON.stringify(filters)}`,
  tasks: (id: string, query: object) => `${PROJECTS_KEY}:tasks:${id}:${JSON.stringify(query)}`,
  task: (id: string) => `${PROJECTS_KEY}:task:${id}`,
  comments: (taskId: string) => `${PROJECTS_KEY}:comments:${taskId}`,
};

/** Other modules that show project or task data (e.g. the dashboard's "my tasks"). */
export const RELATED_KEYS = ['dashboard', 'tasks'];

export const fetchProject = (id: string, signal?: AbortSignal) => api.get<ProjectDetail>(`/projects/${id}`, { signal });
export const createProject = (body: CreateProjectRequest) => api.post<ProjectDetail>('/projects', body);
export const updateProject = (id: string, body: UpdateProjectRequest) => api.patch<ProjectDetail>(`/projects/${id}`, body);
export const deleteProject = (id: string) => api.delete(`/projects/${id}`);
export const replaceMembers = (id: string, members: ProjectMemberInput[]) => api.put<ProjectDetail>(`/projects/${id}/members`, { members });

export const fetchBoard = (id: string, filters: Record<string, string>, signal?: AbortSignal) =>
  api.get<ProjectBoard>(`/projects/${id}/board`, { query: filters, signal });
export const createTask = (projectId: string, body: CreateTaskRequest) => api.post<TaskDetail>(`/projects/${projectId}/tasks`, body);
export const fetchTask = (id: string, signal?: AbortSignal) => api.get<TaskDetail>(`/tasks/${id}`, { signal });
export const updateTask = (id: string, body: UpdateTaskRequest) => api.patch<TaskDetail>(`/tasks/${id}`, body);
export const deleteTask = (id: string) => api.delete(`/tasks/${id}`);
export const moveTask = (id: string, body: MoveTaskRequest) => api.put<TaskSummary>(`/tasks/${id}/position`, body);

export const fetchComments = (taskId: string, signal?: AbortSignal) => api.get<TaskComment[]>(`/tasks/${taskId}/comments`, { signal });
export const addComment = (taskId: string, body: string) => api.post<TaskComment>(`/tasks/${taskId}/comments`, { body });
export const editComment = (taskId: string, commentId: string, body: string) => api.patch<TaskComment>(`/tasks/${taskId}/comments/${commentId}`, { body });
export const deleteComment = (taskId: string, commentId: string) => api.delete(`/tasks/${taskId}/comments/${commentId}`);
