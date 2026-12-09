import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, MapPin, Search, SearchX } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { CAMPUSWAY_CATEGORIES, CAMPUSWAY_LOCATIONS, getCampuswayCategoryName } from '@/data/campusway-navigation';
import { createCampusSearchPlaces, resolveCampusLocations } from '@/data/location-search';

export default function DirectoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const categoryFilter = searchParams.get('category') ?? 'all';
  const { lang, t } = useLanguage();
  const places = useMemo(() => createCampusSearchPlaces(), []);
  const searchMatches = useMemo(() => resolveCampusLocations(query, places), [places, query]);
  const matchingIds = useMemo(() => new Set(searchMatches.map((match) => match.place.id)), [searchMatches]);

  const filteredLocations = CAMPUSWAY_LOCATIONS.filter((location) => {
    const matchesCategory = categoryFilter === 'all' || location.category === categoryFilter;
    return matchesCategory && (!query.trim() || matchingIds.has(location.id));
  });

  const updateFilters = (nextQuery: string, nextCategory = categoryFilter) => {
    const next = new URLSearchParams(searchParams);
    if (nextQuery.trim()) next.set('q', nextQuery.trim());
    else next.delete('q');
    if (nextCategory === 'all') next.delete('category');
    else next.set('category', nextCategory);
    setSearchParams(next, { replace: true });
  };

  return (
    <>
      <section className="border-b border-navy-100 bg-navy-50/60">
        <div className="page-shell py-10 lg:py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">RNSIT · Bengaluru</p>
          <h1 className="section-title mt-2">{t('dir.title')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-navy-600 sm:text-base">{t('dir.subtitle')}</p>
          <div className="mt-6 max-w-xl">
            <div className="relative">
              <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-navy-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => updateFilters(event.target.value)}
                placeholder={t('dir.searchPlaceholder')}
                className="input-field pl-11"
                aria-label="Search campus destinations"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => updateFilters(query, 'all')} aria-pressed={categoryFilter === 'all'} className={`rounded-full px-4 py-2 text-xs font-semibold transition ${categoryFilter === 'all' ? 'bg-navy-900 text-white' : 'bg-white text-navy-700 ring-1 ring-navy-200 hover:bg-navy-100'}`}>
              {t('dir.allLocations')}
            </button>
            {CAMPUSWAY_CATEGORIES.map((category) => (
              <button key={category} type="button" onClick={() => updateFilters(query, category)} aria-pressed={categoryFilter === category} className={`rounded-full px-4 py-2 text-xs font-semibold transition ${categoryFilter === category ? 'bg-teal-600 text-white' : 'bg-white text-navy-700 ring-1 ring-navy-200 hover:bg-teal-50 hover:text-teal-700'}`}>
                {getCampuswayCategoryName(category, lang)}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="page-shell py-9 lg:py-12">
        <p className="text-sm font-medium text-navy-500" role="status" aria-live="polite">
          {filteredLocations.length} {filteredLocations.length === 1 ? 'campus destination' : 'campus destinations'}
        </p>
        {query.trim() && searchMatches.some((match) => match.resolvedDestination) && (
          <p className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900" role="status">
            &quot;{query.trim()}&quot; resolves to {Array.from(new Set(searchMatches.map((match) => match.resolvedDestination ?? match.place.name))).join(', ')}.
          </p>
        )}

        {filteredLocations.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 px-6 py-16 text-center">
            <SearchX size={36} className="text-navy-300" aria-hidden="true" />
            <p className="mt-4 text-base font-semibold text-navy-900">{t('dir.notFound.title')}</p>
            <p className="mt-1 max-w-sm text-sm text-navy-500">{t('dir.notFound.text')}</p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLocations.map((location) => (
              <article key={location.id} className="flex flex-col rounded-2xl border border-navy-100 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">{getCampuswayCategoryName(location.category, lang)}</p>
                    <h2 className="mt-2 text-base font-bold text-navy-900">{location.name}</h2>
                  </div>
                  <MapPin size={18} className="mt-1 shrink-0 text-teal-600" aria-hidden="true" />
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-navy-600">
                  {location.planDescription ?? 'A named campus destination from the supplied GPS survey.'}
                </p>
                <p className="mt-4 text-xs leading-relaxed text-navy-500">
                  {location.latitude === null
                    ? 'Listed on the campus plan; no GPS point was supplied.'
                    : 'Surveyed map point; the exact building entrance still needs on-site confirmation.'}
                </p>
                {location.latitude !== null ? (
                  <Link to={`/explore?destination=${encodeURIComponent(location.id)}`} className="mt-4 inline-flex items-center gap-1 border-t border-navy-100 pt-4 text-xs font-semibold text-teal-700 hover:text-teal-900">
                    Show on campus map <ChevronRight size={13} aria-hidden="true" />
                  </Link>
                ) : (
                  <p className="mt-4 border-t border-navy-100 pt-4 text-xs font-medium text-navy-500">Map pin unavailable</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
