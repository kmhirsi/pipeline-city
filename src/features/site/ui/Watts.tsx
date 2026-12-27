import type { JSX } from 'preact';

/** A number of watts as a value: the unit is small and close to it. */
export const Watts = ({ w }: { w: number }): JSX.Element => (
  <b class="rp-w">
    {Math.round(w).toLocaleString('en-US')}
    <small>W</small>
  </b>
);
