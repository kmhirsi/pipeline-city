# The first server rack (model only)

Code: `src/features/board/render/three/rack/`. The game does not build it: no shop entry, no price, no sim, no level. `rack/devonly.test.ts` keeps it so.

## What it is

- **The rack** (`frame.ts`): an open frame of four posts, 9 units, square holes at the 19 inch standard, a ring of beams at the foot and at the head, levelling feet.
- **Two servers** of 2 units, at the units 4 and 6 (`server.ts`). The front has sixteen drive bays, vents, status lights and handles (`front.ts`). The rear has two supplies, jacks and blank brackets (`rear.ts`, `supply.ts`).
- **One patch panel** of 1 unit, 24 jacks, at the unit 9 (`patchpanel.ts`).
- **Under a server's lid** (`inside.ts`): the drive cage, a wall of five fans, the board with two passive heatsinks and eight sticks, and the power board.
- The maker's mark is the invented brand `hako`. The sticks, the fans, the jacks, the C14 mouth, the packages and the board's mask are the PC's own parts.

## Scale and place

- One scale for all hardware: 23 units a mm (`MM`), as the PC. A stick or a fan is the same model in both. All measures are in mm in `plan.ts`.
- The room's scale is 18.7 units a mm, so `RACK_SPOT` (12 units at the room's scale) holds a rack of **9 units** at the hardware's.
- `RACK_SPOT` is under the desk's **east** end. It needs the full tower's desk. The drawer unit and the backpack must go, and two legs must hold the desk there.
- Behind a server there are about 75 mm to the wall: a C13 plug takes about 48 mm.

## Behaviour (`Rack`)

- `pull(k, out, lidOff)`: the server `k` comes out on its rails (0 to 1). The slide's middle half goes half the way. The inside is built when the lid first comes off.
- `run(t, on)`: the lights and the fans at the time `t`. The drives' lights flicker in three groups.
- `see(camera, H)`: the distance LOD (`PartLod`, [`lod.md`](lod.md#the-stand-in)). A shut rack is one anchor, so both servers share the stand-ins. A server that is out or open has its own.

## The gear

Code: `rack/gear/`. `RackGear` (`gear.ts`) is all of a rack that is not a server: the switch, the patch panel, the battery supply, the power strips, the blanking panels, the cable bar, and every lead. It knows nothing of the game.

- **The plan** (`layout.ts`): `GearPlan` lists the devices by unit, and says where the leads go (`ways`: circuit A, circuit B, the network). `HALF_PLAN` and `FULL_PLAN` are the two racks. The half rack in the room takes its ways from `roomWays` (`roomways.ts`): the free mains socket and the router's third jack.
- **Use**: add `root` to the rack. Then `pose(p, dt)` (0 to 1 for out, open, cover, trays, blanks, each server), `show(state)` (`state.ts`), `run(t)`, `see(camera, H)`, `overlay(name)`, `dispose()`.
- **The numbers** for the simulator: `network/sim/rackswitch.ts` (ports, speeds, watts) and `board/sim/rackbattery.ts` (watts, watt-hours, efficiency, minutes at a load).
- **The strips**: the half rack has one of 1 unit at its rear (unit 3), which the battery supply feeds. The full rack has two upright ones beside the west rear post: A on the battery supply, B on a circuit of its own.
- **The leads** are data first (`leadsOf`): a way of corners in mm for a pose, and two plugs. No lead goes through another (`leads.test.ts`). All leads of a rack are one mesh (`loom.ts`); each kind of plug is one instanced mesh.
- **The cable arm**: `arm.ts` has the sums (`armLinks`, `armPath`, `armPoint`). The leads follow it when a server comes out. `armmodel.ts` is a plain arm: `new RackGear(plan, { arms: false })` leaves it out.
- **A device that comes out** loses its leads in the first third of the way (`gearpose.ts`).

From afar (`see`, the same limit as the rack's) the gear is a body with painted faces, thin leads and a box for each plug: 6 draws a rack. The two racks together may take 12 draws and 25,000 vertices (`gear.test.ts`). A device that is out keeps its real model.

## The overlays

- **Switch** (`switchview.ts`): frames come in at a port, wait in the port's queue on the chip, cross it one at a time to a port, and leave (`frames.ts`, `switchroute.ts`). A busy port sends more frames.
- **Battery supply** (`powerview.ts`): the power overlay's own lines (`power/flows.ts`). From the wall over the relay to the outlets, with a part to the charger; on battery from the trays over the inverter.

An overlay shows the inside, so the owner takes the lid off in the same step (`pose`).

## The gear in the dev views

`?preview=gear` (the half rack), `fullgear`, `switch`, `battery`, `strip`, each with `&play=` (`plays.ts`); `&u=` (0 to 1) holds the movement there.

- Movements: `server`, `switch`, `lid`, `battery`, `cover`, `trays`, `blank`.
- States: `off`, `outage`, `charging`, `worn`, `fan`, `tripped`.
- Overlays: `frames` (with `switch`), `energy` and `outageenergy` (with `battery`).

## Cost

| View                                 | Draws | Vertices |
| ------------------------------------ | ----- | -------- |
| the room view, shut                  | 44    | 102,840  |
| the desk's end, shut                 | 95    | 222,264  |
| the desk's end, one server out, open | 211   | 429,483  |

The budget is the room view: 60 draws and 150,000 vertices (`rack.test.ts`). The counts are without the shadow pass. The rack brings no light. It adds no shader program at High, and four at Low.

## How to see it (dev only)

- `?rack` in the page's address stands it at `RACK_SPOT` (`world/devrack.ts`). The view cuts the drawer unit and the backpack out of the room and adds the two legs.
- `__board.rack({ server: 1, out: 1, lid: true })` poses it. `at: { x, z, turn }` stands it at another place. `null` takes it away.
- `?preview=rack` (or `open`, `server`, `inside`, `rear`) shows it in the Gallery and in the shop's 3D view (`showcase/rack.ts`).

## Not done

- The game's rack does not hold the gear yet: only the dev views below build it.
- No light bake: the rack takes the probe's light, and the floor keeps the old drawers' shade. A bake needs the drawer unit and the backpack out of the room, the two legs in, and the rack as a caster.
