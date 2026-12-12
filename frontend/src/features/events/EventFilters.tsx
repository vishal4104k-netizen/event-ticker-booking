import { Search, X } from 'lucide-react';
import { SearchEventsParams } from '../../api/events.api';

interface EventFiltersProps {
  filters: SearchEventsParams;
  onChange: (next: SearchEventsParams) => void;
  onReset: () => void;
}

export function EventFilters({ filters, onChange, onReset }: EventFiltersProps) {
  const update = (patch: Partial<SearchEventsParams>) => {
    onChange({ ...filters, ...patch, page: 1 });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label htmlFor="search-q" className="block text-xs font-medium text-slate-600">
            Search name or venue
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              id="search-q"
              type="text"
              value={filters.q ?? ''}
              onChange={(e) => update({ q: e.target.value })}
              placeholder="e.g. Concert, Arena..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          </div>
        </div>

        <div>
          <label htmlFor="filter-category" className="block text-xs font-medium text-slate-600">
            Category
          </label>
          <select
            id="filter-category"
            value={filters.category ?? ''}
            onChange={(e) => update({ category: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          >
            <option value="">All categories</option>
            <option value="concert">Concert</option>
            <option value="conference">Conference</option>
            <option value="comedy">Comedy</option>
            <option value="sports">Sports</option>
            <option value="workshop">Workshop</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-min-price" className="block text-xs font-medium text-slate-600">
            Min Price (INR)
          </label>
          <input
            id="filter-min-price"
            type="number"
            min={0}
            value={filters.minPrice ?? ''}
            onChange={(e) => update({ minPrice: e.target.value })}
            placeholder="0"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>

        <div>
          <label htmlFor="filter-max-price" className="block text-xs font-medium text-slate-600">
            Max Price (INR)
          </label>
          <input
            id="filter-max-price"
            type="number"
            min={0}
            value={filters.maxPrice ?? ''}
            onChange={(e) => update({ maxPrice: e.target.value })}
            placeholder="10000"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>

        <div>
          <label htmlFor="filter-sort" className="block text-xs font-medium text-slate-600">
            Sort By
          </label>
          <select
            id="filter-sort"
            value={`${filters.sortBy ?? 'startsAt'}:${filters.sortOrder ?? 'asc'}`}
            onChange={(e) => {
              const [sortBy, sortOrder] = e.target.value.split(':') as [
                SearchEventsParams['sortBy'],
                SearchEventsParams['sortOrder']
              ];
              update({ sortBy, sortOrder });
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          >
            <option value="startsAt:asc">Date: Soonest first</option>
            <option value="startsAt:desc">Date: Latest first</option>
            <option value="ticketPrice:asc">Price: Low to High</option>
            <option value="ticketPrice:desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="filter-start-date" className="mr-2 text-xs font-medium text-slate-600">
              From
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate ? filters.startDate.slice(0, 10) : ''}
              onChange={(e) =>
                update({
                  startDate: e.target.value ? `${e.target.value}T00:00:00.000Z` : undefined
                })
              }
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="filter-end-date" className="mr-2 text-xs font-medium text-slate-600">
              To
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate ? filters.endDate.slice(0, 10) : ''}
              onChange={(e) =>
                update({
                  endDate: e.target.value ? `${e.target.value}T23:59:59.000Z` : undefined
                })
              }
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          <X className="h-3.5 w-3.5" />
          Reset filters
        </button>
      </div>
    </section>
  );
}
