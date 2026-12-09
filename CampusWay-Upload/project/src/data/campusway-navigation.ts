import locationsJson from './campusway_locations.json';
import { surveyTrace as graphSurveyTrace, verifiedPedestrianEdges as verifiedEdgesJson } from './campusway_graph.json';
import { translate, type Language } from '@/i18n/translations';

export interface CampuswayLocation {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  latitude: number | null;
  longitude: number | null;
  coordinateStatus: 'survey_candidate' | 'plan_reference_only';
  verificationStatus: 'needs_field_verification' | 'name_reference_only';
  isRouteable: false;
  planDescription: string | null;
}

export interface VerifiedPedestrianEdge {
  id: string;
  from: string;
  to: string;
  distanceMeters: number;
  status: string;
  routingEligible: boolean;
  geometry: [number, number][];
}

const locationsData = locationsJson as { locations: CampuswayLocation[] };

export const CAMPUSWAY_LOCATIONS = locationsData.locations;
export const CAMPUSWAY_GRAPH = {
  verifiedPedestrianEdges: verifiedEdgesJson as unknown as VerifiedPedestrianEdge[],
};
export const CAMPUSWAY_SURVEY_TRACE = graphSurveyTrace.coordinatesLatLon as [number, number][];
export const CAMPUSWAY_CATEGORIES = [...new Set(CAMPUSWAY_LOCATIONS.map((location) => location.category))];

export function getCampuswayLocation(id: string | null | undefined): CampuswayLocation | undefined {
  if (!id) return undefined;
  return CAMPUSWAY_LOCATIONS.find((location) => location.id === id || location.id === id.replace(/^location:/, ''));
}

export function getCampuswayCategoryName(category: string, language: Language): string {
  const key = `cat.${category}`;
  const translated = translate(key, language);
  return translated === key ? category : translated;
}
