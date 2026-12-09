CAMPUSWAY RNS CAMPUS NAVIGATION DATA BUNDLE
Created from user-supplied files. No unprovided coordinates or paths have been invented.

CONTENTS
- SOURCE_markers_original.gpx: original 37-waypoint file.
- SOURCE_track_and_markers_original.gpx: original file with 716 track samples and 35 waypoints.
- SOURCE_RNS_campus_plan.webp: supplied campus plan image, reference only and not georeferenced.
- campusway_survey.geojson: raw GPS LineString plus all waypoint Points from both GPX files.
- campusway_graph_draft.json: provisional chain graph of consecutive GPS samples, POIs, and waypoint snap suggestions.
- campusway_locations_review.csv: all 72 source waypoints with source provenance.
- waypoint_snap_review.csv: nearest track sample and distance for each campus candidate waypoint.

OBSERVED
- GPS samples: 716
- Approximate trace length: 2100.0 m
- Timestamp range: 2026-12-09T08:31:45Z to 2026-12-09T09:35:02Z
- Waypoints: 72 total.
- Two points in the marker-only GPX are over 500 m from the campus cluster and excluded from campus candidate layer, but retained in source inventory.
- Track metadata says activity=car, but the user confirms the recording was walking. Treat the label as incorrect metadata; classify the track as user_reported_walking_pending_validation and preserve all 716 original points.

IMPORTANT LIMITATIONS
1. The graph draft only connects consecutive GPS samples. It is NOT yet a verified graph of every pedestrian walkway.
2. The track must be visually checked for GPS drift, missing branches, and crossings before production routing.
3. Waypoints remain at their original coordinates. Snap suggestions are not applied automatically; distances over 15 m require manual review.
4. Repeated/near-duplicate names must be reviewed and merged without deleting source records.
5. The campus plan is a photographed paper map and is not georeferenced. Use it for labels and approximate spatial relationships only, not lat/lon.
6. Do not infer unrecorded walkways from the image alone.

V0 INSTRUCTIONS
- Import campusway_survey.geojson as raw survey input, not production-ready routes.
- Display raw track, waypoint markers, and campus plan as separate review layers.
- Create confirmed graph nodes at verified entrances, junctions, and path endpoints.
- Split the GPS trace at confirmed junctions/intersections; merge repeated traversals only after review.
- Create edges only for physically walkable verified segments; retain edge geometry and length in metres.
- Run Dijkstra or A* only after graph validation.
- Keep original GPX files immutable and store processed graph separately.
- Do not claim all possible routes until every walkway and connection is verified.
