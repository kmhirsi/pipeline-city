// What a network card's port is, in words, by its kind and its standard (nicdescParts.ts).

/** What the PHY does for each kind of port. */
export const PHY_BODY = {
  qsfp: 'Each of the four lanes has a front end, an equaliser that makes up for the loss in the wire, and a coding stage. A lane carries data one way only, so there is no echo to cancel.',
  sfp: 'The port has one lane out and one lane in. Each has a front end, an equaliser that makes up for the loss in the wire, and a coding stage. A lane carries data one way only, so there is no echo to cancel.',
  rj45: 'Each pair has a front end, a signal processor that cancels echo and noise, and a coding stage.',
};

/** A cage by its standard: its name, and its lanes (the line rate carries the 64b/66b code, so it is a little over the speed). */
export const CAGES: Record<string, { name: string; lanes: string }> = {
  '10GBASE-CR': { name: 'SFP+', lanes: '1 lane of 10.3125 Gbit/s' },
  '25GBASE-CR': { name: 'SFP28', lanes: '1 lane of 25.78125 Gbit/s' },
  '40GBASE-CR4': { name: 'QSFP+', lanes: '4 lanes of 10.3125 Gbit/s' },
  '100GBASE-CR4': { name: 'QSFP28', lanes: '4 lanes of 25.78125 Gbit/s' },
};
