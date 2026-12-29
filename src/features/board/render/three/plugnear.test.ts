// The cable a point on the screen means (`PlugFinder`), the one rule for the game's machine view and Build my PC's stage.
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, OrthographicCamera } from 'three';
import { PANEL_IDS } from './casetray3d';
import { onPlug, PlugFinder } from './plugnear';
import type * as plugnearTypes from './plugnear';

/** The screen is 200 by 200 px over a view 2 units wide, so a unit is 100 px and (0, 0) is its middle. */
const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
camera.position.z = 5;
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }) };

const box = (): Mesh => new Mesh(new BoxGeometry(0.01, 0.01, 0.01), new MeshBasicMaterial());

/** A loose cable whose plug lies at `x`, its sleeve far off. */
function looseAt(x: number): Group {
  const g = new Group(),
    plug = box(),
    sleeve = box();
  plug.userData['plug'] = true;
  plug.position.x = x;
  sleeve.position.x = -0.9;
  g.add(sleeve, plug);
  return g;
}

interface Setup {
  open?: boolean;
  doorT?: number | null;
  hidden?: string[];
  /** How far the plugs come out, up on the screen (1: 100 px). */
  engage?: number;
  cables: (plugnearTypes.PlugView['cables'][number] & { x: number })[];
}

function view({ open = true, doorT = 1, hidden = [], engage = 0.2, cables }: Setup): plugnearTypes.PlugView {
  const at = (id: string): number => cables.find((c) => c.id === id)?.x ?? 0;
  return {
    machine: {
      rig: (id) => ({ seat: { at: [at(id), 0, 0], axis: [0, 1, 0] }, engage }),
      cableGroup: (id) => looseAt(at(id)),
      isHeldBack: (id) => hidden.includes(id),
      doorOpen: open,
      doorT,
    },
    cables,
    camera,
    canvas,
    key: '',
  };
}

/** The cable meant at `x` px on the middle line, with the ray's id `top`. */
const meant = (v: plugnearTypes.PlugView, x: number, top: string | null = null): string | null =>
  new PlugFinder().cableAt(v, { x, y: 100 }, top);

describe('the cable a point means', () => {
  it('takes a plug within 24 px over the bare board, and a seated one within 12 px over a part', () => {
    const loose = view({ cables: [{ id: 'cpu', connected: false, x: 0 }] }),
      seated = view({ cables: [{ id: 'cpu', connected: true, x: 0 }] });
    for (const v of [loose, seated]) {
      expect([meant(v, 123), meant(v, 126)]).toStrictEqual(['cpu', null]);
      expect([meant(v, 123, 'board'), meant(v, 126, 'board')]).toStrictEqual(['cpu', null]);
    }
    expect([meant(loose, 123, 'dimm0'), meant(loose, 126, 'dimm0')]).toStrictEqual(['cpu', null]);
    expect([meant(seated, 111, 'dimm0'), meant(seated, 114, 'dimm0')]).toStrictEqual(['cpu', null]);
  });

  it('takes the nearest plug, also when the ray meets the cable beside it', () => {
    const v = view({
      cables: [
        { id: 'cpufan', connected: true, x: 0 },
        { id: 'sysfan', connected: true, x: 0.11 },
      ],
    });
    expect(meant(v, 109, 'cable.cpufan')).toBe('sysfan');
    expect([meant(v, 90), meant(v, 120)]).toStrictEqual(['cpufan', 'sysfan']);
    expect(meant(v, 160, 'cable.cpufan')).toBe('cpufan');
  });

  it('takes the cable seated in a socket for its socket', () => {
    const v = view({ cables: [{ id: 'cpu', connected: true, x: 0 }] }),
      out = view({ cables: [{ id: 'cpu', connected: false, x: 0 }] });
    expect(meant(v, 180, 'cpw')).toBe('cpu');
    expect(meant(out, 180, 'cpw')).toBeNull();
  });

  it('reaches only the cords outside the case while the side panel is shut', () => {
    const cables: Setup['cables'] = [
      { id: 'atx', connected: true, x: 0 },
      { id: 'lan', connected: true, x: 0.5 },
    ];
    const shut = view({ open: false, doorT: 0, cables });
    expect([meant(shut, 100), meant(shut, 100, 'cable.atx'), meant(shut, 150)]).toStrictEqual([null, null, 'lan']);
    // (a case with no panel hides nothing)
    expect(meant(view({ open: false, doorT: null, cables }), 100)).toBe('atx');
  });

  it('leaves out a cable the hand holds back and the case’s own leads', () => {
    const v = view({ hidden: ['atx'], cables: [{ id: 'atx', connected: true, x: 0 }] });
    expect(meant(v, 100)).toBeNull();
    expect(meant({ ...v, machine: null }, 100, 'cable.atx')).toBeNull();
    expect(meant(v, 100, `cable.${PANEL_IDS[0]}`)).toBeNull();
  });
});

const pulls = (v: plugnearTypes.PlugView, [x, y]: [number, number], top: string | null = 'cable.atx'): boolean =>
  onPlug(v, 'atx', { p: { x, y }, top });

describe('a drag from a seated plug', () => {
  const atx: Setup['cables'] = [{ id: 'atx', connected: true, x: 0 }];

  it('pulls it on the plug itself, from its socket to its end, and not beside it', () => {
    const v = view({ cables: atx });
    expect([pulls(v, [100, 100]), pulls(v, [108, 85]), pulls(v, [100, 72])]).toStrictEqual([true, true, true]);
    expect([pulls(v, [118, 90]), pulls(v, [100, 60]), pulls(v, [100, 118])]).toStrictEqual([false, false, false]);
  });

  it('pulls nothing through a part in front of it, over its socket it does', () => {
    const v = view({ cables: atx });
    expect([pulls(v, [100, 95], 'dimm0'), pulls(v, [100, 95], 'atx'), pulls(v, [100, 95], 'board')]).toStrictEqual([
      false,
      true,
      true,
    ]);
  });

  it('pulls nothing from far away, where the plug is a speck', () => {
    expect(pulls(view({ cables: atx, engage: 0.05 }), [100, 100])).toBe(false);
  });
});
