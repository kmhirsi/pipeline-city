/* oxlint-disable import/max-dependencies -- the room's parts are made where each kind has its module */
// The room's parts: every mesh, light and setting the room keeps, which its builders fill (`buildRoom`) and its frame sets (`frameRoom`).
// `Room3D` is this with its public methods.
import { Group, PointLight, RectAreaLight, SpotLight } from 'three';
import { HOME } from '@/core/render/three/stand';
import { roomGeo } from '../../shell/room';
import { downlight, sconce } from '../furniture/lamps';
import { shelfStrips } from '../furniture/strips';
import { pictureLight } from '../furniture/walls';
import { LANTERN, NEON_WASH, kelvin } from '../palette';
import { rackStates } from '../backwall/backwall';
import { PICTURE, RACK_LAMP, along } from '../backwall/plan';
import { chooseLights } from '../roomlights';
import { DESK_D } from '../roomplan';
import { ShadeSheets } from '../shade/sheets';
import { KEY_DECAY, PRINT } from './consts';
import type {
  Bake,
  BoxEnv,
  Carry,
  CityDetail,
  Cup,
  Flight,
  IspWall,
  JackLamps,
  KeyHeap,
  KeyInHand,
  KeySnap,
  Lamp,
  Lantern,
  Laptop,
  LightGrid,
  LightmapMix,
  LinkLevels,
  Material,
  Mesh,
  MeshStandardMaterial,
  Monitor,
  Object3D,
  OutsideView,
  RoomEnv,
  RoomGeo,
  Screen,
  Stand,
} from './types';

/** A step of `Room3D.make`: what comes next, and how far along the build is (0 to 1). */
export interface RoomStep {
  label: string;
  share: number;
}

export interface RoomFrame {
  hour: number;
  screen: Screen;
  /** The tier of the router on its spot (1 to 4), or 0 for none. */
  router: number;
  /** The ISP plan's tier (0 to 5). */
  isp: number;
  /** The game's clock (s), and the background's (the city, the cup's steam), which a fast game does not speed up. Missing: the game's. */
  t: number;
  air?: number;
  /** How much of their light the lamps give (`app/menu/lamps.ts`). Missing: all. */
  lamps?: number;
  /** The game's tick (null: no game): a load or a new game shows as a step back or a long step on, and nothing in the room moves for it (`arrive.ts`). */
  tick?: number | null;
  /** The lights of the router's jacks, from the link's frames (`network/render/jackleds.ts`): the first LAN jack, which the PC's lead goes into, and the WAN jack. All out when missing. */
  net?: LinkLevels | undefined;
}

