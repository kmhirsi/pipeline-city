// What may drive the cores of a machine in place of `CoreStepper`: the pacer of a machine that is out of view (features/cpu/sim/pace).

/** What may take the CPU cycles over from the engines. */
export interface Driver {
  /** Before each cycle: true when the driver has done it. */
  takes: () => boolean;
  /** After each cycle that the engines did. */
  passed: () => void;
}
