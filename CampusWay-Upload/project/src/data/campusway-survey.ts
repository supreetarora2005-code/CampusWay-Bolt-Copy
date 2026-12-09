import surveyJson from './campusway_survey.json';
import type { Feature, FeatureCollection, Geometry, LineString, Point } from 'geojson';

export interface SurveyFeatureProperties extends Record<string, unknown> {
  feature_type?: string;
  name?: string;
  source_file?: string;
  source_waypoint_number?: number;
  point_count?: number;
  approx_length_m?: number;
  review_status?: string;
  note?: string;
  warning?: string;
}

export type SurveyFeature = Feature<Geometry, SurveyFeatureProperties>;
export type SurveyWaypointFeature = Feature<Point, SurveyFeatureProperties>;
export type SurveyTraceFeature = Feature<LineString, SurveyFeatureProperties>;

const survey = surveyJson as unknown as FeatureCollection<Geometry, SurveyFeatureProperties>;

export const CAMPUS_SURVEY_FEATURE_COLLECTION = survey;
export const CAMPUS_SURVEY_TRACE = survey.features.find(
  (feature): feature is SurveyTraceFeature => feature.geometry?.type === 'LineString'
);
export const CAMPUS_SURVEY_WAYPOINTS = survey.features.filter(
  (feature): feature is SurveyWaypointFeature => feature.geometry?.type === 'Point'
);
export const CAMPUS_SURVEY_REVIEW_WAYPOINTS = CAMPUS_SURVEY_WAYPOINTS.filter(
  (feature) => feature.properties?.review_status === 'review_candidate'
);
export const CAMPUS_SURVEY_REVIEW_COLLECTION: FeatureCollection<Geometry, SurveyFeatureProperties> = {
  type: 'FeatureCollection',
  features: CAMPUS_SURVEY_REVIEW_WAYPOINTS,
};

export function getSurveyWaypointId(feature: SurveyWaypointFeature): string {
  const sourceFile = feature.properties?.source_file ?? 'unknown-source';
  const pointNumber = feature.properties?.source_waypoint_number ?? 0;
  return `${sourceFile}:${pointNumber}`;
}

export function getSurveyWaypointPosition(feature: SurveyWaypointFeature): [number, number] {
  const [longitude, latitude] = feature.geometry.coordinates;
  return [latitude, longitude];
}

export function getSurveyWaypointById(id: string | null | undefined): SurveyWaypointFeature | undefined {
  if (!id) return undefined;
  return CAMPUS_SURVEY_REVIEW_WAYPOINTS.find((feature) => getSurveyWaypointId(feature) === id);
}
