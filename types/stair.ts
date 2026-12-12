/** ค่าที่เก็บในฟอร์ม / DB */
export type StairFormValues = {
  id?: string;
  name: string;
  floorLabel: string;

  // ชานพัก
  landWidth: number;
  landLength: number;
  landThick: number;
  landQty: number;
  landConcreteMatId: string;
  landConcreteLabId: string;
  landFormMatId: string;
  landFormLabId: string;
  landPropMatId: string;
  landPropRate: number;
  landBarWMatId: string;
  landBarWSpace: number;
  landBarWCover: number;
  landBarWHook: number;
  landBarLMatId: string;
  landBarLSpace: number;
  landBarLCover: number;
  landBarLHook: number;
  landBarLL2: number;
  landRebarLabId: string;

    // preview / override ความยาวเหล็กชานพัก
  landBarWLenAuto: boolean;
  landBarWBarLen: number;
  landBarLLenAuto: boolean;
  landBarLBarLen: number;

  // ขั้น
  stepWidth: number;
  stepGoing: number;
  stepRiser: number;
  stepQty: number;
  stepConcreteMatId: string;
  stepConcreteLabId: string;
  stepFormMatId: string;
  stepFormLabId: string;
  stepBattenMatId: string;
  stepBattenRate: number;
  stepNoseMatId: string;
  stepNosePoints: 1 | 2;
  stepNoseCover: number;
  stepNoseHook: number;
  stepRiserBarMatId: string;
  stepRiserBarSpace: number;
  stepRiserBarHook: number;
  stepL3SMatId: string;
  stepL3SSpace: number;
  stepL3SLength: number;
  stepL3SHook: number;
  stepL3SStb: number;
  stepL3SCover: number;
  stepL3AllFlights: boolean;
  stepL3LMatId: string;
  stepL3LSpace: number;
  stepL3LHook: number;
  stepRebarLabId: string;
    stepNoseLenAuto: boolean;
  stepNoseBarLen: number;
  stepRiserLenAuto: boolean;
  stepRiserBarLen: number;
  stepL3SLenAuto: boolean;
  stepL3SBarLen: number;
  stepL3LLenAuto: boolean;
  stepL3LBarLen: number;

  // ท้อง
  softWidth: number;
  softThick: number;
  softQty: number;
  softConcreteMatId: string;
  softConcreteLabId: string;
  softFormMatId: string;
  softFormLabId: string;
  softPropMatId: string;
  softPropRate: number;
  softBarWMatId: string;
  softBarWSpace: number;
  softBarWCover: number;
  softBarWHook: number;
  softBarLMatId: string;
  softBarLSpace: number;
  softBarLCover: number;
  softBarLHook: number;
  softBarLStb: number;
  softRebarLabId: string;
    softBarWLenAuto: boolean;
  softBarWBarLen: number;
  softBarLLenAuto: boolean;
  softBarLBarLen: number;
};

export type StairMaterialLine = {
  key: string;
  label: string;
  matId?: string;
  labId?: string;
  qty: number;
  unit: string;
  note?: string;
};

export type StairBarDetail = {
  count: number;
  len: number;
  totalM: number;
};

export type StairCalcResult = {
  land: {
    concrete: number;
    form: number;
    prop: number;
    barW: StairBarDetail;
    barL: StairBarDetail;
  };
  step: {
    concrete: number;
    form: number;
    batten: number;
    nose: StairBarDetail;
    riserBar: StairBarDetail;
    l3s: StairBarDetail;
    l3l: StairBarDetail;
  };
  soft: {
    lengthAuto: number;
    concrete: number;
    form: number;
    prop: number;
    barW: StairBarDetail;
    barL: StairBarDetail;
  };
  lines: StairMaterialLine[];
};

export type MasterItem = {
  id: string;
  name: string;
  unit?: string | null;
  unit_weight?: number | null;
  category?: string | null;
};

export type MasterLabor = {
  id: string;
  name: string;
  unit?: string | null;
  category?: string | null;
};

export type StairSavedRow = {
  id: string;
  name: string | null;
  floor_label: string | null;
  updated_at: string;
};