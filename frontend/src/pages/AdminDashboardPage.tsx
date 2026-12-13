import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Calendar, Edit2, Plus, PlusCircle, Shield, Trash2, Users } from 'lucide-react';
import {
  addEventSeats,
  createEvent,
  CreateEventPayload,
  deleteEvent,
  searchEvents,
  updateEvent
} from '../api/events.api';
import {
  getAdminBookings,
  getAdminDashboard,
  getAdminReports,
  getAdminUsers,
  getAuditLogs,
  updateUserRole
} from '../api/admin.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { EventFormModal } from '../features/admin/EventFormModal';
import { EventItem, UserRole } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';

type AdminTab = 'OVERVIEW' | 'EVENTS' | 'BOOKINGS' | 'USERS';

export function AdminDashboardPage() {
  const { token, isSuperAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<AdminTab>('OVERVIEW');
  const [bookingSearch, setBookingSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [seatInputs, setSeatInputs] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const dashboardQuery = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => getAdminDashboard(token as string),
    enabled: Boolean(token)
  });

  const reportsQuery = useQuery({
    queryKey: ['admin', 'reports'],
    queryFn: () => getAdminReports(token as string),
    enabled: Boolean(token) && activeTab === 'OVERVIEW'
  });

  const eventsQuery = useQuery({
    queryKey: ['events', 'admin-list'],
    queryFn: () => searchEvents({ limit: 50, sortBy: 'startsAt', sortOrder: 'asc' }),
    enabled: activeTab === 'EVENTS'
  });

  const bookingsQuery = useQuery({
    queryKey: ['admin', 'bookings', bookingSearch],
    queryFn: () => getAdminBookings(token as string, { q: bookingSearch || undefined }),
    enabled: Boolean(token) && activeTab === 'BOOKINGS'
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => getAdminUsers(token as string),
    enabled: Boolean(token) && activeTab === 'USERS'
  });

  const auditLogsQuery = useQuery({
    queryKey: ['admin', 'audit-logs'],
    queryFn: () => getAuditLogs(token as string),
    enabled: Boolean(token) && isSuperAdmin && activeTab === 'USERS'
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['admin'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateEventPayload) => createEvent(payload, token as string),
    onSuccess: (created) => {
      setModalOpen(false);
      setFeedback({ type: 'success', text: `Event "${created.name}" created.` });
      invalidateAll();
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateEventPayload }) =>
      updateEvent(id, payload, token as string),
    onSuccess: (updated) => {
      setModalOpen(false);
      setEditingEvent(null);
      setFeedback({ type: 'success', text: `Event "${updated.name}" updated.` });
      invalidateAll();
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteEvent(id, token as string),
    onSuccess: (res) => {
      setFeedback({
        type: 'success',
        text: res.softDeleted
          ? 'Event archived (soft-deleted) to preserve existing booking history.'
          : 'Event deleted successfully.'
      });
      invalidateAll();
    }
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ id, seats }: { id: string; seats: number }) =>
      addEventSeats(id, seats, token as string),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        text: `Updated "${updated.name}" to ${updated.availableSeats} / ${updated.totalSeats} seats.`
      });
      invalidateAll();
    }
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      updateUserRole(userId, role, token as string),
    onSuccess: (updated) => {
      setFeedback({ type: 'success', text: `Updated ${updated.email} role to ${updated.role}.` });
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to update role.'
      });
    }
  });

  const modalError =
    createMutation.error instanceof ApiClientError
      ? createMutation.error.message
      : updateMutation.error instanceof ApiClientError
        ? updateMutation.error.message
        : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            {isSuperAdmin ? 'Super Admin Console' : 'Admin Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor revenue, manage events & seat layouts, inspect bookings, and audit permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEvent(null);
            createMutation.reset();
            updateMutation.reset();
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create Event
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('OVERVIEW')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            activeTab === 'OVERVIEW'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Overview & Reports
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('EVENTS')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            activeTab === 'EVENTS'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <Calendar className="h-4 w-4" />
          Events & Seats
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('BOOKINGS')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            activeTab === 'BOOKINGS'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          All Bookings
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('USERS')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            activeTab === 'USERS'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <Users className="h-4 w-4" />
          Users {isSuperAdmin ? '& Audit Logs' : ''}
        </button>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTab === 'OVERVIEW' && (
        <div className="space-y-6">
          {dashboardQuery.data && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Total Revenue</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatCurrency(dashboardQuery.data.totalRevenue)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Confirmed Bookings</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {dashboardQuery.data.confirmedBookings} / {dashboardQuery.data.totalBookings}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Active Events</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {dashboardQuery.data.totalEvents}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Seats Booked / Total</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {dashboardQuery.data.bookedSeats} / {dashboardQuery.data.totalSeats}
                </p>
              </div>
            </div>
          )}

          {reportsQuery.data && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Venue</th>
                    <th className="px-4 py-3">Occupancy</th>
                    <th className="px-4 py-3">Bookings</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportsQuery.data.map((r) => (
                    <tr key={r.eventId}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                      <td className="px-4 py-3 text-slate-600">{r.venue}</td>
                      <td className="px-4 py-3">
                        {r.bookedSeats} / {r.totalSeats}
                      </td>
                      <td className="px-4 py-3">{r.confirmedBookings}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatCurrency(r.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'EVENTS' && eventsQuery.data && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Date & Venue</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3">Add Seats</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {eventsQuery.data.items.map((event) => {
                const seatsToAdd = seatInputs[event.id] ?? 10;
                return (
                  <tr key={event.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{event.name}</p>
                      <p className="font-mono text-xs text-slate-500">{event.eventCode}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <p>{formatDateTime(event.startsAt)}</p>
                      <p className="text-xs text-slate-500">{event.venue}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatCurrency(event.ticketPrice)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">{event.availableSeats}</span> /{' '}
                      {event.totalSeats}
                      <p className="text-xs text-slate-500">
                        Limit: {event.minSeatsPerBooking ?? 6}–{event.maxSeatsPerUser ?? 10} / user
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          aria-label={`Seats to add for ${event.name}`}
                          value={seatsToAdd}
                          onChange={(e) =>
                            setSeatInputs((prev) => ({
                              ...prev,
                              [event.id]: Number(e.target.value)
                            }))
                          }
                          className="w-16 rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          disabled={seatsToAdd < 1 || addSeatsMutation.isPending}
                          onClick={() =>
                            addSeatsMutation.mutate({ id: event.id, seats: seatsToAdd })
                          }
                          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-900"
                        >
                          <PlusCircle className="h-3.5 w-3.5" />
                          Add
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Edit ${event.name}`}
                          onClick={() => {
                            setEditingEvent(event);
                            setModalOpen(true);
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${event.name}`}
                          onClick={() => deleteMutation.mutate(event.id)}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'BOOKINGS' && (
        <div className="space-y-4">
          <input
            type="text"
            value={bookingSearch}
            onChange={(e) => setBookingSearch(e.target.value)}
            placeholder="Search by booking reference (BK-...), customer name, or email..."
            className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          {bookingsQuery.data && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Seats / Qty</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookingsQuery.data.items.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-700">
                        {b.bookingReference}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{b.user.name}</p>
                        <p className="text-xs text-slate-500">{b.user.email}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{b.event.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {b.seats && b.seats.length > 0
                          ? b.seats.map((s) => s.seatNumber).join(', ')
                          : `${b.ticketQuantity} ticket(s)`}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatCurrency(b.totalPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'USERS' && (
        <div className="space-y-6">
          {usersQuery.data && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    {isSuperAdmin && <th className="px-4 py-3 text-right">Manage Role</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersQuery.data.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          {u.role}
                        </span>
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3 text-right">
                          {u.role !== 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() =>
                                roleMutation.mutate({
                                  userId: u.id,
                                  role: u.role === 'ADMIN' ? 'USER' : 'ADMIN'
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Shield className="h-3.5 w-3.5" />
                              {u.role === 'ADMIN' ? 'Demote to USER' : 'Promote to ADMIN'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {isSuperAdmin && auditLogsQuery.data && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <h2 className="text-lg font-bold text-slate-900">Audit Logs</h2>
              <div className="space-y-2 text-xs">
                {auditLogsQuery.data.map((log) => (
                  <div key={log.id} className="flex justify-between border-b border-slate-100 pb-2">
                    <span>
                      <span className="font-mono font-bold text-indigo-700">{log.action}</span> on{' '}
                      {log.targetType} ({log.targetId}) by {log.actor?.email ?? 'System'}
                    </span>
                    <span className="text-slate-500">{formatDateTime(log.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <EventFormModal
        open={modalOpen}
        editingEvent={editingEvent}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        errorMessage={modalError}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
        }}
        onSubmit={(payload) => {
          if (editingEvent) {
            updateMutation.mutate({ id: editingEvent.id, payload });
          } else {
            createMutation.mutate(payload);
          }
        }}
      />
    </div>
  );
}
