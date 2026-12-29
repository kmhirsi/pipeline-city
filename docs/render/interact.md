# Rendering: camera, hover, interaction, tutorial support

Part of the renderer docs; the hub (layers, theme, snapshot fields, known gaps) is [`RENDER.md`](../RENDER.md).

The 2D Pixi camera, hit order and hover rings are removed. The 3D renderer (`src/features/board/render/three/board3d.ts`) now does this job. `board.ts` is the bridge the HTML UI calls. Until the 3D board registers with it (`setWorldAnchors`), no id has a screen rectangle and no flight starts.

## Files

| File                                         | Role                                                                                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/features/board/render/board.ts`         | the bridge: `anchorOf`, `anchorsOf`, `flyTo`, `hasTarget`; forwards to the 3D world                                                                                                        |
| `src/features/board/render/three/board3d.ts` | the 3D world: its flights, its screen anchors and its outlines of the drag targets                                                                                                         |
| `src/core/render/three/pick.ts`              | raycast picking: the nearest object with an id (`userData.id`) answers the hover id                                                                                                        |
| `src/core/render/three/pad.ts`, `gesture.ts` | the pointers of every stage: mouse, touch, wheel into pan, turn, zoom, twist, tap and focus calls on the stage (`paddom.ts` binds them to an element; `Camera` below)                      |
| `src/features/board/render/three/drag3d.ts`  | the drag gestures in 3D: parts, installed parts back to the shelf, keys, cable plugs                                                                                                       |
| `src/core/render/camera.ts`                  | keeps the `View`, `Inset`, `Rect` and `FlyOpts` types, `currentTextResolution`, and the label sweep (`registerLabel`, `sweepLabels`) (`camera.test.ts`); the 2D `Camera` class was removed |
| `src/core/render/shape.ts`, `capture.ts`     | a `Shape` read from an object's own art (`captureShape`)                                                                                                                                   |

## Camera

One camera model on every stage: the game's board (`board3d.ts`), Build my PC (`buildmode3d.ts`) and the Gallery's viewer (`viewer.ts`). The view is an orbit (`three/camera.ts`). The pointers are read by one pad (`three/pad.ts`, the maths in `three/gesture.ts`), so they mean the same everywhere. A stage only decides what a drag that starts on a part lifts.

|             | mouse                                                                      | touch                                                                  |
| ----------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| pan         | drag, middle-drag                                                          | one finger                                                             |
| turn        | right-drag, shift-drag                                                     | two fingers swiped together; a twist turns the yaw                     |
| zoom        | wheel, trackpad pinch (ctrl + wheel), toward the surface under the pointer | pinch, toward the surface under the fingers (they drag the view along) |
| focus       | double-click                                                               | double-tap                                                             |
| walk (game) | arrows; W A S D, Q E with the right button held; Shift runs                | -                                                                      |
| lift a part | click it, then drag it                                                     | hold 400 ms on it, then drag                                           |
| pull a plug | press on the plug and pull                                                 | hold 400 ms on it, then drag                                           |

- **The game's camera is an eye in a room** (`three/freelook.ts`, `world/moves.ts`, `world/zoom.ts`, `world/walk.ts`; the owner's call, 2026-12-26). Each move of the hand is one of the eye's, and the lens stays as it is, so the city out of the window keeps its size (only a zoom out of a close view opens that view's narrow lens, up to `ROOM_LENS`). **Only the room's walls stop the eye.** It goes through the furniture and the machine, and the near plane (`NEAR_MOST`) cuts them open. The near plane goes by the distance of the target, and an eye that rests in the furniture has a target 1,500 units away at least (`LEAST` in `moves.ts`): with a nearer one the door and the skirting fought with the wall 6 mm behind them, in stripes. Nothing slows the eye by a surface or moves it aside. The flights to a framed view (the overview, a part) still use `keepInside` and `keepWhole`.
- **Surface under the pointer.** A pan holds the surface it started on (the content follows the pointer at that depth); a zoom goes toward the surface under the pointer (`zoomOn`; the Gallery's `zoomAbout`, which turns all the way round). A zoom never goes against the way asked at a height limit (a plain clamp backed off from a surface in front of the target's plane).
- **Turn.** In the game, a turn that starts on the machine walks the eye round the point it holds, which stays where it is on the screen (`roundTo`; by a wall the eye comes nearer to it). A turn that starts anywhere else looks round from where the eye stands, all the way round (`lookBy`). Build my PC and the Gallery turn about the surface in the middle of the stage.
- **The laptop.** One click flies to its screen (`sitAtLaptop`) and opens the business screens there (`features/business`, from level 4). The ways out are those of any focus. There it shows no outline and no tooltip.
- **Focus.** A double click on a part with a detailed view (the die, a card, the TPM, the memory map, a drive) flies to it, centred in the free window (`focusPart`, `focusDevice`): head on for a part that faces the glass; for a card, which stands on edge with its face looking up, from the front and above as far as the camera tilts (`Rail.lie`); for the memory sticks, whose chips look east, from the east and above (`Rail.angle`, `RAM_FACE_YAW`, `RAM_FACE_PITCH`). It is the player's own flight, and the only one. On empty space it frames the room, the board or the machine again (the Gallery: its first view).
- **Zoom stays moving.** A zoom toward the machine comes to its face and stops there (the closest view of a die). A zoom toward a thing of the room goes on through it (`zoomFrom`).
- **Nothing moves the view by itself.** Zooming toward a stick, a card or the die only brings its detail in (the layers read the zoom at the face they sit on); nothing leans, swings or pans the camera, and no card or stick turns to meet it. The player turns the view to read a face. (A lean over the RAM and a swing of the cards flat existed until 2026-11-22; they moved the view and the parts against the player's hand and are gone.)
- **The glass is no surface.** The plate that takes a click on the shut glass side (`case.side`) is skipped by the pick that sets a zoom or a pan's depth (`pickPoint(…, { skip })`): the zoom goes toward the board behind the glass, and a pan moves the board with the pointer (at the plate's depth it moved slower and a zoom stopped at the glass).
- **Wheel.** One notch (100 px) takes 17 % off the height (`WHEEL_K` 0.0018 in `three/gesture.ts`).
- **Lift.** In the game (`world/press.ts`) and in Build (`buildstage/gestures.ts`), a drag over what is fitted (a part in its socket, a cable, the key in the port) moves the view: the player looks round the machine all the time and takes a part out now and then. With a mouse, click it (its outline and its card show it is picked), then drag it. With a finger, hold on it, then drag. A picked part that is big on screen (a larger side over 0.7 of the stage, or over 0.3 of its area) lifts after a hold, and so does one of a machine that runs, which says why it cannot. Loose plugs and the heap's keys lift as the pointer moves. A refused lift falls back to a pan.
- **The overview keeps its height under the HUD.** `inFree` moves the overview's target down by the HUD's inset (`viewInset`). A target a little under the desk's top has the slab between it and the eye, and `keepInside` then shrinks the view to a sliver (the underside of the desk: 1,600 units high where the room shows 44,000; the tutorial's 360 px card did this at 1920 x 1080). So the overview and every way to it use `keepWhole` (`three/sight.ts`): the target slides along y by the least that keeps the height (toward the goal while it flies). The Parts shelf counts at its place of rest, not where its slide has it (`restBox`, `core/ui/HudInsets.ts`). The view holds still in a drag whose socket is in sight, and a new inset waits for the drop (`world/frameFit.ts`). A flight to a key puts it low in the free band (`lowerInBand`): from higher up the chair hid the key on its rack and a press on it panned (the chair then had a hoodie on its back, removed on 2026-12-24). A key that its letter still brings is framed where it comes to lie (`restBoxesOf`), not in the air. Tests: `camera.test.ts`, `overviewframe.test.ts`.
- **Nothing holds the view.** There are no rails and no head-on tilt lock: the view stays where the player leaves it, at any angle and depth, inside the room's walls. A `Rail` (`three/rails.ts`) is only the framing data of a detail that a double click flies to. The first touch of the view catches a flight (`flying`).
- **No page zoom.** `index.html` (viewport `maximum-scale=1, user-scalable=no`), `ui.css` (`touch-action: manipulation`, `overscroll-behavior: none`), `src/app/touchguard.ts` (`guardPage`: the iOS gesture events and any move of two fingers) and the pad (`touch-action: none` on a stage) keep a pinch the camera's.
- Tests: `gesture.test.ts`, `pad.test.ts`, `camera.test.ts`, `freelook.test.ts`, `walk.test.ts`, `press.test.ts`, `touchguard.test.ts`. The key texts: `Controls.tsx` (the dialog) and `kit/ModeKit.tsx` (the studio screens' key bar).

## Hover and selected contract

`hover` and `selected` are signals in `src/app/hover.ts`. The 3D pick (`three/pick.ts`) writes the ids that the HUD tooltips and cards read.

## Interaction (hover, drag and drop)

- **Parts**: `beginPartDrag(inventoryId, event)` (`src/core/ui/worldDrag.ts`) starts a part drag from the inventory menu. The drag itself is in `three/drag3d.ts`. The targets are outlined by `board3d.ts`.
- **One code for the game and Build my PC.** The stage (`buildstage/`) and the machine view (`world/`) use the same gesture (`three/drag/gesture.ts` `follow`: the window listeners, a slop before a press is a drag, Escape and a lost focus call it off), the same rule for what lifts (`three/presslift.ts`), the same drop marker (`three/dropmarker.ts`: a box over the socket the carried part would go in) and the same outline rule (`outlinedNow` in `partmotion.ts`: none while a part moves).
- **The carried part**: a 3D copy of the part hangs under the pointer (`three/drag/carried.ts`), as far away as its way in starts. Let go over a socket, the part's motion starts there (`three/drag/join.ts`), and the Parts shelf stays away until it is seated (`landing`).
- **Cables and keys**: a cable plug is held by `three/plughand3d.ts` while `drag3d.ts` keeps the gesture and its messages. The plug stays on the pointer's ray. Let go, it falls from where it is held (`plugfall.ts`), by whole rope steps, so the fall is the same at every frame rate. The fall's clock slows to a stop (`fallClock`): 1.1 s for the player, 0.8 s for a script. A plug let go before it came free slides home in 0.24 s, slow at both ends.
- **Which plug a point takes** (`three/plugnear.ts`, `PlugFinder`): the nearest one within 24 px. Over a part or another cable a seated plug reaches 12 px only, so the part beside it can be clicked. With the side panel shut only the cords outside the case count (`OUTSIDE` in `sim/cableList.ts`). The front panel's leads are never taken.
- **Pulling a plug** (`onPlug` in `three/plugnear.ts`): a mouse drag that starts on the seated plug itself pulls it, with no click before. The plug itself is 12 px or less from the line of its body, with no part in front of it, and 9 px or more long on the screen. A drag from its cable, from beside it or from far away moves the view. The pointer is an open hand where a drag pulls. The plug comes free after 40 px (`POP_PX`). Let go within 28 px of the socket (`FRESH_PX`), or within 70 px after it has been farther away, it goes back in.
- **A cable that the machine runs on** (`needsOff` in `cableActions.ts`): the plug strains and stays in. When it is let go, its card opens with "Switch off and unplug".
- **The drop differs**: Build my PC takes the first free socket when none is under the pointer; the game needs a socket that fits under it (`drag/targets.ts`).
- **Dragging state**: `dragging` in `src/app/interaction.ts`.
- **At a server** the same drag, drop, outline and press rules hold. Only the places differ: `world/serverdrag.ts` and `world/serverhands.ts` ([rack.md](rack.md) "The hands").

## In the hand

A whole PC or a rack goes from Parts to a place, or from place to place ([ROOM_PLACES.md](../ROOM_PLACES.md)). The state is in `app/placeHand.ts` (`placeHand`, `placeOver`, `placeSide`); what each place says is in `app/placeChoices.ts`. The bar of the places and the room both show it, and either one can put the thing down.

- **The lit places** (`world/placelights.ts`, `placelight.ts`): a flat light and the edges of a box at each free place of the wall in view. The boxes come from the spots and the size of the case or the rack (`placeboxes.ts`). The one under the pointer is brighter, with a ghost box, its shelf, and for a full rack how far a server comes out. The lights are built again only when the places change, not at each message.
- **The eye** (`placehand.ts` `placesStep`, `sideview.ts`): one view for each side of the room. A drag that rests at the left or the right edge of the screen, or on the name of a side in the bar, turns the eye there (0.38 s; at an edge the next side comes 1.8 s later). After a drop it goes to the thing. When the hand lets go it returns to where it was.
- **The drag** (`placedrag.ts`): `beginPlaceDrag(thing, event)` from Parts, or a hold on a case or a rack in the room. Let go over no place, a thing from Parts stays in the hand for a press, and one that stood in the room stays there. While something is in the hand the room gives no other hover (`idAt`).

## Flights

`flyTo(id, opts)` in `board.ts` calls the 3D world. It returns `false` for an unknown id and calls `opts.onDone(false)`. The options type is `FlyOpts` in `camera.ts`.

## Anchors (popups and pointers for the UI)

`anchorOf(id)` returns the first screen rectangle `{ x, y, w, h, visible }` of a world id, in client px. `anchorsOf(id)` returns all of them. Recompute them when `cameraRev` (`src/app/interaction.ts`) changes. `hasTarget(id)` tells whether the id exists now. `atRoom()` tells whether the camera is at the room view or on its way there (the View ladder lights its Room step from it).

`viewInset` (`src/app/hover.ts`) is the space the HUD panels take. `InsetReporter` in `src/core/ui/Hud.tsx` writes it.

## The PCs in the room

`three/world/pcs.ts`, `pcask.ts`, `pcbuild.ts`, `pcmove.ts`, `places.ts`, `beside.ts`, `pclamps.ts`, `lines.ts`, `eyebox.ts`.

- **Each PC has a machine of its own** (`Machine3D`). The PC in focus is `held.machine`: it is live. The others (`held.others`) stand still with their last snapshots; they are built one at a time. A change of focus swaps two; it never builds a machine again. A PC that waits in Parts is not drawn.
- **From afar the still PC draws as its far model** ([farpc.md](farpc.md)): three draws in place of its machine.
- **The snapshot of the still PC** comes with `readMachine`, which does not change the focus. When the PC's plate changes (`machines`), the page asks again, at most each 1.5 s, and patches the still machine at its own layout (`atTiers`).
- **The layout is global** and is the layout of the PC in focus. The room is always read at the layout of the PC on the desk (`atDesk`).
- **The place.** `machine.spot` is the place's id and a `Stand`: a point and a turn (`spotAt`, from the table in `room/render/three/spots.ts`). `machine.root` stands there. A PC that the game moves goes with its machine (`pcmove.ts`, `standAt`), and the view goes with the PC in focus. Off the desk, the side panel opens 88 degrees only: on the bench the chair's back stands in the way past 93.
- **The views** are made in the layout and turned to the PC (`atPc`, `seenAt`). The eye's box reaches to the PC's own board (`eyeBox`). At bay `e` the eye comes from the west side (`Bay.from`), past the wall shelf. The live layers and the overlays hang in `stage.place`, which follows the PC in focus; they work in the machine's own space, with the camera `stage.near`.
- **One pair of lamps** goes with the focus (`pclamps.ts`): a new count of lights would compile every lit shader again. The RGB of the still PC is only emissive; `stillglow.ts` puts its colour on the case's far panel with one additive sheet, not a light.
- **Ids** such as `dev12` can be the same on both PCs: look for one in one machine only. The whole other PC is `case@<id>` (`src/app/pcId.ts`); a click on it sends `focus`, and the camera flies there when its snapshot has come.
- **A USB key** can go into the port of a PC that is not in focus (`keygrip.ts`, `portAt`): `plugKey` names the machine.

## The racks

`world/rackview.ts` has the views, `world/rackids.ts` the ids: `rack` (the first full rack, else the first rack), `rack.<rack>` by the game's id (`rack.half`, `rack.full`, `rack.rack3`), and `rack.<rack>.u<unit>` for a device by its lowest unit.

- **K** goes from stop to stop: the front and the rear of each full rack, then of each half rack. The stops of a rack that does not stand are not there.
- A half rack's rear stop rolls it out from its place; its front stop rolls it back. It stays out if the player leaves another way, until the view goes to another rack.
- The looks (`LOOKS`) are angles from where the rack's front looks, so they hold at every wall.
- **A full rack's rear** is seen through the back wall. While the eye is there, what hangs on that wall goes, and a dark mount stands round the room's cut edge (`backwall.ts`, `cut`). The hand may walk the eye there too, in a turn that holds the rack (`handRoom`).
- The PC's open door stays shut while a view faces the rack (`facesRack`), or it would stand in the picture.
- **The air conditioner** (`aircon`): a click flies to it (`flyToAir`), the next one opens the Room power window.
- **The small switch** on a shelf (`switch.a`): its tooltip says how many ports are in use and how full its cable is (`logicSwitch.ts`). A click does nothing.
- A server in view: F, G, B and O go to its front. `world/serverflight.ts` flies there when `machinesView.inView` becomes a server.

## Tutorial support

The UI sets `highlight` (`src/app/interaction.ts`). `src/features/tutorial/ui/anchor.ts` re-exports `anchorOf`, `anchorsOf`, `flyTo` and `hasTarget` from `board.ts`, so the UI imports the renderer through one place.

In dev builds, `board3d.ts` exposes `window.__board`.
