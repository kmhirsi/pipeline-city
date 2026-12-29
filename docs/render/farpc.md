# The far PC

A PC that stands still and is small on the screen draws as its far model: one body, one glass, one glow. That is 3 draws and at most 8,000 triangles, for each set of parts and not for each PC. The model is made from the machine that stands, from the triangles and the materials it draws with. No look is made by hand. Nearer, and for the PC in focus, the full machine draws.

Code: `src/features/board/render/three/far/` makes it, `three/world/far.ts` puts it in the room.

| File             | Role                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| `far/take.ts`    | reads the machine in one task while it shows itself running: its meshes, its materials, its glass   |
| `far/read.ts`    | which meshes and which runs of them, their places, the rotors, the lamps; the copies for the worker |
| `far/shape/`     | the shape, worked out in a worker (`farjob.worker.ts`); no three and no page there                  |
| `far/ink.ts`     | the shader that writes a material's own values, with no light                                       |
| `far/paint.ts`   | the pictures of each piece                                                                          |
| `far/corners.ts` | the corners of the model, packed small                                                              |
| `far/atlas.ts`   | the three pictures of a model: colour with holes, surface, light                                    |
| `far/look.ts`    | the material that draws the body, and its depth for the shadow maps                                 |
| `far/model.ts`   | the three meshes, a copy for each PC, and the row of state of each                                  |
| `far/row.ts`     | the row, read from the machine                                                                      |
| `far/key.ts`     | what two PCs must have the same to share a model                                                    |
| `far/made.ts`    | all the steps of a model in their order                                                             |
| `far/ahead.ts`   | the programs of the far PCs, linked with the first picture of the room                              |
| `far/store.ts`   | the models: made one at a time, shared, freed                                                       |
| `world/far.ts`   | when a PC changes over, and the fade                                                                |

## How it is made

`madeSteps` goes on for `FAR_MS` (3 ms) of a frame, so no frame waits for it:

1. **Take** (one task). The machine shows itself running for this task, so each light is at its full. It is as it was after.
2. **Copy.** The corners go to the worker, a little a frame. A mesh with a lower level (`lowOf`) gives that one, as in its stand-in.
3. **Shape** (the worker, 2 to 5 s). See below.
4. **Pictures.** One piece a step, some 900 of them. The renderer has its own state back after each step, because the game draws between two of them.
5. **Programs.** They link on the driver's threads before the first draw, the shadow's too. Most are there already: `farPrograms` (`far/ahead.ts`) starts them with the first picture of the room, while the load screen stands (`laterSteps`, `world/frameGate.ts`). It keeps a model of nothing and one of each ink, because three drops a program with its last material. Low has no such kit, so its programs link here.
6. **Trial.** Each of the three meshes draws one copy with no size, one mesh a frame (`FarModel.trial`). The corners and the pictures go to the card then, and not in the first frame of a fade.

A model waits until the PC stood still for a second, its stand-ins are made (`PartLod.settled`), its art is on it (`ArtSet.dressed`) and nothing else is built. A PC that changes meanwhile drops the run, and what it took is freed.

**The key** (`farKey`): the parts and their slots, the cables with those that are out, the key in its port, the parts that burnt, the places of loose plugs, and the PC's place in the room. The place is in it because the cords hang from the PC to the floor and are a part of the body. So two PCs with the same parts at two places have two models. To share one, the cords must be a mesh of their own.

**Memory.** With at most two still PCs (`FEW`) the pictures are 2048 texels wide: about 85 MB on the card for each model. With more they are 1024 wide, about 21 MB. The store keeps one model that no PC uses, so a change of the focus and back makes nothing again. The others are freed, and all of them when no PC stands still.

**A PC with no machine** (`world/husks.ts`, `far/husk.ts`). A maxed machine holds some 0.4 GB of the page. One that drew as its far model for 4 s is freed, one a frame, and a `Husk` stands in its place: its place, its case's box, its accent, and the state for its row, worked out from the snapshot. So `held.others[].m` is a `Standing`: a machine or a husk (`isHusk`, `isFull`). `machinesOf` gives the machines alone, `spotsOf` the places of all.

