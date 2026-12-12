import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { searchEvents, SearchEventsParams } from '../api/events.api';
import { ApiClientError } from '../api/client';
import { EventCard } from '../features/events/EventCard';
import { EventFilters } from '../features/events/EventFilters';

const DEFAULT_FILTERS: SearchEventsParams = {
  page: 1,
  limit: 9,
  sortBy: 'startsAt',
  sortOrder: 'asc'
};

export function EventsPage() {
  const [filters, setFilters] = useState<SearchEventsParams>(DEFAULT_FILTERS);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['events', 'search', filters],
    queryFn: () => searchEvents(filters)
  });

  const errorMessage =
    error instanceof ApiClientError ? error.message : 'Failed to load upcoming events.';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Upcoming Events</h1>
        <p className="mt-1 text-sm text-slate-600">
          Discover live concerts, tech conferences, comedy shows, and more.
        </p>
      </div>

      <EventFilters
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
      />

      {isLoading && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-6"
            />
          ))}
        </div>
      )}

      {isError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      {!isLoading && !isError && data && data.items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-800">No upcoming events found</p>
          <p className="mt-1 text-sm text-slate-500">
            Try adjusting your search keywords or filter criteria.
          </p>
        </div>
      )}

      {!isLoading && !isError && data && data.items.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data.items.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <p className="text-sm text-slate-600">
                Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total}{' '}
                events)
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={data.pagination.page <= 1}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: Math.max(1, (prev.page ?? 1) - 1) }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
