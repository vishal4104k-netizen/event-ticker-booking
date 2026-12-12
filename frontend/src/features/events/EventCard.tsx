import { Link } from 'react-router-dom';
import { Calendar, MapPin, Ticket } from 'lucide-react';
import { EventItem } from '../../types';
import { formatCurrency, formatDateTime } from '../../utils/format';

export function EventCard({ event }: { event: EventItem }) {
  const isSoldOut = event.availableSeats <= 0;

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold capitalize text-indigo-700">
            {event.category}
          </span>
          {isSoldOut ? (
            <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
              Sold Out
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              {event.availableSeats} seats left
            </span>
          )}
        </div>

        <h2 className="mt-4 text-lg font-bold text-slate-900 line-clamp-1">{event.name}</h2>
        <p className="mt-1 text-sm text-slate-600 line-clamp-2">{event.description}</p>

        <div className="mt-4 space-y-2 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{formatDateTime(event.startsAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
            <span className="line-clamp-1">{event.venue}</span>
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
        <div>
          <p className="text-xs text-slate-500">Ticket Price</p>
          <p className="text-lg font-bold text-slate-900">{formatCurrency(event.ticketPrice)}</p>
        </div>

        <Link
          to={`/events/${event.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Ticket className="h-4 w-4" />
          {isSoldOut ? 'View Details' : 'Book Tickets'}
        </Link>
      </div>
    </article>
  );
}
