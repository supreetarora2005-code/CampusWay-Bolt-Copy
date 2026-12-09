import { CAMPUSWAY_GRAPH } from './campusway-navigation';

export interface CalculatedCampusRoute {
  nodeIds: string[];
  positions: [number, number][];
  distanceMeters: number;
}

interface QueueEntry {
  nodeId: string;
  distance: number;
}

function shortestVerifiedRoute(
  startId: string,
  destinationId: string,
  excludedEdgeIds: Set<string>
): CalculatedCampusRoute | null {
  if (startId === destinationId) return null;

  const adjacency = new Map<string, Array<{ nodeId: string; edge: (typeof CAMPUSWAY_GRAPH.verifiedPedestrianEdges)[number] }>>();
  for (const edge of CAMPUSWAY_GRAPH.verifiedPedestrianEdges) {
    if (!edge.routingEligible || edge.status !== 'verified_pedestrian_edge' || excludedEdgeIds.has(edge.id)) continue;
    adjacency.set(edge.from, [...(adjacency.get(edge.from) ?? []), { nodeId: edge.to, edge }]);
    adjacency.set(edge.to, [...(adjacency.get(edge.to) ?? []), { nodeId: edge.from, edge }]);
  }

  const distances = new Map<string, number>([[startId, 0]]);
  const previous = new Map<string, { nodeId: string; edge: (typeof CAMPUSWAY_GRAPH.verifiedPedestrianEdges)[number] }>();
  const queue: QueueEntry[] = [{ nodeId: startId, distance: 0 }];
  const visited = new Set<string>();

  while (queue.length > 0) {
    queue.sort((left, right) => left.distance - right.distance);
    const current = queue.shift()!;
    if (visited.has(current.nodeId)) continue;
    visited.add(current.nodeId);
    if (current.nodeId === destinationId) break;

    for (const neighbor of adjacency.get(current.nodeId) ?? []) {
      if (visited.has(neighbor.nodeId)) continue;
      const distance = current.distance + neighbor.edge.distanceMeters;
      if (distance < (distances.get(neighbor.nodeId) ?? Infinity)) {
        distances.set(neighbor.nodeId, distance);
        previous.set(neighbor.nodeId, { nodeId: current.nodeId, edge: neighbor.edge });
        queue.push({ nodeId: neighbor.nodeId, distance });
      }
    }
  }

  if (!distances.has(destinationId)) return null;

  const nodeIds = [destinationId];
  const edges: Array<(typeof CAMPUSWAY_GRAPH.verifiedPedestrianEdges)[number]> = [];
  let cursor = destinationId;
  while (cursor !== startId) {
    const step = previous.get(cursor);
    if (!step) return null;
    edges.unshift(step.edge);
    cursor = step.nodeId;
    nodeIds.unshift(cursor);
  }

  const positions: [number, number][] = [];
  for (const edge of edges) {
    const geometry = edge.from === nodeIds[edges.indexOf(edge)] ? edge.geometry : [...edge.geometry].reverse();
    for (const point of geometry) {
      const last = positions[positions.length - 1];
      if (!last || last[0] !== point[0] || last[1] !== point[1]) positions.push(point);
    }
  }

  return { nodeIds, positions, distanceMeters: distances.get(destinationId)! };
}

export function findCampusRoutes(startId: string, destinationId: string, limit = 3): CalculatedCampusRoute[] {
  if (limit < 1) return [];
  const first = shortestVerifiedRoute(startId, destinationId, new Set());
  if (!first) return [];

  const routes = [first];
  const candidates = new Map<string, CalculatedCampusRoute>();
  while (routes.length < limit) {
    const previousRoute = routes[routes.length - 1];
    for (const edge of CAMPUSWAY_GRAPH.verifiedPedestrianEdges) {
      if (!previousRoute.nodeIds.includes(edge.from) || !previousRoute.nodeIds.includes(edge.to)) continue;
      const alternative = shortestVerifiedRoute(startId, destinationId, new Set([edge.id]));
      if (alternative) candidates.set(alternative.nodeIds.join('>'), alternative);
    }
    for (const route of routes) candidates.delete(route.nodeIds.join('>'));
    const next = [...candidates.values()].sort((left, right) => left.distanceMeters - right.distanceMeters)[0];
    if (!next) break;
    routes.push(next);
    candidates.delete(next.nodeIds.join('>'));
  }
  return routes;
}
