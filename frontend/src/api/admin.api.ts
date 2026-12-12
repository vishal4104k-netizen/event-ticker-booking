import {
  AdminDashboardStats,
  AdminEventReport,
  AuditLogItem,
  BookingWithEvent,
  User,
  UserRole
} from '../types';
import { apiRequest } from './client';

export function getAdminDashboard(token: string): Promise<AdminDashboardStats> {
  return apiRequest<AdminDashboardStats>('/api/admin/dashboard', {}, token);
}

export function getAdminBookings(
  token: string,
  params: { q?: string; eventId?: string; status?: string; page?: number; limit?: number } = {}
): Promise<{
  items: Array<BookingWithEvent & { user: User }>;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/api/admin/bookings${suffix}`, {}, token);
}

export function getAdminReports(token: string): Promise<AdminEventReport[]> {
  return apiRequest<AdminEventReport[]>('/api/admin/reports', {}, token);
}

export function getAdminUsers(token: string): Promise<User[]> {
  return apiRequest<User[]>('/api/admin/users', {}, token);
}

export function updateUserRole(userId: string, role: UserRole, token: string): Promise<User> {
  return apiRequest<User>(
    `/api/admin/users/${userId}/role`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role })
    },
    token
  );
}

export function getAuditLogs(token: string): Promise<AuditLogItem[]> {
  return apiRequest<AuditLogItem[]>('/api/admin/audit-logs', {}, token);
}
