/**
 * Roof footprint overlap engine (plan view only).
 * Dependency: polygon-clipping
 */
import polygonClipping from "polygon-clipping";

export type RoofPoint = [number, number];

export type RoofFootprint = {
  id: string;
  groupId: string;
  /** Ordered perimeter. Do not repeat first point at the end. */
  points: RoofPoint[];
};

export type RoofOverlapRow = {
  id: string;
  groupId: string;
  grossPlanAreaM2: number;
  overlapWithEarlierM2: number;
  netPlanAreaM2: number;
};

export type RoofOverlapGroup = {
  groupId: string;
  unionPlanAreaM2: number;
  grossPlanAreaM2: number;
  overlapPlanAreaM2: number;
  rows: RoofOverlapRow[];
};

type Ring = number[][];
type Polygon = Ring[];
type MultiPolygon = Polygon[];

function ringOf(points: RoofPoint[]): Ring {
  if (points.length < 3) {
    throw new Error("Roof footprint needs at least 3 points.");
  }
  const ring = points.map(([x, y]) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error("Roof footprint coordinates must be finite numbers.");
    }
    return [x, y];
  });
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([...first]);
  }
  return ring;
}

function ringArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum) / 2;
}

function polygonArea(poly: Polygon): number {
  if (!poly.length) return 0;
  const outer = ringArea(poly[0]);
  const holes = poly.slice(1).reduce((s, h) => s + ringArea(h), 0);
  return Math.max(0, outer - holes);
}

function multiPolygonArea(mp: MultiPolygon): number {
  return mp.reduce((sum, poly) => sum + polygonArea(poly), 0);
}

function footprintAsMultiPolygon(points: RoofPoint[]): MultiPolygon {
  return [[ringOf(points)]];
}

/** สี่เหลี่ยมแกนตรงจาก offset + กว้าง × ยาว (เมตร แผน) */
export function rectFootprintPoints(
  offsetX: number,
  offsetY: number,
  widthM: number,
  lengthM: number
): RoofPoint[] {
  const w = Math.max(0, widthM);
  const l = Math.max(0, lengthM);
  const x = offsetX;
  const y = offsetY;
  return [
    [x, y],
    [x + w, y],
    [x + w, y + l],
    [x, y + l],
  ];
}

/**
 * Cumulative non-duplicated plan area per group.
 * Input order = who receives the overlap deduction.
 */
export function calculateRoofOverlap(
  footprints: RoofFootprint[]
): RoofOverlapGroup[] {
  const groups = new Map<string, RoofFootprint[]>();
  for (const item of footprints) {
    if (!item.id || !item.groupId) {
      throw new Error("Each footprint needs id and groupId.");
    }
    const list = groups.get(item.groupId) ?? [];
    list.push(item);
    groups.set(item.groupId, list);
  }

  return [...groups.entries()].map(([groupId, items]) => {
    let cumulative: MultiPolygon | null = null;
    let grossPlanAreaM2 = 0;
    const rows: RoofOverlapRow[] = [];

    for (const item of items) {
      const incoming = footprintAsMultiPolygon(item.points);
      const gross = multiPolygonArea(incoming);
      grossPlanAreaM2 += gross;

      const nextUnion: MultiPolygon = cumulative
  ? (polygonClipping.union(
      cumulative as polygonClipping.MultiPolygon,
      incoming as polygonClipping.MultiPolygon
    ) as MultiPolygon)
  : incoming;

      const unionArea = multiPolygonArea(nextUnion);
      const previousUnionArea = cumulative
        ? multiPolygonArea(cumulative)
        : 0;
      const net = Math.max(0, unionArea - previousUnionArea);

      rows.push({
        id: item.id,
        groupId,
        grossPlanAreaM2: gross,
        overlapWithEarlierM2: Math.max(0, gross - net),
        netPlanAreaM2: net,
      });
      cumulative = nextUnion;
    }

    const unionPlanAreaM2 = cumulative
      ? multiPolygonArea(cumulative)
      : 0;

    return {
      groupId,
      unionPlanAreaM2,
      grossPlanAreaM2,
      overlapPlanAreaM2: Math.max(0, grossPlanAreaM2 - unionPlanAreaM2),
      rows,
    };
  });
}