- One machine stays beside the one in focus (`keptBeside`): the last one that had the focus. The change between two PCs is at once. On a computer with much memory three stay (16 GB, or 16 cores where the browser hides the memory): a machine built again beside the frames is seen as a stutter. The world matrices under a machine that does not draw are left alone (`restWorld`), so it costs nothing on a frame.
- The machine is built again beside the frames when the eye comes near (`WAKE`, before the far model must go), the pointer is on the PC, its parts changed, or the focus goes to it. The eye flies to it at once (`goAhead`) and sees the far model until the machine is there.
- A game with many PCs builds them one at a time, and waits while `MOST` (3) machines stand beside and will become far ones.

## The shape

`runFarJob` (`shape/farjob.ts`), on bodies: the triangles that hang together.

- **Seen.** The machine is drawn to a small depth picture from 42 sides (`seen.ts`). A face that shows nowhere goes. This leaves some 500 bodies of 6,500 in the maxed PC.
- **Pictures.** A thin body that lies flat on a larger one is no shape: it is in the picture of what it lies on (`plan.ts`). Fins that stand in a row are one block with the fins in its picture.
- **Thin fins** (under 12 units, a card's cooler) are thinner than a texel, and a picture of them shows only stripes by chance. Their block has the colour of one fin, and the shader draws the fins by their pitch: their edges, and between them the side of the next fin as deep as the eye gets (`Comb`, `LOOK.comb`).
  Open: in some loads of the same save the machine is read with other fin geometry, and the model has no such block (`shape.combs` is empty): its fins are a picture then.
- **Small lights** (under 170 units: the board's row of lamps, its power light, the digits) keep one face each with its sides, a little over what they lie on (`shape/lights.ts`). In a picture they would mix with the board: the row was a pale band, and the white light was green.
- **Crossed bars** on a level face (the brace on a card's back plate) are left out: a player looks along that face, and sees their dark sides and not their tops (`barsOn`).
- **Lit rings** (the fans', the pump's, the power button's) keep the shape of a ring. As a box a fan's ring showed where the machine hides it. The pump's ring stands out to the lips of its groove, which the simpler body round it does not have.
- **Boxes.** A body that fills its box is a box. Each face that shows is two triangles. The faces of a light all stay: one thinner than a pixel still draws a line.
- **Plates with a rim** (the bracket of a card) are boxes with a shut picture: their vents show dark. With fewer triangles the vents would grow together and the street would shine through.
- **Fins in a ring** cross each other. As boxes they would cut each other, so they are simplified (`Body.crossed`).
- **The rest** is simplified together (`simplify.ts`, by quadrics) to what is left of the 7,600 triangles.
- **Cables** are one colour with round normals (a swatch), taken from their own surface: their pictures would take most of the atlas for a line of a few pixels.
- **Rotors** are two discs with the blades in their picture, before and behind. The shader turns them.
- **Charts.** Each flat piece gets a rectangle of the atlas (`charts.ts`). Pieces that look the same way at nearly the same depth share one, unless one goes much deeper: its picture would show what is far under a plate in the holes of the plate.

## The picture

Each piece is photographed from straight before it, from the machine's own triangles, with a camera that has no perspective. `ink.ts` writes the values that the material gives to its light: the colour with the material's own art, the normal, the gloss, the metal and the light it gives. It does no lighting. The rules that a material adds in its shader are there again: the finish of the art (`artfinish.ts`) and the holes of a perforated sheet, which are a solid tone from afar.

The raw picture is twice as large as the atlas when the atlas is 1024 wide or the screen is tall, and each texel is then the mean of four. The atlas has mips. Then the colours go some texels past every edge, so that no seam shows. The light is in half floats: the faint light of a print is less than one step of a byte, and the steps tinted the board green. It is stored as l / (1 + l), so that the mean of a small bright light and the dark round it is what the full PC gives after its tone map. A light has a wider gap round its rectangle, or the coarse levels of the atlas would light what is next to it. A thin light has one texel all across: from the side it is less than a pixel.

## The look

`look.ts` is three's own PBR material on those values, so the sun, the lamps, the room's probe and the shadow maps light a far PC as they light the machine.

What changes is a row for each copy (`Row`), and no mesh and no picture:

| In the row      | What it moves                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `on`            | every light that is on while the PC runs (a sheet of art keeps its faint own); the parts' dark look |
| `angle`         | the rotors                                                                                          |
| `fans`          | the RGB strips and bars that go up and down with the fans (`machine/frame.ts`)                      |
| `error`, `disk` | the front lights                                                                                    |
| `strip`         | the front strip: its colour is the PC's state (load, warning)                                       |
| `glow`          | the sheet of light on the far panel (`stillglow.ts`)                                                |
| `shown`         | how far the far PC has come in                                                                      |

The row is read from the machine, or from what stands in place of it (`far/husk.ts`). Its `frame` goes on while it does not draw, so it is right at once when it comes back.

A PC at a wall also has the light of its place with its copy (`setLight`; [`light.md`](../../src/features/room/light.md), "The light grid").

## When it changes over

`farStep` runs in each frame, after the camera moved. It takes the pixels of the screen for a unit at the case's nearest point.

- The far PC comes under 1.6 pixels for a texel of a 1024 picture (`PIXELS`): about 0.041 pixels a unit for the maxed PC, a case some 500 pixels tall. A 2048 picture does not bring it nearer on a small screen, it makes the small lines clear. On a tall screen (over 1,300 pixels) it lets the PC change at the same size in the room as on a small one. The machine is back over 1.2 times that (`BACK`), so an eye at the limit changes nothing.
- The body fades over the machine in 0.25 s, a pixel at a time. The machine, its glass and its glow change over in the frame where the body is whole: two panes would shine twice.
- The PC that the focus comes to is its machine in the same frame, and the far body fades out over it.
- The PC that still has the room's pair of RGB lights waits (`pclamps.ts`). Out of the picture with the machine, they would make every lit program link again.
- The outline of a far PC goes round `FarModel.mark`: the body without the cords. The room's probe leaves far PCs out, as it does the machines.
- The window's glass mirrors a far PC at night as it does the machine: each light no stronger than the glass allows (`emissive` in `look.ts`, set by `glowroom.ts`).
- Low has the same model. Its case shade (`caseshade.ts`) knows two boxes, the desk's and the bench's: more places need more boxes there.

## The lenses

The lenses (Airflow, Power, Status) draw on the PC in focus alone, so a far PC takes nothing from them. What a still PC shows by itself stays: its strip, its error light and its name plate.

## Cost

Debug copies of the maxed second PC in the desk view, off, 1600 x 900, RTX 5080, one page, full and far in turn within two minutes, the median of 120 pictures. The time is the page's work and the card's for one picture. With no second PC it is 11.4 ms, 505 draws and 610,000 triangles.

| Still PCs | Full: ms | draws | triangles | Far: ms  | draws | triangles |
| --------- | -------- | ----- | --------- | -------- | ----- | --------- |
| 1         | 16 to 18 | 782   | 900,000   | 12       | 510   | 620,000   |
| 6         | 25 to 26 | 1,607 | 1,860,000 | 11 to 12 | 510   | 660,000   |
| 18        | 40 to 43 | 3,363 | 4,183,000 | 11 to 12 | 510   | 756,000   |

- One far PC is 3 draws and 7,842 triangles (maxed) or 3,979 (small). 18 models with nothing shared are 54 draws and 141,000 triangles. `budget.test.ts` holds all the machines at rest under 80 draws and 300,000 triangles.
- A machine that does not draw costs 0.012 ms a frame: its `frame` goes on.
- A model is ready about 10 s after its PC stands. The steps on the page's thread stay under 10 ms nearly always. No program links and none is used first in a fade: the longest frame of a first fade was 25 to 38 ms in four loads, with other pages on the same card, and none of its driver calls took over 1.5 ms.
