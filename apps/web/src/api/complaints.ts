import type {
  AssignComplaintInput,
  CommentDto,
  ComplaintAssignedDto,
  ComplaintCreatedDto,
  ComplaintDetailDto,
  ComplaintPriority,
  ComplaintSortField,
  ComplaintStatus,
  ComplaintStatusUpdatedDto,
  ComplaintSummaryDto,
  CreateCommentInput,
  CreateComplaintInput,
  PaginationMeta,
  SortOrder,
  TransitionStatusInput,
  UpdateComplaintMetadataInput,
} from '@campusdesk/shared';
import { apiRequest, buildQueryString } from './client.js';

export interface ComplaintListFilters {
  q?: string | undefined;
  status?: ComplaintStatus | undefined;
  priority?: ComplaintPriority | undefined;
  categoryId?: string | undefined;
  sortBy?: ComplaintSortField | undefined;
  sortOrder?: SortOrder | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export interface PaginatedItems<T> {
  items: T[];
  pagination?: PaginationMeta | undefined;
}

export async function listComplaints(
  filters: ComplaintListFilters = {},
): Promise<PaginatedItems<ComplaintSummaryDto>> {
  const qs = buildQueryString({
    q: filters.q,
    status: filters.status,
    priority: filters.priority,
    categoryId: filters.categoryId,
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder,
    page: filters.page,
    limit: filters.limit,
  });
  const result = await apiRequest<{ items: ComplaintSummaryDto[] }>(`/api/complaints${qs}`);
  return {
    items: result.data.items,
    pagination: result.pagination,
  };
}

export async function createComplaint(input: CreateComplaintInput): Promise<ComplaintCreatedDto> {
  const result = await apiRequest<ComplaintCreatedDto>('/api/complaints', {
    method: 'POST',
    body: input,
  });
  return result.data;
}

export async function getComplaintDetail(id: string): Promise<ComplaintDetailDto> {
  const result = await apiRequest<ComplaintDetailDto>(
    `/api/complaints/${encodeURIComponent(id)}`,
  );
  return result.data;
}

export async function addComplaintComment(
  id: string,
  input: CreateCommentInput,
): Promise<CommentDto> {
  const result = await apiRequest<CommentDto>(
    `/api/complaints/${encodeURIComponent(id)}/comments`,
    {
      method: 'POST',
      body: input,
    },
  );
  return result.data;
}

export async function updateComplaintMetadata(
  id: string,
  input: UpdateComplaintMetadataInput,
): Promise<void> {
  await apiRequest<unknown>(`/api/complaints/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });
}

export async function transitionComplaintStatus(
  id: string,
  input: TransitionStatusInput,
): Promise<ComplaintStatusUpdatedDto> {
  const payload: { status: TransitionStatusInput['status']; reason?: string } = {
    status: input.status,
  };
  if (input.reason !== undefined && input.reason !== '') {
    payload.reason = input.reason;
  }
  const result = await apiRequest<ComplaintStatusUpdatedDto>(
    `/api/complaints/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
  return result.data;
}

export async function assignComplaintFaculty(
  id: string,
  input: AssignComplaintInput,
): Promise<ComplaintAssignedDto> {
  const result = await apiRequest<ComplaintAssignedDto>(
    `/api/complaints/${encodeURIComponent(id)}/assign`,
    {
      method: 'POST',
      body: input,
    },
  );
  return result.data;
}
