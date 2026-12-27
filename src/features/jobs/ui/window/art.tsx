// The pictures of the Jobs window: the kinds of work and the steps of a job's way, as line drawings on the 16 px grid of the icons.
import type { JSX } from 'preact';
import { nameOf } from './names';

const ART = {
  web: [
    'M8 14.4a6.4 6.4 0 1 0 0-12.8 6.4 6.4 0 0 0 0 12.8z',
    'M1.8 8h12.4',
    'M8 1.6c-2.6 2.2-2.6 10.6 0 12.8M8 1.6c2.6 2.2 2.6 10.6 0 12.8',
  ],
  search: ['M7 2.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6z', 'M10.6 10.6 14 14'],
  maths: ['M12.4 4.4V2.6H3.6L8.6 8l-5 5.4h8.8v-1.8'],
  data: [
    'M8 1.8c3.2 0 5.4.8 5.4 2s-2.2 2-5.4 2-5.4-.8-5.4-2 2.2-2 5.4-2z',
    'M2.6 3.8v8.4c0 1.2 2.2 2 5.4 2s5.4-.8 5.4-2V3.8',
    'M2.6 8c0 1.2 2.2 2 5.4 2s5.4-.8 5.4-2',
  ],
  text: ['M3 2h10v12H3z', 'M5.6 5.2h4.8M5.6 8h4.8M5.6 10.8h2.6'],
  copy: ['M5.4 5.4h8.2v8.2H5.4z', 'M3.8 10.6H2.4V2.4h8.2v1.4'],
  image: ['M2 3h12v10H2z', 'M2.4 11.6 6 8l2.6 2.6 1.8-1.8 3.2 3', 'M10.6 5.8h.01'],
  net: ['M3 11.2a2 2 0 1 0 .01 0zM13 11.2a2 2 0 1 0 .01 0zM8 1.8a2 2 0 1 0 .01 0z', 'M7 5.6 4 11M9 5.6l3 5.4M5 13.2h6'],
  lock: ['M3.8 7.2h8.4v6.6H3.8z', 'M5.6 7.2V5.2a2.4 2.4 0 0 1 4.8 0v2'],
  files: ['M2.2 4h4l1.5 1.7h6.1v7.1H2.2z'],
  door: ['M3.8 14V2h8.4v12', 'M1.8 14h12.4', 'M9.6 8.2h.01'],
  line: ['M2 5.4h3.2v5.2H2zM6.4 5.4h3.2v5.2H6.4zM10.8 5.4H14v5.2h-3.2z', 'M2 13.4h12'],
  cpu: ['M4.5 4.5h7v7h-7z', 'M6.5 4.5v-2M9.5 4.5v-2M6.5 11.5v2M9.5 11.5v2M4.5 6.5h-2M4.5 9.5h-2M11.5 6.5h2M11.5 9.5h2'],
  paid: ['M8 1.8v12.4', 'M10.9 4.8H6.6a2 2 0 0 0 0 4h2.8a2 2 0 0 1 0 4H5.1'],
} as const;
export type ArtName = keyof typeof ART;

/** The kinds that each picture stands for (the almanac's ids); a kind that is not here is maths. */
const KINDS: Partial<Record<ArtName, string>> = {
  web: 'page api dns',
  search: 'search scan',
  data: 'db chase hashtab sort',
  text: 'log checksum reverse crc form',
  copy: 'stream transpose upload',
  image: 'image video blur3 thresh sphere mandel',
  net: 'perceptron deep npu',
  lock: 'secure verify measure encrypt vault rotate attest trust',
  files: 'cloud.archive cloud.hot',
};
const ART_OF = new Map(
  Object.entries(KINDS).flatMap(([art, kinds]) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the keys of the table are names of pictures
    kinds.split(' ').map((kind): [string, ArtName] => [kind, art as ArtName]),
  ),
);

const artOf = (kind: string): ArtName => ART_OF.get(kind) ?? 'maths';

export function Art({ name }: { name: ArtName }): JSX.Element {
  return (
    <svg
      class="jw-art"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {ART[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** The picture of a kind of job. */
export const KindArt = ({ kind }: { kind: string }): JSX.Element => <Art name={artOf(kind)} />;

/** A job as a small tile with the picture of its kind. */
export function Token({ kind }: { kind: string }): JSX.Element {
  return (
    <span class="jw-token" title={nameOf(kind)}>
      <KindArt kind={kind} />
    </span>
  );
}
