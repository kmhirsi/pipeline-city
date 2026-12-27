// The laptop on the desk (docs/3D_STYLE.md "The laptop"): a thin 14 inch machine of our own at its real size, its lid open, its charger's cord to the
// desk's grommet. Five meshes: the body, the print, the picture, the glass over it, and its shade on the desk.
import { Group } from 'three';
import type { OrbitView } from '@/core/render/three/camera';
import { mergeWithin } from '@/core/render/three/merge';
import { tag } from '@/core/render/three/pick';
import { AO_REACH, laptopBody } from './body';
import { chargerCord } from './cord';
import { LAPTOP_ID, atScreen } from './plan';
import type * as planTypes from './plan';
import { laptopPrint } from './print';
import { LaptopScreen } from './screen';
import type * as screenTypes from './screen';
import { panel, shade } from './sheets';

export class Laptop {
  readonly root = new Group();
  private readonly screen = new LaptopScreen();

  /** `grommet`: the hole in the desk's top that the charger's cord goes down. */
  constructor(
    readonly spot: planTypes.LaptopSpot,
    grommet: { x: number; z: number },
  ) {
    const { root } = this,
      machine = tag(new Group(), LAPTOP_ID),
      print = laptopPrint();
    root.name = 'laptop';
    root.position.set(spot.x, -spot.deskY, spot.z);
    root.rotation.y = spot.yaw;
    // (its baked occlusion: the keys' gaps, the lid's foot, the belly over the desk; `vertexao.ts`)
    machine.userData['ao'] = AO_REACH;
    machine.add(...laptopBody(), ...chargerCord(spot, grommet));
    mergeWithin(machine, { pbr: true });
    machine.add(panel(this.screen.map));
    if (print) {
      machine.add(print);
    }
    // (the shade is no part of the machine: the hover's outline would go round its sheet)
    root.add(shade(), machine);
  }

  /** The home screen with this shop's figures while one of the views looks at the laptop from near, else the quiet picture. True: the picture changed. */
  look(views: readonly OrbitView[], shop: screenTypes.Shop): boolean {
    return views.some((v) => atScreen(this.spot, v)) ? this.screen.show('home', shop) : this.screen.show('idle');
  }
}
