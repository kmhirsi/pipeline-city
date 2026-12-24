// The town's brands, all made up (no real name or mark): each one's word, its trade in small print, its letters (`signatlas.ts`), its mark
// (a plain shape) and its two paints. A brand keeps its paints on every board, so the eye knows it across the town.

/** A brand: its word (6 letters at most: a blade stacks them), its small print, its font and its mark (`signatlas.ts`), its field and its ink (sRGB hex). */
export interface Brand {
  name: string;
  tag: string;
  font: number;
  mark: number;
  field: number;
  ink: number;
}

const WHITE = 0xf4_f6_f8,
  BLACK = 0x0b_0d_12,
  BLUE = 0x12_43_e6,
  RED = 0xd8_1e_2c;

/** The brands, in the atlas's order (twenty-four, the atlas's room). The later ones have dark fields: a town's signs are not all loud. */
export const BRANDS: readonly Brand[] = [
  { name: 'ORBEL', tag: 'AIRWAYS', font: 0, mark: 0, field: BLUE, ink: WHITE },
  { name: 'HALDEN', tag: 'TRUST BANK', font: 1, mark: 1, field: RED, ink: WHITE },
  { name: 'TALLO', tag: 'OUTFITTERS', font: 5, mark: 2, field: WHITE, ink: RED },
  { name: 'VESSA', tag: 'COFFEE ROASTERS', font: 2, mark: 5, field: 0xff_a5_1e, ink: 0x14_10_0c },
  { name: 'NIMBA', tag: 'MOBILE', font: 3, mark: 4, field: 0x00_a7_a0, ink: WHITE },
  { name: 'ZENTO', tag: 'MOTORS', font: 4, mark: 3, field: BLACK, ink: WHITE },
  { name: 'KUVO', tag: 'FRESH MARKET', font: 0, mark: 6, field: 0x13_a0_4a, ink: WHITE },
  { name: 'LUMARO', tag: 'INSURANCE', font: 3, mark: 7, field: WHITE, ink: BLUE },
  { name: 'PELTA', tag: 'RADIO 98', font: 5, mark: 0, field: 0xd6_24_9f, ink: WHITE },
  { name: 'ARDIS', tag: 'HOTELS', font: 2, mark: 3, field: 0x0a_1e_5e, ink: 0xff_c2_4a },
  { name: 'BRASK', tag: 'TOOL CO.', font: 1, mark: 2, field: 0xf2_6a_1b, ink: WHITE },
  { name: 'OSTRA', tag: 'CRUISE LINES', font: 4, mark: 5, field: 0x2e_c4_ff, ink: 0x08_12_2e },
  { name: 'TINDRA', tag: 'THEATRE', font: 2, mark: 1, field: BLACK, ink: 0xff_3b_5c },
  { name: 'FENNO', tag: 'CAB CO.', font: 0, mark: 7, field: 0xff_d4_00, ink: 0x10_10_10 },
  { name: 'HEXIL', tag: 'SYSTEMS', font: 3, mark: 6, field: 0x5b_2b_e0, ink: WHITE },
  { name: 'QUAY 9', tag: 'GALLERY', font: 4, mark: 4, field: WHITE, ink: BLACK },
  { name: 'MORVI', tag: 'PICTURES', font: 1, mark: 5, field: BLACK, ink: 0xff_c2_4a },
  { name: 'SOLVA', tag: 'ENERGY', font: 3, mark: 0, field: 0x0c_5a_3a, ink: 0xd8_ff_6a },
  { name: 'DAXA', tag: 'FREIGHT', font: 0, mark: 4, field: 0x1c_22_2c, ink: 0xff_7a_2a },
  { name: 'RUNDLE', tag: 'AND SONS', font: 2, mark: 6, field: 0x5a_12_1c, ink: 0xf2_e2_c0 },
  { name: 'IVORA', tag: 'JEWELLERS', font: 4, mark: 3, field: 0x10_14_1c, ink: 0xe8_d8_b0 },
  { name: 'KESTO', tag: 'SPORT', font: 5, mark: 2, field: 0x0e_2a_6e, ink: 0x6a_e6_ff },
  { name: 'BALMO', tag: 'PIZZA', font: 1, mark: 7, field: 0x0b_3a_2a, ink: WHITE },
  { name: 'NORDA', tag: 'LAGER', font: 0, mark: 1, field: 0x14_2a_4a, ink: 0xff_d4_00 },
];
