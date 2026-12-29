// What the clients of single jobs expect, beside what the player's machines do (expect.ts).
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/protocol';
import { expectRows } from './expect';

export function ExpectTable({ s }: { s: Snapshot }): JSX.Element | null {
  const rows = expectRows(s);
  return rows.length === 0 ? null : (
    <section class="cx-part" aria-label="What other clients expect">
      <h3>
        What other clients expect <small>Your last 20 jobs of each type</small>
      </h3>
      <table class="cx-expect">
        <thead>
          <tr>
            <th>Type</th>
            <th>Late after</th>
            <th>You take</th>
            <th>On time</th>
            <th>When late</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.type}>
              <th>{r.name}</th>
              <td>{r.late}</td>
              <td class={`cx-t ${r.tone}`}>{r.takes}</td>
              <td class={`cx-t ${r.tone}`}>{r.onTime}</td>
              <td>{r.cost}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
