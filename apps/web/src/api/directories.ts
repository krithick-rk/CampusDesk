import type { CategorySummaryDto, DepartmentSummaryDto } from '@campusdesk/shared';
import { apiRequest } from './client.js';

export async function getActiveDepartments(): Promise<DepartmentSummaryDto[]> {
  const result = await apiRequest<{ items: DepartmentSummaryDto[] }>('/api/departments');
  return result.data.items;
}

export async function getActiveCategories(): Promise<CategorySummaryDto[]> {
  const result = await apiRequest<{ items: CategorySummaryDto[] }>('/api/categories');
  return result.data.items;
}
