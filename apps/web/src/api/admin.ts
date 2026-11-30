import type {
  AdminMetricsDto,
  AuditEventDto,
  AuditOutcome,
  AuditTargetType,
  CategoryDto,
  ComplaintDetailDto,
  ComplaintStatus,
  ComplaintSummaryDto,
  CreateCategoryInput,
  CreateDepartmentInput,
  CreateUserInput,
  DepartmentDto,
  UpdateCategoryInput,
  UpdateDepartmentInput,
  UpdateUserInput,
  UserDto,
  UserRole,
} from '@campusdesk/shared';
import { apiRequest, buildQueryString } from './client.js';
import type { PaginatedItems } from './complaints.js';

export async function getAdminMetrics(): Promise<AdminMetricsDto> {
  const result = await apiRequest<AdminMetricsDto>('/api/admin/metrics');
  return result.data;
}

export interface AdminUsersFilter {
  role?: UserRole | undefined;
  isActive?: boolean | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export async function listAdminUsers(
  filters: AdminUsersFilter = {},
): Promise<PaginatedItems<UserDto>> {
  const qs = buildQueryString({
    role: filters.role,
    isActive: filters.isActive,
    page: filters.page,
    limit: filters.limit,
  });
  const result = await apiRequest<{ items: UserDto[] }>(`/api/admin/users${qs}`);
  return {
    items: result.data.items,
    pagination: result.pagination,
  };
}

export async function createAdminUser(input: CreateUserInput): Promise<UserDto> {
  const result = await apiRequest<UserDto>('/api/admin/users', {
    method: 'POST',
    body: input,
  });
  return result.data;
}

export async function updateAdminUser(id: string, input: UpdateUserInput): Promise<UserDto> {
  const result = await apiRequest<UserDto>(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });
  return result.data;
}

export async function listAdminDepartments(): Promise<DepartmentDto[]> {
  const result = await apiRequest<{ items: DepartmentDto[] }>('/api/admin/departments');
  return result.data.items;
}

export async function createAdminDepartment(input: CreateDepartmentInput): Promise<DepartmentDto> {
  const result = await apiRequest<DepartmentDto>('/api/admin/departments', {
    method: 'POST',
    body: input,
  });
  return result.data;
}

export async function updateAdminDepartment(
  id: string,
  input: UpdateDepartmentInput,
): Promise<DepartmentDto> {
  const result = await apiRequest<DepartmentDto>(
    `/api/admin/departments/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
  return result.data;
}

export async function listAdminCategories(): Promise<CategoryDto[]> {
  const result = await apiRequest<{ items: CategoryDto[] }>('/api/admin/categories');
  return result.data.items;
}

export async function createAdminCategory(input: CreateCategoryInput): Promise<CategoryDto> {
  const result = await apiRequest<CategoryDto>('/api/admin/categories', {
    method: 'POST',
    body: input,
  });
  return result.data;
}

export async function updateAdminCategory(
  id: string,
  input: UpdateCategoryInput,
): Promise<CategoryDto> {
  const result = await apiRequest<CategoryDto>(
    `/api/admin/categories/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
  return result.data;
}

export interface AuditEventsFilter {
  actorUserId?: string | undefined;
  action?: string | undefined;
  targetType?: AuditTargetType | undefined;
  targetId?: string | undefined;
  outcome?: AuditOutcome | undefined;
  from?: string | undefined;
  to?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export async function listAuditEvents(
  filters: AuditEventsFilter = {},
): Promise<PaginatedItems<AuditEventDto>> {
  const qs = buildQueryString({
    actorUserId: filters.actorUserId,
    action: filters.action,
    targetType: filters.targetType,
    targetId: filters.targetId,
    outcome: filters.outcome,
    from: filters.from,
    to: filters.to,
    page: filters.page,
    limit: filters.limit,
  });
  const result = await apiRequest<{ items: AuditEventDto[] }>(`/api/admin/audit-events${qs}`);
  return {
    items: result.data.items,
    pagination: result.pagination,
  };
}

export interface SupportComplaintListFilter {
  reason: string;
  q?: string | undefined;
  status?: ComplaintStatus | undefined;
  departmentId?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export async function listSupportComplaints(
  filters: SupportComplaintListFilter,
): Promise<PaginatedItems<ComplaintSummaryDto>> {
  const qs = buildQueryString({
    reason: filters.reason,
    q: filters.q,
    status: filters.status,
    departmentId: filters.departmentId,
    page: filters.page,
    limit: filters.limit,
  });
  const result = await apiRequest<{ items: ComplaintSummaryDto[] }>(
    `/api/admin/support/complaints${qs}`,
  );
  return {
    items: result.data.items,
    pagination: result.pagination,
  };
}

export async function getSupportComplaintDetail(
  id: string,
  reason: string,
): Promise<ComplaintDetailDto> {
  const qs = buildQueryString({ reason });
  const result = await apiRequest<ComplaintDetailDto>(
    `/api/admin/support/complaints/${encodeURIComponent(id)}${qs}`,
  );
  return result.data;
}
