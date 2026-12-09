import type { CampusDirectoryEntry, VerifiedCampusLocation } from './verified-campus';
import {
  CAMPUS_SURVEY_REVIEW_WAYPOINTS,
  getSurveyWaypointId,
  getSurveyWaypointPosition,
  type SurveyWaypointFeature,
} from './campusway-survey';

export interface CampusSearchPlace {
  id: string;
  slug: string;
  name: string;
  nameKn?: string | null;
  nameHi?: string | null;
  categoryName?: string;
  searchTerms: string[];
  kind: 'verified' | 'directory' | 'survey';
  coordinate?: [number, number];
  isRouteable?: boolean;
  coordinatePrecision?: VerifiedCampusLocation['coordinatePrecision'];
  sourceDetails?: string;
  surveyFeature?: SurveyWaypointFeature;
}

export interface CampusSearchMatch {
  place: CampusSearchPlace;
  score: number;
  matchedAlias?: string;
  resolvedDestination?: string;
}

interface DestinationAlias {
  destination: string;
  aliases: string[];
  sourceNames?: string[];
}

export const CAMPUS_LOCATION_ALIASES: readonly DestinationAlias[] = [
  {
    destination: 'Library',
    aliases: ['library', 'central library', 'lib', 'books', 'ಗ್ರಂಥಾಲಯ', 'पुस्तकालय'],
  },
  {
    destination: 'Main Gate',
    aliases: ['main gate', 'gate', 'entrance', 'ಮುಖ್ಯ ದ್ವಾರ', 'मुख्य द्वार'],
  },
  {
    destination: 'ECE department and VLSI design and tech.',
    aliases: ['ece', 'ece block', 'electronics and communication', 'vlsi', 'ಇಸಿಇ', 'ईसीई'],
  },
  {
    destination: 'Mechanical Block',
    aliases: ['mech', 'mech block', 'mechanical', 'mechanical block', 'mechanical blk', 'ಯಾಂತ್ರಿಕ ಬ್ಲಾಕ್', 'मैकेनिकल ब्लॉक'],
  },
  {
    destination: 'Civil and AIML Block',
    aliases: ['civil', 'civil block', 'aiml', 'ai ml', 'civil and aiml', 'civil & aiml', 'ಸಿವಿಲ್', 'सिविल', 'एआईएमएल'],
    sourceNames: ['Civil and AIML Department'],
  },
  {
    destination: 'Canteen',
    aliases: ['canteen', 'food court', 'foodcourt', 'cafeteria', 'ಅಡುಗೆಮನೆ', 'ಕ್ಯಾಂಟೀನ್', 'कैंटीन'],
  },
  {
    destination: 'IT Block',
    aliases: ['it', 'it block', 'information technology block', 'ಐಟಿ ಬ್ಲಾಕ್', 'आईटी ब्लॉक'],
  },
  {
    destination: 'Gallery',
    aliases: ['gallery', 'gallery area', 'ಗ್ಯಾಲರಿ', 'गैलरी'],
  },
  {
    destination: 'Administrative Block',
    aliases: [
      'admin',
      'admin block',
      'administrative block',
      'department of chemistry',
      'chemistry',
      'department of physics',
      'physics',
      'department of mathematics',
      'mathematics',
      'maths',
      'ಆಡಳಿತ ಬ್ಲಾಕ್',
      'ರಸಾಯನಶಾಸ್ತ್ರ',
      'ಭೌತಶಾಸ್ತ್ರ',
      'गणित',
      'रसायन विज्ञान',
      'भौतिकी',
    ],
  },
];

