import { useEffect, useMemo, useRef } from 'react';
import { divIcon, latLngBounds, type LatLngTuple } from 'leaflet';
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  ScaleControl,
  useMap,
} from 'react-leaflet';
import type { CampuswayLocation } from '@/data/campusway-navigation';
import { CAMPUSWAY_SURVEY_TRACE } from '@/data/campusway-navigation';
import { getCategoryName, type VerifiedCampusLocation } from '@/data/verified-campus';
import { getCampuswayCategoryName } from '@/data/campusway-navigation';
import { useLanguage } from '@/i18n/LanguageContext';

type MapLocation = CampuswayLocation | VerifiedCampusLocation;

function getCategoryLabel(location: MapLocation, language: Parameters<typeof getCategoryName>[1]) {
  return typeof location.category === 'string'
    ? getCampuswayCategoryName(location.category, language)
    : getCategoryName(location.category, language);
}

function getPinNote(location: MapLocation) {
  return 'coordinateStatus' in location
    ? 'Surveyed map point. The building entrance and pedestrian connection have not been field-verified.'
    : 'Verified campus coordinate.';
}

export type MapPoint = LatLngTuple;

export interface CampusMapProps {
  locations: MapLocation[];
  highlightedId?: string | null;
  selectedStartId?: string | null;
  userLocation?: MapPoint | null;
  route?: MapPoint[] | null;
  showSurveyTrace?: boolean;
  recenterToken?: number;
  onSelectLocation?: (location: VerifiedCampusLocation) => void;
  onSelectSurveyLocation?: (location: CampuswayLocation) => void;
}

const tracePositions = CAMPUSWAY_SURVEY_TRACE as MapPoint[];
const traceBounds = latLngBounds(tracePositions);
const campusCenter = traceBounds.getCenter();

function MapCamera({
  activeLocation,
  userLocation,
  route,
  recenterToken,
}: {
  activeLocation?: MapLocation;
  userLocation?: MapPoint | null;
  route?: MapPoint[] | null;
  recenterToken: number;
}) {
  const map = useMap();
  const previousRecenterToken = useRef(recenterToken);
  const userLocationRef = useRef(userLocation);
  userLocationRef.current = userLocation;

  useEffect(() => {
    map.fitBounds(traceBounds.pad(0.08), { padding: [24, 24], maxZoom: 17 });
  }, [map]);

  useEffect(() => {
    if (route && route.length > 1) {
      map.fitBounds(route, { padding: [40, 40], maxZoom: 18 });
      return;
    }
    if (recenterToken !== previousRecenterToken.current) {
      previousRecenterToken.current = recenterToken;
      if (userLocationRef.current) map.flyTo(userLocationRef.current, Math.max(map.getZoom(), 18), { duration: 0.6 });
      return;
    }
    if (activeLocation?.latitude !== null && activeLocation?.latitude !== undefined && activeLocation.longitude !== null) {
      map.flyTo([activeLocation.latitude, activeLocation.longitude], 18, { duration: 0.6 });
    }
  }, [activeLocation?.id, activeLocation?.latitude, activeLocation?.longitude, map, recenterToken, route]);

  return null;
}

export default function CampusMap({
  locations,
  highlightedId,
  selectedStartId,
  userLocation,
  route,
  showSurveyTrace = false,
  recenterToken = 0,
  onSelectLocation,
  onSelectSurveyLocation,
}: CampusMapProps) {
  const { lang } = useLanguage();
  const activeLocation = locations.find((location) => location.id === highlightedId);
  const locationIcon = useMemo(() => divIcon({
    className: 'campus-map-marker',
    html: '<span class="campus-map-marker__dot" aria-hidden="true"></span>',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  }), []);
  const selectedIcon = useMemo(() => divIcon({
    className: 'campus-map-marker',
    html: '<span class="campus-map-marker__dot campus-map-marker__dot--selected" aria-hidden="true"></span>',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  }), []);
  const startIcon = useMemo(() => divIcon({
    className: 'campus-map-marker',
    html: '<span class="campus-map-marker__dot campus-map-marker__dot--start" aria-hidden="true"></span>',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  }), []);
  const userIcon = useMemo(() => divIcon({
    className: 'campus-map-marker',
    html: '<span class="campus-map-user__dot" aria-hidden="true"></span>',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  }), []);

  return (
    <MapContainer
      center={[campusCenter.lat, campusCenter.lng]}
      zoom={16}
      minZoom={14}
      maxZoom={20}
      maxBounds={traceBounds.pad(1.2)}
      maxBoundsViscosity={0.55}
      scrollWheelZoom
      className="h-full min-h-64 w-full campus-map-surface"
      aria-label="Campus-only map with surveyed location markers and GPS trace"
    >
      <ScaleControl position="bottomleft" />
      <MapCamera
        activeLocation={activeLocation}
        userLocation={userLocation}
        route={route}
        recenterToken={recenterToken}
      />
      {showSurveyTrace && (
        <Polyline
          positions={tracePositions}
          pathOptions={{ color: '#d97706', opacity: 0.88, weight: 4, dashArray: '7 6' }}
        />
      )}
      {route && route.length > 1 && (
        <Polyline positions={route} pathOptions={{ color: '#0f766e', opacity: 0.96, weight: 6 }} />
      )}
      {locations.filter((location) => location.latitude !== null && location.longitude !== null).map((location) => {
        const selected = location.id === highlightedId;
        const selectedStart = location.id === selectedStartId;
        return (
          <Marker
            key={location.id}
            position={[location.latitude!, location.longitude!]}
            icon={selectedStart ? startIcon : selected ? selectedIcon : locationIcon}
            title={location.name}
            alt={location.name}
            keyboard
            zIndexOffset={selected || selectedStart ? 1000 : 0}
            eventHandlers={{
              click: () => {
                if ('coordinateStatus' in location) onSelectSurveyLocation?.(location);
                else onSelectLocation?.(location);
              },
            }}
          >
            <Popup>
              <div className="min-w-40">
                <p className="font-semibold text-navy-900">{location.name}</p>
                <p className="mt-1 text-xs text-navy-600">{getCategoryLabel(location, lang)}</p>
                <p className="mt-2 text-xs leading-relaxed text-navy-600">{getPinNote(location)}</p>
              </div>
            </Popup>
          </Marker>
        );
      })}
      {userLocation && (
        <Marker position={userLocation} icon={userIcon} title="Your current location" alt="Your current location">
          <Popup>Your current location</Popup>
        </Marker>
      )}
      <span className="sr-only" aria-live="polite">
        {highlightedId
          ? `Selected ${locations.find((location) => location.id === highlightedId)?.name ?? 'destination'}`
          : `${locations.filter((location) => location.latitude !== null).length} surveyed campus points shown`}
      </span>
    </MapContainer>
  );
}
