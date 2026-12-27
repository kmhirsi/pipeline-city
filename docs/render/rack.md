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

- No cables: no power lead, no patch lead.
- No light bake: the rack takes the probe's light, and the floor keeps the old drawers' shade. A bake needs the drawer unit and the backpack out of the room, the two legs in, and the rack as a caster.