export function normalizeCampusSearchText(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

type SearchTermSource = Pick<CampusSearchPlace, 'name' | 'nameKn' | 'nameHi' | 'categoryName'> & {
  slug?: string;
  searchTerms?: string[];
};

function buildSearchTerms(place: SearchTermSource): string[] {
  return [
    place.name,
    place.nameKn ?? '',
    place.nameHi ?? '',
    place.categoryName ?? '',
    place.slug ?? '',
    ...(place.searchTerms ?? []),
  ].filter(Boolean);
}

export function createCampusSearchPlaces(
  locations: VerifiedCampusLocation[],
  entries: CampusDirectoryEntry[]
): CampusSearchPlace[] {
  const verifiedPlaces: CampusSearchPlace[] = locations.map((location) => ({
    id: `location:${location.id}`,
    slug: location.slug,
    name: location.name,
    nameKn: location.nameKn,
    nameHi: location.nameHi,
    categoryName: location.category.name,
    searchTerms: buildSearchTerms({
      name: location.name,
      nameKn: location.nameKn,
      nameHi: location.nameHi,
      categoryName: location.category.name,
      slug: location.slug,
      searchTerms: Object.values(location.description),
    }),
    kind: 'verified',
    coordinate: [location.latitude, location.longitude],
    isRouteable: location.isRouteable,
    coordinatePrecision: location.coordinatePrecision,
  }));

  const directoryPlaces: CampusSearchPlace[] = entries.map((entry) => ({
    id: `directory:${entry.id}`,
    slug: entry.slug,
    name: entry.name,
    nameKn: entry.nameKn,
    nameHi: entry.nameHi,
    categoryName: entry.category.name,
    searchTerms: buildSearchTerms({
      name: entry.name,
      nameKn: entry.nameKn,
      nameHi: entry.nameHi,
      categoryName: entry.category.name,
      slug: entry.slug,
      searchTerms: Object.values(entry.description),
    }),
    kind: 'directory',
  }));

  const surveyPlaces: CampusSearchPlace[] = CAMPUS_SURVEY_REVIEW_WAYPOINTS.flatMap((feature) => {
    const properties = feature.properties ?? {};
    if (typeof properties.name !== 'string') return [];
    const id = getSurveyWaypointId(feature);
    const [latitude, longitude] = getSurveyWaypointPosition(feature);
    const sourceFile = typeof properties.source_file === 'string' ? properties.source_file : 'Survey waypoint';
    const pointNumber = Number.isInteger(properties.source_waypoint_number)
      ? properties.source_waypoint_number
      : undefined;

    return [{
      id: `survey:${id}`,
      slug: id,
      name: properties.name,
      searchTerms: buildSearchTerms({
        name: properties.name,
        searchTerms: [sourceFile, pointNumber ? `waypoint ${pointNumber}` : ''],
      }),
      kind: 'survey' as const,
      coordinate: [latitude, longitude] as [number, number],
      isRouteable: false,
      sourceDetails: `${sourceFile}${pointNumber ? ` · waypoint ${pointNumber}` : ''}`,
      surveyFeature: feature,
    }];
  });

  return [...verifiedPlaces, ...directoryPlaces, ...surveyPlaces];
}

function nameMatchesDestination(place: CampusSearchPlace, destination: string, sourceNames: string[] = []): boolean {
  const targets = [destination, ...sourceNames].map(normalizeCampusSearchText);
  return [place.name, place.slug].some((field) => {
    const normalizedField = normalizeCampusSearchText(field);
    return targets.some((target) => normalizedField === target || normalizedField.includes(target));
  });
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

function scorePlace(query: string, place: CampusSearchPlace): number {
  const queryTokens = query.split(' ').filter(Boolean);
  const fields = [place.name, place.nameKn ?? '', place.nameHi ?? '', place.slug, ...place.searchTerms]
    .map(normalizeCampusSearchText)
    .filter(Boolean);
  const fullName = normalizeCampusSearchText(place.name);
  if (fields.includes(query)) return 120;
  if (fullName.startsWith(query)) return 100;
  if (query.length >= 3 && fields.some((field) => field.includes(query))) return 88;

  const candidateTokens = Array.from(new Set(fields.flatMap((field) => field.split(' '))));
  if (queryTokens.length > 1 && queryTokens.every((token) => candidateTokens.some((candidate) => candidate.startsWith(token)))) {
    return 74;
  }

  const matchedTokens = queryTokens.map((token) => {
    if (token.length < 3) return 0;
    if (candidateTokens.some((candidate) => candidate === token)) return 1;
    if (candidateTokens.some((candidate) => candidate.startsWith(token))) return 0.85;
    const maxDistance = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 0;
    return candidateTokens.some((candidate) => editDistance(token, candidate) <= maxDistance) ? 0.65 : 0;
  });
  if (matchedTokens.length && matchedTokens.every((score) => score > 0)) {
    return 55 + Math.round((matchedTokens.reduce<number>((sum, score) => sum + score, 0) / matchedTokens.length) * 20);
  }
  if (queryTokens.length === 1 && query.length >= 4) {
    const token = queryTokens[0];
    const maxDistance = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 0;
    if (candidateTokens.some((candidate) => editDistance(token, candidate) <= maxDistance)) return 58;
  }
  return 0;
}

function findExplicitAlias(query: string): { alias: string; destination: string; sourceNames?: string[] } | undefined {
  const wrappedQuery = ` ${query} `;
  const aliases = CAMPUS_LOCATION_ALIASES.flatMap((mapping) =>
    mapping.aliases.map((alias) => ({ alias, destination: mapping.destination, sourceNames: mapping.sourceNames }))
  ).sort((left, right) => normalizeCampusSearchText(right.alias).length - normalizeCampusSearchText(left.alias).length);

  const exactAlias = aliases.find(({ alias }) => {
    const normalizedAlias = normalizeCampusSearchText(alias);
    if (normalizedAlias.length < 3) {
      return query === normalizedAlias || wrappedQuery.includes(` ${normalizedAlias} `);
    }
    return wrappedQuery.includes(` ${normalizedAlias} `);
  });
  if (exactAlias) return exactAlias;

  const queryTokens = query.split(' ').filter((token) => token.length >= 5);
  for (const token of queryTokens) {
    const fuzzyAlias = aliases.find(({ alias }) => {
      const aliasTokens = normalizeCampusSearchText(alias).split(' ').filter((part) => part.length >= 5);
      return aliasTokens.some((part) => editDistance(token, part) <= (token.length >= 8 ? 2 : 1));
    });
    if (fuzzyAlias) return fuzzyAlias;
  }
  return undefined;
}

export function resolveCampusLocations(query: string, places: CampusSearchPlace[]): CampusSearchMatch[] {
  const normalizedQuery = normalizeCampusSearchText(query);
  if (!normalizedQuery) return [];

  const explicitAlias = findExplicitAlias(normalizedQuery);
  if (explicitAlias) {
    return places
      .filter((place) => nameMatchesDestination(place, explicitAlias.destination, explicitAlias.sourceNames))
      .map((place) => ({
        place,
        score: 130,
        matchedAlias: query.trim(),
        resolvedDestination: explicitAlias.destination,
      }))
      .slice(0, 12);
  }

  const ranked = places
    .map((place) => ({ place, score: scorePlace(normalizedQuery, place) }))
    .filter((match) => match.score > 0)
    .sort((left, right) => right.score - left.score || left.place.name.localeCompare(right.place.name));
  const bestScore = ranked[0]?.score ?? 0;
  return ranked.filter((match) => match.score >= bestScore - 18).slice(0, 12);
}
