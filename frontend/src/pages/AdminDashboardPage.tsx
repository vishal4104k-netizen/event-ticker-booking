import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Plus, PlusCircle, Trash2 } from 'lucide-react';
import {
  addEventSeats,
  createEvent,
  CreateEventPayload,
  deleteEvent,
  searchEvents,
  updateEvent
} from '../api/events.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../features/auth/AuthContext';
import { EventFormModal } from '../features/admin/EventFormModal';
import { EventItem } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';

export function AdminDashboardPage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [seatInputs, setSeatInputs] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['events', 'admin-list'],
    queryFn: () => searchEvents({ limit: 50, sortBy: 'startsAt', sortOrder: 'asc' })
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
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
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to delete event.'
      });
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
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to add seats.'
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
          <h1 className="text-3xl font-bold text-slate-900">Admin Event Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create events, update details, add seat inventory, or archive events.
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

      {isLoading && <div className="h-48 animate-pulse rounded-2xl bg-white border border-slate-200" />}

      {isError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error instanceof ApiClientError ? error.message : 'Failed to load events.'}
        </div>
      )}

      {!isLoading && !isError && data && (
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
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No upcoming events found. Create your first event!
                  </td>
                </tr>
              ) : (
                data.items.map((event) => {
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
                        <span className="font-semibold text-slate-900">{event.availableSeats}</span>{' '}
                        / {event.totalSeats}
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
                            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-50"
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
                              createMutation.reset();
                              updateMutation.reset();
                              setModalOpen(true);
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${event.name}`}
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(event.id)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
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
