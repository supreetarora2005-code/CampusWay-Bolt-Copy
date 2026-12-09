import { CAMPUSWAY_LOCATIONS, type CampuswayLocation } from './campusway-navigation';

export interface CampusSearchPlace {
  id: string;
  slug: string;
  name: string;
  aliases: string[];
  category: string;
  latitude: number | null;
  longitude: number | null;
  coordinateStatus: CampuswayLocation['coordinateStatus'];
  kind: 'survey' | 'plan';
}

export interface CampusSearchMatch {
  place: CampusSearchPlace;
  score: number;
  matchedAlias?: string;
  resolvedDestination?: string;
}

export function normalizeCampusSearchText(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function createCampusSearchPlaces(locations: CampuswayLocation[] = CAMPUSWAY_LOCATIONS): CampusSearchPlace[] {
  return locations.map((location) => ({
    id: location.id,
    slug: location.id,
    name: location.name,
    aliases: [...new Set([
      ...location.aliases,
      location.category,
      ...(location.category === 'Academic Blocks' ? ['department', 'departments'] : []),
    ])],
    category: location.category,
    latitude: location.latitude,
    longitude: location.longitude,
    coordinateStatus: location.coordinateStatus,
    kind: location.latitude === null ? 'plan' : 'survey',
  }));
}

function editDistance(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    let diagonal = previous[0];
    previous[0] = row;
    for (let column = 1; column <= right.length; column += 1) {
      const above = previous[column];
      previous[column] = Math.min(
        previous[column] + 1,
        previous[column - 1] + 1,
        diagonal + (left[row - 1] === right[column - 1] ? 0 : 1)
      );
      diagonal = above;
    }
  }
  return previous[right.length];
}

function aliasInQuery(query: string, alias: string): boolean {
  const normalizedAlias = normalizeCampusSearchText(alias);
  return normalizedAlias.length >= 2 && ` ${query} `.includes(` ${normalizedAlias} `);
}

function scoreAlias(query: string, alias: string): number {
  const normalizedAlias = normalizeCampusSearchText(alias);
  if (!normalizedAlias) return 0;
  if (normalizedAlias === query) return 130;
  if (aliasInQuery(query, normalizedAlias)) return 118 + Math.min(normalizedAlias.length, 10);
  if (normalizedAlias.startsWith(query) && query.length >= 3) return 100;
  if (query.startsWith(normalizedAlias) && normalizedAlias.length >= 3) return 96;
  if (normalizedAlias.includes(query) && query.length >= 3) return 88;

  const queryTokens = query.split(' ').filter((token) => token.length >= 2);
  const aliasTokens = normalizedAlias.split(' ');
  if (queryTokens.length > 1 && queryTokens.every((token) => aliasTokens.some((part) => part.startsWith(token)))) return 76;
  if (queryTokens.length === 1) {
    const token = queryTokens[0];
    const maxDistance = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0;
    if (maxDistance && aliasTokens.some((part) => editDistance(token, part) <= maxDistance)) return 62;
  }
  return 0;
}

export function resolveCampusLocations(query: string, places: CampusSearchPlace[] = createCampusSearchPlaces()): CampusSearchMatch[] {
  const normalizedQuery = normalizeCampusSearchText(query);
  if (!normalizedQuery) return [];

  const exactMatches = places.flatMap((place) => {
    const matchingAlias = place.aliases.find((alias) => normalizeCampusSearchText(alias) === normalizedQuery);
    return matchingAlias ? [{ place, matchingAlias }] : [];
  });
  if (exactMatches.length) {
    const unique = new Map(exactMatches.map(({ place, matchingAlias }) => [place.id, { place, matchingAlias }]));
    return [...unique.values()].map(({ place, matchingAlias }) => ({
      place,
      score: 130,
      matchedAlias: matchingAlias,
      resolvedDestination: place.name,
    }));
  }

  const phraseMatches = places.flatMap((place) => {
    const matchingAlias = place.aliases
      .filter((alias) => aliasInQuery(normalizedQuery, alias))
      .sort((left, right) => normalizeCampusSearchText(right).length - normalizeCampusSearchText(left).length)[0];
    return matchingAlias ? [{ place, matchingAlias, score: scoreAlias(normalizedQuery, matchingAlias) }] : [];
  });
  if (phraseMatches.length) {
    const longest = Math.max(...phraseMatches.map((match) => normalizeCampusSearchText(match.matchingAlias).length));
    return phraseMatches
      .filter((match) => normalizeCampusSearchText(match.matchingAlias).length === longest)
      .map(({ place, matchingAlias, score }) => ({ place, score, matchedAlias: matchingAlias, resolvedDestination: place.name }));
  }

  const ranked = places
    .map((place) => ({
      place,
      score: Math.max(...[place.name, ...place.aliases].map((alias) => scoreAlias(normalizedQuery, alias))),
    }))
    .filter((match) => match.score > 0)
    .sort((left, right) => right.score - left.score || left.place.name.localeCompare(right.place.name));
  const bestScore = ranked[0]?.score ?? 0;
  return ranked.filter((match) => match.score >= bestScore - 12).slice(0, 8);
}
