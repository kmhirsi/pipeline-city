/** A number of jacks that no cable is in yet, on the router or on a switch (`cabling.ts`). */
export class Free {
  constructor(private left: number) {}
  take(): boolean {
    return this.left > 0 && this.left-- > 0;
  }
  get rest(): number {
    return this.left;
  }
}
