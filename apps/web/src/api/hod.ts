import type { HodFacultyDto, HodMetricsDto } from '@campusdesk/shared';
import { apiRequest } from './client.js';

export async function getHodMetrics(): Promise<HodMetricsDto> {
  const result = await apiRequest<HodMetricsDto>('/api/hod/metrics');
  return result.data;
}

export async function getHodFaculty(): Promise<HodFacultyDto[]> {
  const result = await apiRequest<{ items: HodFacultyDto[] }>('/api/hod/faculty');
  return result.data.items;
}
