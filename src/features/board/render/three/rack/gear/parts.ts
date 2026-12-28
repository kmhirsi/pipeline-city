// What the rack's gear is built of: the parts that the PC, its cards, its cables and the router have already (docs/render/rack.md "The gear"). A file of the gear
// takes them from here; what this folder models itself is only what the game did not have.
export { softBox, SEG, drum, place, extrude, rod } from '@/core/render/three/geometry';
export { mat } from '@/core/render/three/materials';
export { housingMat, insulatorMat, pvcMat } from '@/core/render/three/cordmats';
export { decal, perforated, perforatedFlatRun, screws, shapeOf, slab, tex, thumbscrews } from '../../casekit3d';
export { badgeTex, debossMat } from '../../casekit/maps';
export { decalTop } from '../../casekit/slabs';
export { fanPart } from '../../fans3d';
export { crystal, inductor, passiveRow, passives, pkg } from '../../pcbkit3d';
export { decalMat, maskTop } from '../../pcbmask3d';
export { pcbSlab } from '../../pcbshape3d';
export { box, boxes, relief, taper } from '../../plugkit3d';
export { FONT } from '../../printkit3d';
export { mouth } from '../../psuform3d';
export { jackLook } from '../../rj45jack3d';
export { legs, qfnLeads } from '../../routerchips3d';
export { jackIn, jackRow } from '../../routerjacks3d';
export { at } from '../boardkit';
export { block, corners, face, looks, mirrored, settled } from '../kit';
export type { Looks } from '../kit';
export { EARS, HOLE, UNIT, mm } from '../plan';
