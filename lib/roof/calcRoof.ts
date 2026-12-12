export type RoofType = "hip" | "gable" | "shed" | "awning";

export type RoofGeomInput = {
  roof_type: RoofType;
  width_m: number; // W ความกว้างอาคาร
  length_m: number; // L ความยาวอาคาร
  pitch_deg: number; // θ มุมหลังคา (องศา)
  eaves_m: number; // e ชายคารอบ (เมื่อไม่แยกด้าน)
  eaves_front_m?: number | null;
  eaves_back_m?: number | null;
  eaves_left_m?: number | null;
  eaves_right_m?: number | null;
  qty: number;
};

export type RoofGeomResult = {
  pitchRad: number;
  slopeFactor: number; // F = 1/cosθ
  planWidth: number; // Wr = W + eL + eR
  planLength: number; // Lr = L + eF + eB
  planArea: number; // Ap = Lr × Wr
  slopeArea: number; // A = Ap × F × qty
  ridgeLen: number; // อกไก่/สัน × qty
  hipLen: number; // จันทันเอกรวม 4 มุม (ม.) × qty
  eavesLen: number; // เชิงชายรอบแผน × qty
  rafterLen: number; // จันทันธรรมดา ต่อ 1 เส้น (ไม่ × qty)

  // เพิ่มให้ตรงเอกสารถอดปั้นหยา (UI ใช้หรือไม่ก็ได้)
  run: number; // Run = Wr/2
  roofHeight: number; // H = Run × tanθ
  hipRafterLen: number; // จันทันเอก ต่อ 1 เส้น
  wallPerimeter: number; // อะเสแนวผนัง ≈ 2(L+W)

  eavesSoffitHorizontal: number; // ฝ้าแนวราบ (ตร.ม.) ต่อ 1 ชุด ยังไม่ × qty
  eavesSoffitSlope: number; // ฝ้าตามลาด (ตร.ม.) ต่อ 1 ชุด
};

function n(v: unknown, fallback = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
}

/** null / undefined / "" = ใช้ fallback (ห้าม Number(null)=0) */
function nOpt(v: unknown, fallback: number) {
  if (v === null || v === undefined || v === "") return fallback;
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
}

function eavesOf(input: RoofGeomInput) {
  const base = nOpt(input.eaves_m, 0);
  return {
    front: nOpt(input.eaves_front_m, base),
    back: nOpt(input.eaves_back_m, base),
    left: nOpt(input.eaves_left_m, base),
    right: nOpt(input.eaves_right_m, base),
  };
}

/**
 * Geometry หลังคา — สูตรปั้นหยาตามเอกสารถอดปริมาณ
 *
 * Lr = L+2e, Wr = W+2e
 * Ap = Lr×Wr , F = 1/cosθ , A = Ap×F
 * Run = Wr/2 , H = Run×tanθ
 * จันทันธรรมดา R = Run/cosθ
 * อกไก่ (hip) Ridge = Lr−Wr
 * จันทันเอก Hr = Run×√(2+tan²θ) , รวม 4 เส้น
 */
export function calcRoofGeom(input: RoofGeomInput): RoofGeomResult {
  const W = Math.max(0, n(input.width_m));
  const L = Math.max(0, n(input.length_m));
  const qty = Math.max(1, Math.round(n(input.qty, 1)));
  const pitchDeg = Math.min(80, Math.max(0, n(input.pitch_deg, 30)));
  const pitchRad = (pitchDeg * Math.PI) / 180;

  const cos = Math.cos(pitchRad) || 1;
  const tan = Math.tan(pitchRad);
  const slopeFactor = 1 / cos;

  const e = eavesOf(input);
  const planWidth = W + e.left + e.right;
  const planLength = L + e.front + e.back;
  const planArea = planWidth * planLength;

  const run = planWidth / 2;
  const roofHeight = run * tan;
  const rafterCommon = run / cos;
  const wallPerimeter = 2 * (L + W);
  const hipRafterLen = run * Math.sqrt(2 + tan * tan);

  // ฝ้าชายคา — นอก switch
  const soffitHorizontal =
    L * e.front + L * e.back + W * e.left + W * e.right;
  const soffitSlope = soffitHorizontal * slopeFactor;

  let slopeAreaOne = 0;
  let ridgeLenOne = 0;
  let hipLenOne = 0;
  let eavesLenOne = 0;
  let rafterLen = rafterCommon;

  switch (input.roof_type) {
    case "shed":
    case "awning": {
      const runShed = planWidth;
      slopeAreaOne = planArea * slopeFactor;
      ridgeLenOne = 0;
      hipLenOne = 0;
      eavesLenOne = 2 * planLength + planWidth;
      rafterLen = runShed / cos;
      break;
    }
    case "gable": {
      slopeAreaOne = planArea * slopeFactor;
      ridgeLenOne = planLength;
      hipLenOne = 0;
      eavesLenOne = 2 * (planWidth + planLength);
      rafterLen = rafterCommon;
      break;
    }
    case "hip":
    default: {
      slopeAreaOne = planArea * slopeFactor;
      ridgeLenOne = Math.max(0, planLength - planWidth);
      hipLenOne = 4 * hipRafterLen;
      eavesLenOne = 2 * (planWidth + planLength);
      rafterLen = rafterCommon;
      break;
    }
  }

  return {
    pitchRad,
    slopeFactor,
    planWidth,
    planLength,
    planArea,
    slopeArea: slopeAreaOne * qty,
    ridgeLen: ridgeLenOne * qty,
    hipLen: hipLenOne * qty,
    eavesLen: eavesLenOne * qty,
    rafterLen,
    run,
    roofHeight,
    hipRafterLen,
    wallPerimeter,
    eavesSoffitHorizontal: soffitHorizontal * qty,
    eavesSoffitSlope: soffitSlope * qty,
  };
}

export const ROOF_TYPE_LABELS: Record<RoofType, string> = {
  hip: "ปั้นหยา",
  gable: "หน้าจั่ว",
  shed: "เพิงแหงน",
  awning: "กันสาด / โรงรถ",
};