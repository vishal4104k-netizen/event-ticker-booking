import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X } from 'lucide-react';
import { EventItem } from '../../types';
import { CreateEventPayload } from '../../api/events.api';

const eventFormSchema = z
  .object({
    eventCode: z.string().trim().min(2, 'Event code is required').max(64),
    name: z.string().trim().min(2, 'Name is required').max(200),
    description: z.string().trim().min(1, 'Description is required'),
    venue: z.string().trim().min(2, 'Venue is required').max(200),
    category: z.string().trim().min(2, 'Category is required').max(100),
    startsAt: z.string().min(1, 'Start date/time is required'),
    endsAt: z.string().min(1, 'End date/time is required'),
    ticketPrice: z
      .string()
      .trim()
      .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, {
        message: 'Enter a positive price (e.g. 1500.00)'
      }),
    totalSeats: z.coerce.number().int().min(1, 'Must be at least 1 seat'),
    minSeatsPerBooking: z.coerce.number().int().min(1, 'Must be at least 1 seat').default(6),
    maxSeatsPerUser: z.coerce.number().int().min(1, 'Must be at least 1 seat').default(10)
  })
  .refine((data) => new Date(data.endsAt) > new Date(data.startsAt), {
    message: 'End time must be after start time',
    path: ['endsAt']
  })
  .refine((data) => data.maxSeatsPerUser >= data.minSeatsPerBooking, {
    message: 'Max seats per user must be greater than or equal to min seats per purchase',
    path: ['maxSeatsPerUser']
  });

type EventFormValues = z.infer<typeof eventFormSchema>;

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface EventFormModalProps {
  open: boolean;
  editingEvent: EventItem | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateEventPayload) => void;
}

export function EventFormModal({
  open,
  editingEvent,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit
}: EventFormModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema)
  });

  useEffect(() => {
    if (editingEvent) {
      reset({
        eventCode: editingEvent.eventCode,
        name: editingEvent.name,
        description: editingEvent.description,
        venue: editingEvent.venue,
        category: editingEvent.category,
        startsAt: toLocalInput(editingEvent.startsAt),
        endsAt: toLocalInput(editingEvent.endsAt),
        ticketPrice: editingEvent.ticketPrice,
        totalSeats: editingEvent.totalSeats,
        minSeatsPerBooking: editingEvent.minSeatsPerBooking ?? 6,
        maxSeatsPerUser: editingEvent.maxSeatsPerUser ?? 10
      });
    } else {
      reset({
        eventCode: '',
        name: '',
        description: '',
        venue: '',
        category: 'concert',
        startsAt: '',
        endsAt: '',
        ticketPrice: '1000.00',
        totalSeats: 100,
        minSeatsPerBooking: 6,
        maxSeatsPerUser: 10
      });
    }
  }, [editingEvent, reset, open]);

  if (!open) return null;

  const submitForm = (values: EventFormValues) => {
    onSubmit({
      ...values,
      startsAt: new Date(values.startsAt).toISOString(),
      endsAt: new Date(values.endsAt).toISOString()
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-xl font-bold text-slate-900">
            {editingEvent ? 'Edit Event' : 'Create New Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit(submitForm)} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Event Code</label>
              <input
                type="text"
                {...register('eventCode')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="CONCERT-001"
              />
              {errors.eventCode && (
                <p className="mt-1 text-xs text-rose-600">{errors.eventCode.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Category</label>
              <input
                type="text"
                {...register('category')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="concert"
              />
              {errors.category && (
                <p className="mt-1 text-xs text-rose-600">{errors.category.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Event Name</label>
            <input
              type="text"
              {...register('name')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Venue</label>
            <input
              type="text"
              {...register('venue')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.venue && <p className="mt-1 text-xs text-rose-600">{errors.venue.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              {...register('description')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.description && (
              <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Starts At</label>
              <input
                type="datetime-local"
                {...register('startsAt')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.startsAt && (
                <p className="mt-1 text-xs text-rose-600">{errors.startsAt.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Ends At</label>
              <input
                type="datetime-local"
                {...register('endsAt')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.endsAt && (
                <p className="mt-1 text-xs text-rose-600">{errors.endsAt.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Ticket Price (INR)</label>
              <input
                type="text"
                {...register('ticketPrice')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.ticketPrice && (
                <p className="mt-1 text-xs text-rose-600">{errors.ticketPrice.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Total Seats</label>
              <input
                type="number"
                min={1}
                {...register('totalSeats')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.totalSeats && (
                <p className="mt-1 text-xs text-rose-600">{errors.totalSeats.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Min Seats Per Purchase
              </label>
              <input
                type="number"
                min={1}
                {...register('minSeatsPerBooking')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.minSeatsPerBooking && (
                <p className="mt-1 text-xs text-rose-600">{errors.minSeatsPerBooking.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Max Seats Per User
              </label>
              <input
                type="number"
                min={1}
                {...register('maxSeatsPerUser')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.maxSeatsPerUser && (
                <p className="mt-1 text-xs text-rose-600">{errors.maxSeatsPerUser.message}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : editingEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
