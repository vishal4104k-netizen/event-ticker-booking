import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { getEventSeats } from '../../api/seats.api';
import { SeatCategory, SeatItem } from '../../types';
import { formatCurrency } from '../../utils/format';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:4000';

interface SeatMapProps {
  eventId: string;
  selectedSeatIds: string[];
  onToggleSeat: (seat: SeatItem) => void;
}

const CATEGORY_BADGE: Record<SeatCategory, string> = {
  VIP: 'bg-purple-100 text-purple-800',
  PREMIUM: 'bg-sky-100 text-sky-800',
  STANDARD: 'bg-slate-100 text-slate-700'
};

export function SeatMap({ eventId, selectedSeatIds, onToggleSeat }: SeatMapProps) {
  const queryClient = useQueryClient();

  const { data: seats = [], isLoading, isError } = useQuery({
    queryKey: ['events', 'seats', eventId],
    queryFn: () => getEventSeats(eventId),
    enabled: Boolean(eventId)
  });

  useEffect(() => {
    if (!eventId || import.meta.env.MODE === 'test') return;

    const socket = io(API_BASE_URL, {
      transports: ['websocket', 'polling']
    });

    socket.emit('join:event', eventId);
    socket.on('seats:updated', () => {
      void queryClient.invalidateQueries({ queryKey: ['events', 'seats', eventId] });
    });

    return () => {
      socket.emit('leave:event', eventId);
      socket.disconnect();
    };
  }, [eventId, queryClient]);

  const rows = useMemo(() => {
    const grouped = new Map<string, SeatItem[]>();
    for (const seat of seats) {
      const list = grouped.get(seat.rowLabel) ?? [];
      list.push(seat);
      grouped.set(seat.rowLabel, list);
    }
    return Array.from(grouped.entries());
  }, [seats]);

  if (isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        Unable to load seat layout.
      </div>
    );
  }

  return (
    <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="text-center">
        <div className="mx-auto max-w-md rounded-t-full border-b-4 border-indigo-500 bg-indigo-50 py-2 text-xs font-bold uppercase tracking-widest text-indigo-700">
          Stage / Screen This Way
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-emerald-500 bg-emerald-100" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-blue-700 bg-blue-600" />
          Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-amber-400 bg-amber-100" />
          Temporarily Held
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-rose-400 bg-rose-100" />
          Booked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-slate-400 bg-slate-200" />
          Unavailable
        </span>
      </div>

      <div className="space-y-3 overflow-x-auto pb-2">
        {rows.map(([rowLabel, rowSeats]) => {
          const firstSeat = rowSeats[0];
          return (
            <div key={rowLabel} className="flex items-center gap-3 min-w-max">
              <div className="flex w-28 shrink-0 items-center gap-2">
                <span className="w-6 text-xs font-bold text-slate-700">Row {rowLabel}</span>
                {firstSeat && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${CATEGORY_BADGE[firstSeat.category]}`}
                  >
                    {firstSeat.category}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {rowSeats.map((seat) => {
                  const isSelected = selectedSeatIds.includes(seat.id);
                  const isAvailable = seat.status === 'AVAILABLE';

                  let colorClasses =
                    'border-emerald-500 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 cursor-pointer';
                  if (isSelected) {
                    colorClasses = 'border-blue-700 bg-blue-600 text-white cursor-pointer';
                  } else if (seat.status === 'HELD') {
                    colorClasses =
                      'border-amber-400 bg-amber-100 text-amber-800 cursor-not-allowed opacity-85';
                  } else if (seat.status === 'BOOKED') {
                    colorClasses =
                      'border-rose-400 bg-rose-100 text-rose-800 cursor-not-allowed opacity-85';
                  } else if (seat.status === 'UNAVAILABLE') {
                    colorClasses =
                      'border-slate-400 bg-slate-200 text-slate-500 cursor-not-allowed opacity-75';
                  }

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={!isAvailable && !isSelected}
                      onClick={() => onToggleSeat(seat)}
                      title={`${seat.seatNumber} (${seat.category}) - ${formatCurrency(seat.price)} - ${seat.status}`}
                      aria-label={`Seat ${seat.seatNumber} ${seat.category} ${seat.status}`}
                      className={`h-9 min-w-[2.5rem] rounded-md border px-2 text-xs font-semibold transition-colors ${colorClasses}`}
                    >
                      {seat.seatNumber}
                    </button>
                  );
                })}
              </div>

              {firstSeat && (
                <span className="ml-auto text-xs font-medium text-slate-500">
                  {formatCurrency(firstSeat.price)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
