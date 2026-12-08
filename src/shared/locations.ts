export const MAX_LOCATION_LEVELS = 6;
export const LOCATION_SEPARATOR = ' / ';
export const LOCATION_VALIDITY_DAYS = 30;
export const DEFAULT_FILAMENT_LOCATION = 'Workshop / Shelf 1 / Bin 1';
export const PUT_AWAY_LOCATION_ID = 'to-put-away';
export const PUT_AWAY_LOCATION_NAME = 'To put away';

export interface StorageLocation {
  id: string;
  parentId: string | null;
  name: string;
  position: number;
  createdAt: string;
}

export interface StorageLocationInput {
  name: string;
  parentId?: string | null;
  position?: number;
}

export interface LocationNode extends StorageLocation {
  path: string;
  depth: number;
  children: LocationNode[];
}

export function formatLocationPath(names: string[]): string {
  return names
    .map((name) => name.trim())
    .filter(Boolean)
    .join(LOCATION_SEPARATOR);
}

export function splitLocationPath(path: string): string[] {
  return path
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function buildLocationTree(locations: StorageLocation[]): LocationNode[] {
  const nodes = new Map<string, LocationNode>();
  for (const location of locations) {
    nodes.set(location.id, { ...location, path: location.name, depth: 1, children: [] });
  }

  const roots: LocationNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  const sortNodes = (list: LocationNode[]) => {
    list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
    for (const node of list) sortNodes(node.children);
  };
  sortNodes(roots);

  const assign = (list: LocationNode[], parentPath: string[], depth: number) => {
    for (const node of list) {
      const names = [...parentPath, node.name];
      node.path = formatLocationPath(names);
      node.depth = depth;
      assign(node.children, names, depth + 1);
    }
  };
  assign(roots, [], 1);
  return roots;
}

export function flattenLocationTree(nodes: LocationNode[]): LocationNode[] {
  const flat: LocationNode[] = [];
  const walk = (list: LocationNode[]) => {
    for (const node of list) {
      flat.push(node);
      walk(node.children);
    }
  };
  walk(nodes);
  return flat;
}

export function locationDepth(locations: StorageLocation[], id: string | null): number {
  let depth = 0;
  let current = id;
  const byId = new Map(locations.map((location) => [location.id, location]));
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current)) break;
    seen.add(current);
    const node = byId.get(current);
    if (!node) break;
    depth += 1;
    current = node.parentId;
  }
  return depth;
}

export function locationPathFor(
  locations: StorageLocation[],
  id: string | null
): string | null {
  if (!id) return null;
  const byId = new Map(locations.map((location) => [location.id, location]));
  const names: string[] = [];
  let current: string | null = id;
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current)) break;
    seen.add(current);
    const node = byId.get(current);
    if (!node) return null;
    names.unshift(node.name);
    current = node.parentId;
  }
  return names.length ? formatLocationPath(names) : null;
}

export function isAwaitingPutAway(spool: { locationId: string | null }): boolean {
  return spool.locationId === PUT_AWAY_LOCATION_ID;
}

export function placementUnchanged(
  original: { printerId: string | null; locationId: string | null } | null,
  next: { printerId: string | null; locationId: string | null }
): boolean {
  if (!original) return false;
  if (next.printerId) return next.printerId === original.printerId;
  return Boolean(next.locationId) && !original.printerId && next.locationId === original.locationId;
}

export function spoolsToPutAway<T extends { id: string }>(mounted: T[], retireId: string | null): T[] {
  return mounted.filter((spool) => spool.id !== retireId);
}

export function nextLastLocationId(
  previousLocationId: string | null,
  nextLocationId: string | null,
  lastLocationId: string | null
): string | null {
  return previousLocationId && previousLocationId !== nextLocationId && previousLocationId !== PUT_AWAY_LOCATION_ID
    ? previousLocationId
    : lastLocationId;
}

export function daysSinceIso(isoTimestamp: string, now: Date = new Date()): number {
  const then = new Date(isoTimestamp).getTime();
  if (Number.isNaN(then)) return LOCATION_VALIDITY_DAYS;
  return Math.floor((now.getTime() - then) / 86_400_000);
}

export function locationNeedsConfirm(
  locationConfirmedAt: string | null,
  now: Date = new Date()
): boolean {
  if (!locationConfirmedAt) return true;
  return daysSinceIso(locationConfirmedAt, now) >= LOCATION_VALIDITY_DAYS;
}
