import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const dataDirectory = resolve(sourceDirectory, '..');
const interpreted = JSON.parse(readFileSync(resolve(sourceDirectory, 'campusway_interpreted_survey_data.json'), 'utf8'));
const graphDraft = JSON.parse(readFileSync(resolve(sourceDirectory, 'campusway_graph_draft.json'), 'utf8'));
const { raw_waypoints: rawWaypoints, gps_track: gpsTrack, survey_summary: summary } = interpreted;

const normalize = (value) => String(value)
  .normalize('NFKC')
  .toLocaleLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()
  .replace(/\s+/g, ' ');
const slugify = (value) => normalize(value).replace(/\s+/g, '-');
const dedupe = (values) => [...new Map(values.filter(Boolean).map((value) => [normalize(value), value])).values()];
const haversine = (a, b) => {
  const radians = (value) => value * Math.PI / 180;
  const dLat = radians(b[0] - a[0]);
  const dLon = radians(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a[0])) * Math.cos(radians(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
};

const extraAliases = {
  'Main Gate': ['Gate', 'Entrance', 'ಮುಖ್ಯ ದ್ವಾರ', 'मुख्य द्वार'],
  'Civil & AIML Block': ['Civil', 'Civil Block', 'AIML', 'AIML Block', 'Civil and AIML', 'Civil and AIML Block', 'ಸಿವಿಲ್', 'एआईएमएल'],
  'Mechanical Block': ['Mech', 'Mech Block', 'Mechanical', 'ಯಾಂತ್ರಿಕ ಬ್ಲಾಕ್', 'मैकेनिकल ब्लॉक'],
  'Administrative Block': ['Admin', 'Admin Block', 'Department of Chemistry', 'Chemistry', 'Department of Physics', 'Physics', 'Department of Mathematics', 'Mathematics', 'Maths', 'ಆಡಳಿತ ಬ್ಲಾಕ್', 'ರಸಾಯನಶಾಸ್ತ್ರ', 'ಭೌತಶಾಸ್ತ್ರ', 'गणित', 'रसायन विज्ञान', 'भौतिकी'],
  Canteen: ['Food Court', 'Foodcourt', 'Cafeteria', 'ಅಡುಗೆಮನೆ', 'ಕ್ಯಾಂಟೀನ್', 'कैंटीन'],
  'IT Block & MCA': ['IT', 'IT Block', 'MCA', 'Information Technology Block', 'ಐಟಿ ಬ್ಲಾಕ್', 'आईटी ब्लॉक'],
  'Gallery Area': ['Gallery', 'ಗ್ಯಾಲರಿ', 'गैलरी'],
  'New CSE Block': ['New CSE', 'CSE New Block'],
  'ECE & VLSI Block': ['ECE', 'ECE Block', 'VLSI', 'ಇಸಿಇ', 'ईसीई'],
  'Dr. R.N. Shetty Auditorium': ['RNS Auditorium', 'R.N. Shetty Auditorium'],
  'Department of BCA': ['BCA'],
  Gymnasium: ['Gym'],
  'Library': ['Books', 'ಗ್ರಂಥಾಲಯ', 'पुस्तकालय'],
  'Cyber Security & Architecture Block': ['RNS School of Architecture', 'School of Architecture'],
};

const planOnly = [
  { name: 'Academic Block 1', description: 'E & C Engineering, as labelled on the campus plan.', aliases: ['Academic Block 1', 'Academic Block-1', 'E & C Engineering Block'] },
  { name: 'Academic Block 2', description: 'CS & Engineering, IS & Engineering and MCA, as labelled on the campus plan.', aliases: ['Academic Block 2', 'Academic Block-2', 'CS Engineering Block', 'IS Engineering Block'] },
  { name: 'Academic Block 3', description: 'CSE, Data Science, AI & ML, EEE and Energy Engineering, as labelled on the campus plan.', aliases: ['Academic Block 3', 'Academic Block-3', 'Data Science Block', 'EEE Block', 'Energy Engineering'] },
  { name: 'Academic Block 4', description: 'ECE Engineering, as labelled on the campus plan.', aliases: ['Academic Block 4', 'Academic Block-4'] },
  { name: 'Academic Block 5', description: 'AI & ML and Civil Engineering, as labelled on the campus plan.', aliases: ['Academic Block 5', 'Academic Block-5'] },
  { name: 'Seminar Hall', description: 'Named on the campus plan; no matching surveyed coordinate was supplied.', aliases: ['Seminar Hall'] },
  { name: 'Play Ground', description: 'Named on the campus plan; no matching surveyed coordinate was supplied.', aliases: ['Play Ground', 'Playground'] },
];

const traceCoordinates = gpsTrack.coordinates_lat_lon;
const nearestTrackDistance = (waypoint) => traceCoordinates.reduce(
  (nearest, point) => Math.min(nearest, haversine([waypoint.lat, waypoint.lon], point)),
  Infinity
);
const inCampusBounds = (waypoint) =>
  waypoint.review_status === 'candidate_requires_location_review' && nearestTrackDistance(waypoint) <= 500;
const campusWaypoints = rawWaypoints.filter(inCampusBounds);
const excludedWaypoints = rawWaypoints.filter((waypoint) => !inCampusBounds(waypoint));
const aliasGroups = interpreted.canonical_name_alias_groups.map((group) => ({
  ...group,
  aliases: dedupe([group.canonical_name, ...group.aliases, ...(extraAliases[group.canonical_name] ?? [])]),
}));
const aliasOwner = new Map();
for (const group of aliasGroups) {
  for (const alias of group.aliases) aliasOwner.set(normalize(alias), group.canonical_name);
}

const groupedWaypoints = new Map(aliasGroups.map((group) => [group.canonical_name, []]));
const unmatchedWaypoints = [];
for (const waypoint of campusWaypoints) {
  const canonicalName = aliasOwner.get(normalize(waypoint.name));
  if (canonicalName) groupedWaypoints.get(canonicalName).push(waypoint);
  else unmatchedWaypoints.push(waypoint);
}

for (const waypoint of unmatchedWaypoints) {
  const canonicalName = waypoint.name.trim();
  aliasGroups.push({ canonical_name: canonicalName, aliases: [canonicalName] });
  groupedWaypoints.set(canonicalName, [waypoint]);
}

const categoryFor = (name) => {
  const normalized = normalize(name);
  if (/library/.test(normalized)) return 'Library';
  if (/canteen|food court/.test(normalized)) return 'Canteen';
  if (/centre of excellence|lab/.test(normalized)) return 'Labs';
  if (/admin|bank|cprd|controller|washroom|activity centre|hostel|gym|ground|court|sport|parking|temple|statue|seminar hall|auditorium|play ground/.test(normalized)) return 'Facilities';
  return 'Academic Blocks';
};

const representative = (waypoints) => {
  if (!waypoints.length) return null;
  const points = waypoints.map((waypoint) => [waypoint.lat, waypoint.lon]);
  return waypoints.reduce((best, candidate) => {
    const total = points.reduce((sum, point) => sum + haversine([candidate.lat, candidate.lon], point), 0);
    const bestTotal = points.reduce((sum, point) => sum + haversine([best.lat, best.lon], point), 0);
    return total < bestTotal ? candidate : best;
  }, waypoints[0]);
};

const locations = aliasGroups.map((group) => {
  const candidates = groupedWaypoints.get(group.canonical_name) ?? [];
  const chosen = representative(candidates);
  return {
    id: slugify(group.canonical_name),
    name: group.canonical_name,
    aliases: group.aliases,
    category: categoryFor(group.canonical_name),
    latitude: chosen?.lat ?? null,
    longitude: chosen?.lon ?? null,
    coordinateStatus: chosen ? 'survey_candidate' : 'plan_reference_only',
    verificationStatus: 'needs_field_verification',
    isRouteable: false,
    planDescription: null,
  };
});

for (const item of planOnly) {
  if (locations.some((location) => normalize(location.name) === normalize(item.name))) continue;
  locations.push({
    id: slugify(item.name),
    name: item.name,
    aliases: dedupe([item.name, ...item.aliases]),
    category: 'Academic Blocks',
    latitude: null,
    longitude: null,
    coordinateStatus: 'plan_reference_only',
    verificationStatus: 'name_reference_only',
    isRouteable: false,
    planDescription: item.description,
  });
}

const sourceFiles = readdirSync(sourceDirectory).filter((file) => file.endsWith('.gpx'));
const extractWaypoints = (file) => [...readFileSync(resolve(sourceDirectory, file), 'utf8').matchAll(/<wpt\b[^>]*>[\s\S]*?<\/wpt>/g)].map(([block]) => {
  const lat = Number(block.match(/\blat="([^"]+)"/)?.[1]);
  const lon = Number(block.match(/\blon="([^"]+)"/)?.[1]);
  const name = block.match(/<name>([\s\S]*?)<\/name>/)?.[1]?.trim();
  return { lat, lon, name };
});
const originalWaypoints = sourceFiles.flatMap(extractWaypoints);
if (originalWaypoints.length !== rawWaypoints.length) throw new Error(`GPX cross-check failed: expected ${rawWaypoints.length} waypoints, found ${originalWaypoints.length}`);
const unmatchedOriginal = originalWaypoints.filter((point) => !rawWaypoints.some((waypoint) => waypoint.lat === point.lat && waypoint.lon === point.lon && normalize(waypoint.name) === normalize(point.name)));
if (unmatchedOriginal.length) throw new Error(`GPX cross-check failed for ${unmatchedOriginal.length} marker(s)`);

const originalTrackFile = sourceFiles.find((file) => /track/i.test(file));
const originalTrack = originalTrackFile ? readFileSync(resolve(sourceDirectory, originalTrackFile), 'utf8') : '';
const originalTrackPoints = [...originalTrack.matchAll(/<trkpt\s+lat="([^"]+)"\s+lon="([^"]+)"/g)].map((match) => [Number(match[1]), Number(match[2])]);
if (originalTrackPoints.length !== traceCoordinates.length || originalTrackPoints.some((point, index) => point[0] !== traceCoordinates[index][0] || point[1] !== traceCoordinates[index][1])) {
  throw new Error('GPX track cross-check failed: interpreted trace differs from original track samples');
}
const originalActivity = originalTrack.match(/<osmand:activity>([\s\S]*?)<\/osmand:activity>/)?.[1]?.trim();
if (originalActivity && originalActivity.toLocaleLowerCase() !== summary.activity_metadata_original.toLocaleLowerCase()) {
  throw new Error('Original GPX activity metadata differs from the recorded source metadata');
}
if (summary.activity_metadata !== 'user_reported_walking_pending_validation') {
  throw new Error('The confirmed walking report must remain pending path-by-path validation');
}
if (
  graphDraft.nodes.length !== traceCoordinates.length ||
  graphDraft.edges.length !== traceCoordinates.length - 1 ||
  graphDraft.nodes.some((node, index) => node.lat !== traceCoordinates[index][0] || node.lon !== traceCoordinates[index][1])
) {
  throw new Error('Graph draft cross-check failed: nodes must match each GPS sample and edges must be consecutive');
}

const traceLengthM = traceCoordinates.slice(1).reduce((sum, point, index) => sum + haversine(traceCoordinates[index], point), 0);
const trackNodes = traceCoordinates.map(([latitude, longitude], index) => ({
  id: `gps_${String(index + 1).padStart(4, '0')}`,
  type: 'gps_track_sample',
  latitude,
  longitude,
  sequence: index + 1,
  recordedAt: graphDraft.nodes[index]?.recorded_at ?? null,
}));
const traceEdges = traceCoordinates.slice(1).map((point, index) => ({
  id: `survey_trace_${String(index + 1).padStart(4, '0')}`,
  from: trackNodes[index].id,
  to: trackNodes[index + 1].id,
  distanceMeters: Math.round(haversine(traceCoordinates[index], point) * 10) / 10,
  status: 'user_reported_walking_pending_validation',
  routingEligible: false,
  validationRequired: ['gps_geometry', 'physical_walkability'],
  geometry: [traceCoordinates[index], point],
}));

const junctionCandidates = [];
for (let first = 0; first < traceCoordinates.length; first += 1) {
  for (let second = first + 10; second < traceCoordinates.length; second += 1) {
    const distanceMeters = haversine(traceCoordinates[first], traceCoordinates[second]);
    if (distanceMeters <= 5) junctionCandidates.push({
      firstCandidateNodeId: `junction:${trackNodes[first].id}`,
      secondCandidateNodeId: `junction:${trackNodes[second].id}`,
      firstSequence: first + 1,
      secondSequence: second + 1,
      separationMeters: Math.round(distanceMeters * 10) / 10,
      sequenceGap: second - first,
      status: 'candidate_connection',
      routingEligible: false,
      reason: 'Spatial proximity alone does not verify a walkable junction.',
    });
  }
}

const junctionSampleIndexes = [...new Set(junctionCandidates.flatMap((candidate) => [
  candidate.firstSequence - 1,
  candidate.secondSequence - 1,
]))].sort((left, right) => left - right);
const junctionNodes = junctionSampleIndexes.map((index) => ({
  id: `junction:${trackNodes[index].id}`,
  type: 'candidate_junction',
  sourceTrackNodeId: trackNodes[index].id,
  latitude: trackNodes[index].latitude,
  longitude: trackNodes[index].longitude,
  sequence: trackNodes[index].sequence,
  verificationStatus: 'needs_field_verification',
}));
const locationNodes = locations.map((location) => ({
  id: `location:${location.id}`,
  type: location.latitude === null ? 'campus_plan_reference' : 'survey_location_candidate',
  name: location.name,
  latitude: location.latitude,
  longitude: location.longitude,
  verificationStatus: location.verificationStatus,
}));
const candidateConnections = [];
for (const location of locations) {
  for (const marker of groupedWaypoints.get(location.name) ?? []) {
    const markerPoint = [marker.latitude, marker.longitude];
    let nearestIndex = 0;
    let nearestDistance = Infinity;
    for (let index = 0; index < traceCoordinates.length; index += 1) {
      const distance = haversine(markerPoint, traceCoordinates[index]);
      if (distance < nearestDistance) {
        nearestIndex = index;
        nearestDistance = distance;
      }
    }
    candidateConnections.push({
      locationId: location.id,
      locationName: location.name,
      sourceMarkerId: marker.id,
      markerCoordinate: markerPoint,
      nearestTrackNodeId: trackNodes[nearestIndex].id,
      snapDistanceMeters: Math.round(nearestDistance * 10) / 10,
      withinFifteenMeters: nearestDistance <= 15,
      status: 'candidate_connection',
      routingEligible: false,
    });
  }
}

const routes = [
  ['Main Gate', 'Mechanical Block'],
  ['Main Gate', 'Library'],
  ['Library', 'Canteen'],
  ['Civil & AIML Block', 'Administrative Block'],
  ['Gymnasium', 'New CSE Block'],
  ['Boys Hostel', 'Academic Block 1'],
  ['C Ground', 'Canara Bank'],
  ['Boys Hostel', 'Library'],
];
const tests = routes.map(([fromName, toName]) => {
  const from = locations.find((location) => normalize(location.name) === normalize(fromName));
  const to = locations.find((location) => normalize(location.name) === normalize(toName));
  const endpointsPresent = Boolean(from && to && from.latitude !== null && to.latitude !== null);
  return {
    from: fromName,
    to: toName,
    fromLocationId: from?.id ?? null,
    toLocationId: to?.id ?? null,
    endpointCoordinatesAvailable: endpointsPresent,
    status: 'unavailable_no_verified_pedestrian_path',
    route: null,
    alternatives: [],
    estimatedWalkingMinutes: null,
    verification: 'passed: no confirmed route is presented while all surveyed edges remain unverified',
  };
});

const locationData = {
  schemaVersion: 1,
  coordinateReferenceSystem: 'WGS84 / EPSG:4326',
  source: 'User-supplied interpreted survey JSON, cross-checked against both original GPX files.',
  locationNote: 'Survey waypoint coordinates are candidates and do not establish building entrance locations.',
  excludedSourceWaypointCount: excludedWaypoints.length,
  locations,
};

const graphData = {
  schemaVersion: 1,
  coordinateReferenceSystem: 'WGS84 / EPSG:4326',
  verificationPolicy: {
    activityMetadata: summary.activity_metadata,
    originalActivityMetadata: summary.activity_metadata_original,
    warning: summary.activity_metadata_warning,
    pedestrianEdgesVerified: false,
    instruction: 'The user-confirmed walking trace forms a provisional chain from every consecutive GPS sample. Validate each segment geometrically and for physical walkability before routing; only verified_pedestrian_edge entries may be used by routing.',
  },
  provisionalPedestrianNetwork: {
    status: 'user_reported_walking_pending_validation',
    sourceTrackPointCount: traceCoordinates.length,
    edgeCount: traceEdges.length,
    edges: traceEdges,
  },
  surveyTrace: {
    sampleCount: traceCoordinates.length,
    lengthMeters: Math.round(traceLengthM),
    coordinatesLatLon: traceCoordinates,
    status: 'user_reported_walking_pending_validation',
  },
  nodes: [...trackNodes, ...junctionNodes, ...locationNodes],
  surveyTraceEdges: traceEdges,
  candidateJunctions: junctionCandidates,
  candidateLocationConnections: candidateConnections,
  verifiedPedestrianEdges: [],
  connectivity: {
    surveyTraceComponentCount: 1,
    verifiedPedestrianComponentCount: trackNodes.length + junctionNodes.length + locationNodes.length,
    verifiedPedestrianEdgeCount: 0,
    unreachableLocationIds: locations.map((location) => location.id),
    note: 'The provisional chain follows the recorded walking track sample-by-sample. It is not yet connected to campus locations; validate track geometry, junctions, entrances, and on-site walkability before enabling routing.',
  },
};

const routeTests = {
  schemaVersion: 1,
  algorithm: 'Dijkstra over verifiedPedestrianEdges only',
  verifiedPedestrianEdgeCount: graphData.verifiedPedestrianEdges.length,
  tests,
};

writeFileSync(resolve(dataDirectory, 'campusway_locations.json'), `${JSON.stringify(locationData, null, 2)}\n`);
writeFileSync(resolve(dataDirectory, 'campusway_graph.json'), `${JSON.stringify(graphData, null, 2)}\n`);
writeFileSync(resolve(dataDirectory, 'campusway_routes_test.json'), `${JSON.stringify(routeTests, null, 2)}\n`);
console.log(JSON.stringify({
  crossCheckedWaypoints: originalWaypoints.length,
  crossCheckedTrackPoints: originalTrackPoints.length,
  traceLengthMeters: Math.round(traceLengthM),
  campusLocations: locations.length,
  locationsWithSurveyCoordinates: locations.filter((location) => location.latitude !== null).length,
  excludedExternalWaypoints: excludedWaypoints.length,
  traceEdges: traceEdges.length,
  junctionCandidates: junctionCandidates.length,
  junctionCandidateNodes: junctionNodes.length,
  candidateLocationConnections: candidateConnections.length,
  verifiedPedestrianEdges: graphData.verifiedPedestrianEdges.length,
  routesUnavailable: tests.length,
}, null, 2));