/** The room's parts (`Room3D`'s fields): the builders and the frame read and set them, so they are not private. */
export class RoomParts {
  readonly root = new Group();
  readonly geo: RoomGeo;
  keys = new Group();
  /** The mouse: its stand-in shell hides once the model loads, so the palette merge leaves it alone. */
  mouse!: Group;
  sun = new SpotLight(0xff_f0_d8, 0, 0, 0.17, 0.35, 0);
  /** The sky's light through the window: a wide soft spot out behind it, so the wall's shadow lets it in by the opening only. */
  key = new SpotLight(0xd4_e2_ff, 0, 0, 1.05, 0.9, KEY_DECAY);
  /** The window's light at the desk from the sky and from the lit city, and the sun's that comes in (the bake's levels: `mixLight`). */
  skyK = 0;
  cityK = 0;
  sunK = 0;
  hour = 12;
  /** The baked bounce once its files are in, and the light it was last summed for. */
  lightmap: LightmapMix | null = null;
  /** The bake's light grid, for what stands anywhere in the room (`gridLit`), and the shade of what stands there. */
  grid: LightGrid | null = null;
  readonly sheets = new ShadeSheets();
  bake: Bake | null = null;
  mixKey = '';
  gone = false;
  lampLight = new SpotLight(kelvin(3000), 0, 0, 0.6, 0.7, 2);
  bedLight = new PointLight(LANTERN, 0, 0, 2);
  /** The screen's glow on the keyboard and the desk: an area light on its face, lighting only what is in front of it. */
  screenLight = new RectAreaLight(0xa8_cf_ff, 0, 1, 1);
  outside!: OutsideView;
  /** The detail of the city in the window (`setCityDetail`). */
  cityDetail: CityDetail = 'high';
  window!: Group;
  sunKey = -1;
  keysKey = '';
  lamp!: Lamp;
  monitor!: Monitor;
  /** The laptop at the desk's west end; null until the desk is laid (`setDesk`). */
  laptop: Laptop | null = null;
  routerBody!: Group;
  routerTier = 0;
  /** The router's shell, which the zoom fades away to show the board inside it (`setRouterShell`), how much of it is left, and the shell's meshes that cast a shadow while it is whole. */
  routerShell: Group | null = null;
  routerAlpha = 1;
  shellCasters: Object3D[] = [];
  /** The shell's lit materials and how bright each is whole: a light dims with its shell (an emissive light does not follow the opacity far: it would float, bright, over a clear shell). */
  shellGlows: { m: MeshStandardMaterial; i: number }[] = [];
  /** How bright the router's row of lights is, of its full light (`setRouterStatus`). */
  routerStatus = 1;
  /** The lights of the router's two jacks that carry a cable: the first LAN jack (the PC's lead) and the WAN jack (the ISP's). Built with the router, lit by `frame`. */
  routerLamps: { lan: JackLamps | null; wan: JackLamps | null } | null = null;
  /** The ISP's port under the desk, with its label, its lights and its lead to the router (`buildPlates`). */
  isp!: IspWall;
  routerBuild!: (tier: number) => void;
  routerSpot!: Mesh;
  cup!: Cup;
  shade!: MeshStandardMaterial;
  bulbGlow!: MeshStandardMaterial;
  /** The tall paper lantern by the bookcase, and its bulb's light (it comes on at dusk). */
  floorLamp!: Lantern;
  floorLight = new PointLight(LANTERN, 0, 0, 2);
  /** The warm strips under the bookcase's boards and the east shelf (`shelfStrips`): their lines and their lights. */
  strips = shelfStrips();
  /** The picture light over the print and the sconce by the door (they come on as night falls). */
  picture = pictureLight(PRINT, 0);
  /**
   * The lamp high on the back wall, the picture light's fixture: over the picture there, and later over the full rack. Its light is never live: the bake
   * holds all of it (`lightGroups`, `whole`), as it lights still things alone.
   */
  wallLamp = pictureLight({ ...PICTURE, x: along(PICTURE.x, PICTURE.w) }, 0);
  /** The rack's lamp in the ceiling, of the same group: the racks take its light in their own materials (`backwall/lamplit.ts`). */
  rackLamp = downlight(RACK_LAMP);
  /** What comes and goes with the server racks (`setRacks`), and which of it shows. */
  readonly racks = rackStates();
  sconce = sconce();
  /** The downlight in the ceiling, aimed at the desk and the case: an overhead cozy light (`DOWNLIGHT_LM` from dusk, half of it by day). */
  downlight = downlight();
  /** The bed's LED strips, and the area lights they stand for (the floor round the bed, the wall over the headboard). */
  ledGlow!: MeshStandardMaterial;
  ledUnder!: RectAreaLight;
  ledHalo!: RectAreaLight;
  /** The LED strip under the desk's front edge, the same light. */
  deskLed = new RectAreaLight(NEON_WASH, 0, 1, 1);
  /** The room's materials that take the environment's reflections: the studio's, dimmed at night, until the probe has the room's own. */
  envs!: RoomEnv;
  /** What a Low merge tells the reflections' register of a palette material (the register exists once the room is built). */
  readonly envTwin = (src: Material, copy: Material): void => {
    (this.envs as RoomEnv | undefined)?.twin(src, copy);
  };
  probe = false;
  /** The room's box for the probe's reflections (boxenv.ts): on once the probe holds the room. */
  box!: BoxEnv;
  /** Where the room's probe sees from (world): over the desk's front, in the room's middle height. */
  readonly probeAt: [number, number, number];
  /**
   * Resolves once the bake's lightmap is on the meshes (or there is none): it changes their programs, so they are linked after it
   * (`docs/render/load.md`). The bake's files load once a page. Set when the room is built (`assemble`).
   */
  ready!: Promise<void>;
  /** What the room's light depends on, coarsely: a new value asks for a new capture of the probe. */
  lightKey = '';
  /** The graphics settings' shadow level and choice of lights, as last set. */
  shadowLevel = 3;
  choice = chooseLights(0, true);
  /** The shadow scan's turn: the next light to ask, and when one last asked (`redrawShadows`). */
  shadowTurn = 0;
  shadowAt = 0;

  /** The keys that have been in the queue (a key not in it is new mail), and the letters still on their way: a new key's letter drifts in and the key drops onto the heap; a finished key flies back out the way it came (`flight.ts`). */
  known: Set<number> | null = null;
  flights: Flight[] = [];
  /** The keys carried between the heap and the USB port (`carry.ts`), and the game's clock at the last step of the keys in the air (s). */
  carries: Carry[] = [];
  /** Where the PC whose port the keys go into stands (`toPort`). */
  port: Readonly<Stand> = HOME;
  /** The key the player holds with the pointer (`keyhand.ts`). */
  hand: KeyInHand | null = null;
  mailAt: number | null = null;
  /** The loose keys on the desk (`heap.ts`), each queued key's slot in it, and the queue and plugged key as last set. */
  heap: KeyHeap | null = null;
  slotOf = new Map<number, number>();
  held: { tray: readonly KeySnap[]; plugged: { id: number } | null } = { tray: [], plugged: null };

  constructor() {
    const g = roomGeo();
    this.geo = g;
    this.probeAt = [(g.desk.x0 + g.desk.x1) / 2, -g.ys + 3500, DESK_D + 5000];
  }
}
