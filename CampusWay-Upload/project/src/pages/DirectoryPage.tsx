import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, MapPin, MapPinOff, Search, SearchX } from 'lucide-react';
import DirectoryEntryCard from '@/components/DirectoryEntryCard';
import { useLanguage } from '@/i18n/LanguageContext';
import { createCampusSearchPlaces, resolveCampusLocations } from '@/data/location-search';
import {
  getCategoryName,
  getLocationDescription,
  getLocationName,
  useCampusDirectory,
} from '@/data/verified-campus';

export default function DirectoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const categoryFilter = searchParams.get('category') ?? 'all';
  const { lang, t } = useLanguage();
  const { categories, locations, entries, isLoading, error } = useCampusDirectory();
  const searchPlaces = useMemo(() => createCampusSearchPlaces(locations, entries), [locations, entries]);
  const searchMatches = useMemo(() => resolveCampusLocations(query, searchPlaces), [query, searchPlaces]);
  const matchingPlaceIds = useMemo(
    () => new Set(searchMatches.map((match) => match.place.id)),
    [searchMatches]
  );
  const filteredSurvey = searchMatches.filter((match) => match.place.kind === 'survey');
  const aliasDestinations = Array.from(
    new Set(searchMatches.flatMap((match) => match.resolvedDestination ? [match.resolvedDestination] : []))
  );

  const filtered = useMemo(() => {
    const hasQuery = Boolean(query.trim());
    return locations.filter((location) => {
      const matchesCategory = categoryFilter === 'all' || location.category.slug === categoryFilter;
      return matchesCategory && (!hasQuery || matchingPlaceIds.has(`location:${location.id}`));
    });
  }, [categoryFilter, locations, matchingPlaceIds, query]);

  const filteredEntries = useMemo(() => {
    const hasQuery = Boolean(query.trim());
    return entries.filter((entry) => {
      const matchesCategory = categoryFilter === 'all' || entry.category.slug === categoryFilter;
      return matchesCategory && (!hasQuery || matchingPlaceIds.has(`directory:${entry.id}`));
    });
  }, [categoryFilter, entries, matchingPlaceIds, query]);

  const updateFilters = (nextQuery: string, nextCategory: string) => {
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
          <h1 className="section-title">{t('dir.title')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-navy-600 sm:text-base">{t('dir.subtitle')}</p>

          <div className="mt-6 max-w-xl">
            <div className="relative">
              <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-navy-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => updateFilters(event.target.value, categoryFilter)}
                placeholder={t('dir.searchPlaceholder')}
                className="input-field pl-11"
                aria-label="Search verified campus locations"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateFilters(query, 'all')}
              aria-pressed={categoryFilter === 'all'}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${categoryFilter === 'all' ? 'bg-navy-900 text-white shadow-sm' : 'bg-white text-navy-700 ring-1 ring-navy-200 hover:bg-navy-100'}`}
            >
              {t('dir.allLocations')}
            </button>
            {categories.map((category) => (
              <button
                type="button"
                key={category.slug}
                onClick={() => updateFilters(query, category.slug)}
                aria-pressed={categoryFilter === category.slug}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition ${categoryFilter === category.slug ? 'bg-teal-500 text-white shadow-sm shadow-teal-500/30' : 'bg-white text-navy-700 ring-1 ring-navy-200 hover:bg-teal-50 hover:text-teal-700'}`}
              >
                {getCategoryName(category, lang)}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="page-shell py-10 lg:py-14">
        <p className="text-sm font-medium text-navy-500" role="status" aria-live="polite">
          {isLoading
            ? 'Loading campus directory…'
            : `${filtered.length} mapped ${filtered.length === 1 ? 'location' : 'locations'} · ${filteredEntries.length} official ${filteredEntries.length === 1 ? 'listing' : 'listings'}${filteredSurvey.length ? ` · ${filteredSurvey.length} survey candidates` : ''}`}
        </p>
        {query.trim() && aliasDestinations.length > 0 && (
          <p className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900" role="status">
            Search mapping: &quot;{query.trim()}&quot; → {aliasDestinations.join(', ')}. Survey matches remain marked as unverified review candidates.
          </p>
        )}
        {!isLoading && entries.length > 0 && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <MapPinOff size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>
              Official departments, facilities and campus resources are searchable here even when they are not mapped yet. Map pins and walking directions will be added only after exact coordinates are verified.
            </p>
          </div>
        )}
        {error && (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800" role="alert">
            The campus directory could not be loaded. Check the connection and try again.
          </div>
        )}

        {!isLoading && !error && filtered.length === 0 && filteredEntries.length === 0 && filteredSurvey.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 px-6 py-16 text-center">
            <SearchX size={36} className="text-navy-300" aria-hidden="true" />
            <p className="mt-4 text-base font-semibold text-navy-900">{t('dir.notFound.title')}</p>
            <p className="mt-1 max-w-sm text-sm text-navy-500">{t('dir.notFound.text')}</p>
          </div>
        ) : (
          <>
            {filtered.length > 0 && (
              <section className="mt-8" aria-labelledby="mapped-locations-heading">
                <h2 id="mapped-locations-heading" className="mb-4 text-lg font-bold text-navy-900">Mapped campus locations</h2>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((location) => (
                    <article key={location.id} className="flex flex-col rounded-2xl border border-navy-100 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">{getCategoryName(location.category, lang)}</p>
                          <h3 className="mt-2 text-base font-bold text-navy-900">{getLocationName(location, lang)}</h3>
                        </div>
                        <MapPin size={18} className="mt-1 shrink-0 text-teal-600" aria-hidden="true" />
                      </div>
                      <p className="mt-3 min-h-10 flex-1 text-sm leading-relaxed text-navy-600">
                        {getLocationDescription(location, lang) || 'No description has been added yet.'}
                      </p>
                      <p className="mt-4 text-xs text-navy-500">
                        {location.coordinatePrecision === 'campus_reference' ? 'Approximate campus reference' : `Verified ${location.locationType}`}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-navy-100 pt-4">
                        <Link to={`/location/${location.slug}`} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900">
                          {t('dir.viewDetails')} <ChevronRight size={13} aria-hidden="true" />
                        </Link>
                        <Link to={`/explore?destination=${encodeURIComponent(location.slug)}`} className="text-xs font-semibold text-navy-700 hover:text-teal-700">
                          Show on map
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {filteredEntries.length > 0 && (
              <section className="mt-10" aria-labelledby="directory-listings-heading">
                <h2 id="directory-listings-heading" className="mb-4 text-lg font-bold text-navy-900">Campus directory listings</h2>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredEntries.map((entry) => (
                    <DirectoryEntryCard key={entry.id} entry={entry} language={lang} />
                  ))}
                </div>
              </section>
            )}

            {filteredSurvey.length > 0 && (
              <section className="mt-10" aria-labelledby="survey-review-heading">
                <div className="mb-4">
                  <h2 id="survey-review-heading" className="text-lg font-bold text-navy-900">Survey points awaiting review</h2>
                  <p className="mt-1 text-sm leading-relaxed text-navy-600">These are original GPS waypoints, not verified entrances. They are excluded from turn-by-turn routing until reviewed.</p>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredSurvey.map(({ place, matchedAlias, resolvedDestination }) => (
                    <li key={place.id} className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                      {matchedAlias && resolvedDestination && (
                        <p className="text-xs font-semibold text-amber-900">&quot;{matchedAlias}&quot; → {resolvedDestination}</p>
                      )}
                      <p className="mt-1 text-sm font-semibold text-navy-900">{place.name}</p>
                      <p className="mt-1 text-xs text-navy-600">{place.sourceDetails} · review candidate</p>
                      <Link
                        to={`/explore?surveyDestination=${encodeURIComponent(place.slug)}`}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-950"
                      >
                        Review point on map <ChevronRight size={13} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <div className="mt-12 rounded-2xl bg-navy-900 px-6 py-8 text-center sm:px-10">
          <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
            {t('dir.cantFind')}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-navy-200">
            {t('dir.cantFind.text')}
          </p>
          <Link
            to="/explore"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-teal-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-teal-600"
          >
            <MapPin size={15} aria-hidden="true" /> {t('dir.openMap')}
          </Link>
        </div>
      </section>
    </>
  );
}
