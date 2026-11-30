import type {
  AuditAction,
  AuditOutcome,
  AuditTargetType,
  CommentVisibility,
  ComplaintPriority,
  ComplaintStatus,
  NotificationType,
  UserRole,
} from './domain.js';

export interface DepartmentSummaryDto {
  id: string;
  code: string;
  name: string;
}

export interface DepartmentDto extends DepartmentSummaryDto {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategorySummaryDto {
  id: string;
  name: string;
}

export interface CategoryDto extends CategorySummaryDto {
  isActive: boolean;
  createdAt: string;
}

export interface UserSummaryDto {
  id: string;
  displayName: string;
}

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  departmentId: string | null;
  department: DepartmentSummaryDto | null;
  isActive: boolean;
  supportAccessEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  departmentId: string | null;
  department: DepartmentSummaryDto | null;
  supportAccessEnabled: boolean;
}

export interface SessionUserDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  departmentId: string | null;
  supportAccessEnabled: boolean;
}

export interface HealthResponseData {
  status: 'ok';
  mode: 'secure';
}

export interface LoginResponseData {
  user: AuthUserDto;
  csrfToken: string;
}

export interface SessionResponseData {
  user: SessionUserDto;
  csrfToken: string;
}

export interface CsrfResponseData {
  csrfToken: string;
}

export interface MeResponseData {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: DepartmentSummaryDto | null;
  supportAccessEnabled: boolean;
}

export interface HodFacultyDto {
  id: string;
  displayName: string;
  email: string;
}

export interface CommentAuthorDto {
  id: string;
  displayName: string;
  role: UserRole;
}

export interface CommentDto {
  id: string;
  author: CommentAuthorDto;
  body: string;
  visibility: CommentVisibility;
  createdAt: string;
}

export interface StatusHistoryDto {
  id: string;
  oldStatus: ComplaintStatus | null;
  newStatus: ComplaintStatus;
  reason: string | null;
  changedBy: UserSummaryDto;
  createdAt: string;
}

export interface ComplaintSummaryDto {
  id: string;
  ticketRef: string;
  subject: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  department: DepartmentSummaryDto;
  category: CategorySummaryDto;
  assignedTo: UserSummaryDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintCreatedDto {
  id: string;
  ticketRef: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  createdAt: string;
}

export interface ComplaintStatusUpdatedDto {
  id: string;
  ticketRef: string;
  status: ComplaintStatus;
  resolvedAt: string | null;
  updatedAt: string;
}

export interface ComplaintAssignedDto {
  id: string;
  ticketRef: string;
  status: ComplaintStatus;
  assignedTo: UserSummaryDto;
}

export interface ComplaintDetailDto {
  id: string;
  ticketRef: string;
  subject: string;
  description: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  resolvedAt: string | null;
  department: DepartmentSummaryDto;
  category: CategorySummaryDto;
  createdBy: UserSummaryDto;
  assignedTo: UserSummaryDto | null;
  comments: CommentDto[];
  statusHistory: StatusHistoryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  resourceId: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface AuditEventDto {
  id: string;
  actorUserId: string | null;
  action: AuditAction | string;
  targetType: AuditTargetType;
  targetId: string | null;
  requestId: string;
  outcome: AuditOutcome;
  metadataMinimized: Record<string, unknown> | null;
  createdAt: string;
}

export interface HodMetricsDto {
  departmentId: string;
  totalComplaints: number;
  openBacklog: number;
  byStatus: Record<ComplaintStatus, number>;
  byPriority: Record<ComplaintPriority, number>;
  averageResolutionHours: number | null;
}

export interface DepartmentComplaintCountDto {
  departmentId: string;
  code: string;
  name: string;
  count: number;
}

export interface AdminMetricsDto {
  usersByRole: Record<UserRole, number>;
  totalDepartments: number;
  activeDepartments: number;
  totalComplaints: number;
  complaintsByStatus: Record<ComplaintStatus, number>;
  complaintsByDepartment: DepartmentComplaintCountDto[];
}
