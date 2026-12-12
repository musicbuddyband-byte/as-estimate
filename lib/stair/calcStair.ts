import type {
  StairFormValues,
  StairCalcResult,
  StairMaterialLine,
} from "@/types/stair";

function barCount(span: number, spacing: number) {
  if (spacing <= 0) return 0;
  return Math.floor(span / spacing) + 1;
}

export function calcStair(form: StairFormValues): StairCalcResult {
  const lines: StairMaterialLine[] = [];

  // ---------- ชานพัก ----------
  const landArea = form.landWidth * form.landLength * form.landQty;
  const landConcrete =
    form.landWidth * form.landLength * form.landThick * form.landQty;
  const landForm = landArea;
  const landProp = landArea * form.landPropRate;

  const landBarWCount =
    barCount(form.landLength, form.landBarWSpace) * form.landQty;
  const landBarWLen =
    form.landWidth - 2 * form.landBarWCover + form.landBarWHook;
  const landBarWTotalM = Math.max(landBarWLen, 0) * landBarWCount;

  const landBarLCount =
    barCount(form.landWidth, form.landBarLSpace) * form.landQty;
  const landBarLLen =
    form.landLength -
    2 * form.landBarLCover +
    form.landBarLL2 +
    form.landBarLHook;
  const landBarLTotalM = Math.max(landBarLLen, 0) * landBarLCount;

  lines.push(
    {
      key: "land_concrete",
      label: "คอนกรีตชานพัก",
      matId: form.landConcreteMatId,
      labId: form.landConcreteLabId,
      qty: landConcrete,
      unit: "ลบ.ม.",
    },
    {
      key: "land_form",
      label: "ไม้แบบท้องชานพัก",
      matId: form.landFormMatId,
      labId: form.landFormLabId,
      qty: landForm,
      unit: "ตร.ม.",
    },
    {
      key: "land_prop",
      label: "ไม้ค้ำยันชานพัก",
      matId: form.landPropMatId,
      qty: landProp,
      unit: "ท่อน",
    },
    {
      key: "land_bar_w",
      label: "เหล็กด้านกว้างชานพัก",
      matId: form.landBarWMatId,
      labId: form.landRebarLabId,
      qty: landBarWTotalM,
      unit: "ม.",
      note: `${landBarWCount} ท่อน × ${landBarWLen.toFixed(2)} ม.`,
    },
    {
      key: "land_bar_l",
      label: "เหล็กด้านยาวชานพัก",
      matId: form.landBarLMatId,
      labId: form.landRebarLabId,
      qty: landBarLTotalM,
      unit: "ม.",
      note: `${landBarLCount} ท่อน × ${landBarLLen.toFixed(2)} ม.`,
    }
  );

  // ---------- ขั้นบันได ----------
  const softQty = form.softQty || 1;
  const stepConcrete =
    ((form.stepGoing * form.stepRiser) / 2) *
    form.stepWidth *
    form.stepQty *
    softQty;
  const stepForm = form.stepWidth * form.stepRiser * form.stepQty * softQty;
  const stepBatten =
    form.stepWidth * form.stepGoing * form.stepBattenRate * form.stepQty;

  const noseCount = form.stepQty * softQty * form.stepNosePoints;
  const noseLen = form.stepWidth - 2 * form.stepNoseCover + form.stepNoseHook;
  const noseTotalM = Math.max(noseLen, 0) * noseCount;

  const riserBarCount =
    barCount(form.stepWidth, form.stepRiserBarSpace) * softQty;
  const riserBarLen =
    form.stepGoing + form.stepRiser * form.stepQty + form.stepRiserBarHook;
  const riserBarTotalM = Math.max(riserBarLen, 0) * riserBarCount;

  const l3Factor = form.stepL3AllFlights ? softQty : 1;
  const l3sCount = barCount(form.stepWidth, form.stepL3SSpace) * l3Factor;
  const l3sLen =
    form.stepL3SStb + form.stepL3SLength + form.stepL3SHook - form.stepL3SCover;
  const l3sTotalM = Math.max(l3sLen, 0) * l3sCount;

  const l3lCount =
    barCount(Math.max(l3sLen, 0), form.stepL3LSpace) * l3Factor;
  const l3lLen = form.stepWidth - 2 * form.stepNoseCover + form.stepL3LHook;
  const l3lTotalM = Math.max(l3lLen, 0) * l3lCount;

  lines.push(
    {
      key: "step_concrete",
      label: "คอนกรีตขั้นบันได",
      matId: form.stepConcreteMatId,
      labId: form.stepConcreteLabId,
      qty: stepConcrete,
      unit: "ลบ.ม.",
    },
    {
      key: "step_form",
      label: "ไม้แบบท้องขั้น",
      matId: form.stepFormMatId,
      labId: form.stepFormLabId,
      qty: stepForm,
      unit: "ตร.ม.",
    },
    {
      key: "step_batten",
      label: "ไม้คร่าวขั้น",
      matId: form.stepBattenMatId,
      qty: stepBatten,
      unit: "หน่วย",
    },
    {
      key: "step_nose",
      label: "เหล็กจมูกบันได",
      matId: form.stepNoseMatId,
      labId: form.stepRebarLabId,
      qty: noseTotalM,
      unit: "ม.",
      note: `${noseCount} ท่อน × ${noseLen.toFixed(2)} ม.`,
    },
    {
      key: "step_riser_bar",
      label: "เหล็กลูกขั้น",
      matId: form.stepRiserBarMatId,
      labId: form.stepRebarLabId,
      qty: riserBarTotalM,
      unit: "ม.",
      note: `${riserBarCount} ท่อน × ${riserBarLen.toFixed(2)} ม.`,
    },
    {
      key: "step_l3s",
      label: "เหล็ก L3 ทางสั้น",
      matId: form.stepL3SMatId,
      labId: form.stepRebarLabId,
      qty: l3sTotalM,
      unit: "ม.",
      note: `${l3sCount} ท่อน × ${l3sLen.toFixed(2)} ม.`,
    },
    {
      key: "step_l3l",
      label: "เหล็ก L3 ทางยาว",
      matId: form.stepL3LMatId,
      labId: form.stepRebarLabId,
      qty: l3lTotalM,
      unit: "ม.",
      note: `${l3lCount} ท่อน × ${l3lLen.toFixed(2)} ม.`,
    }
  );

  // ---------- ท้องบันได ----------
  const softLengthAuto =
    Math.sqrt(form.stepGoing ** 2 + form.stepRiser ** 2) * form.stepQty;
  const softArea = form.softWidth * softLengthAuto * form.softQty;
  const softConcrete =
    form.softWidth * softLengthAuto * form.softThick * form.softQty;
  const softForm = softArea;
  const softProp = softArea * form.softPropRate;

  const softBarLCount =
    barCount(form.softWidth, form.softBarLSpace) * form.softQty;
  const softBarLLen =
    form.softBarLStb +
    form.landLength +
    softLengthAuto -
    2 * form.softBarLCover +
    form.softBarLHook;
  const softBarLTotalM = Math.max(softBarLLen, 0) * softBarLCount;

  const softBarWCount =
    barCount(Math.max(softBarLLen, 0), form.softBarWSpace) * form.softQty;
  const softBarWLen =
    form.softWidth - 2 * form.softBarWCover + form.softBarWHook;
  const softBarWTotalM = Math.max(softBarWLen, 0) * softBarWCount;

  lines.push(
    {
      key: "soft_concrete",
      label: "คอนกรีตท้องบันได",
      matId: form.softConcreteMatId,
      labId: form.softConcreteLabId,
      qty: softConcrete,
      unit: "ลบ.ม.",
    },
    {
      key: "soft_form",
      label: "ไม้แบบท้องท้องบันได",
      matId: form.softFormMatId,
      labId: form.softFormLabId,
      qty: softForm,
      unit: "ตร.ม.",
    },
    {
      key: "soft_prop",
      label: "ไม้ค้ำยันท้องบันได",
      matId: form.softPropMatId,
      qty: softProp,
      unit: "ท่อน",
    },
    {
      key: "soft_bar_w",
      label: "เหล็กด้านกว้างท้อง",
      matId: form.softBarWMatId,
      labId: form.softRebarLabId,
      qty: softBarWTotalM,
      unit: "ม.",
      note: `${softBarWCount} ท่อน × ${softBarWLen.toFixed(2)} ม.`,
    },
    {
      key: "soft_bar_l",
      label: "เหล็กด้านยาวท้อง",
      matId: form.softBarLMatId,
      labId: form.softRebarLabId,
      qty: softBarLTotalM,
      unit: "ม.",
      note: `${softBarLCount} ท่อน × ${softBarLLen.toFixed(2)} ม.`,
    }
  );

  return {
    land: {
      concrete: landConcrete,
      form: landForm,
      prop: landProp,
      barW: {
        count: landBarWCount,
        len: landBarWLen,
        totalM: landBarWTotalM,
      },
      barL: {
        count: landBarLCount,
        len: landBarLLen,
        totalM: landBarLTotalM,
      },
    },
    step: {
      concrete: stepConcrete,
      form: stepForm,
      batten: stepBatten,
      nose: { count: noseCount, len: noseLen, totalM: noseTotalM },
      riserBar: {
        count: riserBarCount,
        len: riserBarLen,
        totalM: riserBarTotalM,
      },
      l3s: { count: l3sCount, len: l3sLen, totalM: l3sTotalM },
      l3l: { count: l3lCount, len: l3lLen, totalM: l3lTotalM },
    },
    soft: {
      lengthAuto: softLengthAuto,
      concrete: softConcrete,
      form: softForm,
      prop: softProp,
      barW: {
        count: softBarWCount,
        len: softBarWLen,
        totalM: softBarWTotalM,
      },
      barL: {
        count: softBarLCount,
        len: softBarLLen,
        totalM: softBarLTotalM,
      },
    },
    lines: lines.filter((l) => l.qty > 0),
  };
}