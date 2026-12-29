# 3D renderer (Three.js): state and tools

The 3D renderer is the game's view (`src/app/main.tsx`). Shared code is in `src/core/render/three/`. The room and the city are in `src/features/room/render/three/` (`outside/` holds the city). The machine is in `src/features/board/render/three/`.

This file says what the engine does today. The look and the design rules are in [`3D_STYLE.md`](../3D_STYLE.md). Graphics panel and tiers are in [`UI.md`](../UI.md#graphics-panel-panelsgraphicstsx-the-model-is-appgraphicsts). Level-of-detail rules are in [`lod.md`](lod.md).

Figures are for `03fe0bc` (origin/main, 2026-11-14), on an RTX 5080 at 1920x1080, unless a line says otherwise.

## Presets

`PRESETS` in `src/app/graphicsOptions.ts` (`graphics.ts` re-exports it). High is the default.

| Option                            | Low     | Medium | High | Ultra |
| --------------------------------- | ------- | ------ | ---- | ----- |
| `scale` (render size)             | 1       | 1      | 1    | 1     |
| `msaa`                            | 0       | 2      | 4    | 8     |
| `ao`                              | 0       | 1      | 2    | 3     |
| `bloom`                           | 0       | 1      | 2    | 2     |
| `shadows` (sun map, room maps)    | 0 (off) | 2      | 3    | 4     |
| `lights` (room lamp cap; 0 = all) | 4       | 6      | 0    | 0     |
| `lightShadows`                    | 0       | 0      | 1    | 1     |
| `textures`                        | 0       | 1      | 2    | 3     |
| `filtering` (anisotropy)          | 2       | 4      | 8    | 16    |
| `live`                            | 0       | 1      | 2    | 3     |
| `particles`                       | 0       | 1      | 2    | 2     |

Rules:

- **No tier lowers the resolution or the frame rate** (the owner's rule, 2026-12-26): a cheaper tier has less in the picture. Auto-adjust keeps to it too.
- **Low builds coarser geometry.** Medium, High and Ultra use the same triangles. Low reads `lowDetail()` (`core/render/three/detail.ts`) in the part builders: heat pipes and coils with fewer segments, a flat NVMe label, merged parts (see Merges and Cheap materials). `docs/3D_STYLE.md` says the same. The city has its own detail (`CityDetail`: `high`, `medium`, `low`; `docs/render/lod.md`). The shadow levels and the material swap are the other graphics reads.
- A tier changes: MSAA, AO, bloom, shadow maps, the room lamp cap, the Lambert swap (Low only, see below), and texture filtering.
- The preset does not change frame limit, brightness or auto-adjust.
- Measured 2026-12-24, 1920x1080, `bench:3d` room idle / board idle / room night hover, fps (Scene pass on the GPU, ms). RTX 5080: High 164 / 161 / 132 (3.1 to 4.1), Medium 256 / 195 / 257 (2.1 to 2.8), Low 313 / 190 / 325 (1.9 to 3.5). Integrated AMD Radeon (`--lowpower`): High 5 / 14 / 5 (89 to 107), Medium 18 / 17 / 21 (18 to 27), Low 45 / 39 / 44 (9 to 15). The RTX frame is CPU-bound: load from another program moves its numbers by 30%.

## Lights and shadows by tier

- The scene has 22 real lights: the room's 20 and the machine's 2 (`case`, `spill`). Low keeps 4: `key`, `downlight`, `case`, `spill` (GFX-04, src/features/room/light.md "The lamp cap"). Medium keeps 6: Low's 4, `sun` and `desk` (the sun's shaft moves with the clock, and the desk's props have no light map). A manual cap of 8 adds `floor` and `bedside`. High and Ultra keep all 22 (`roomlights.ts`).
- Why Medium caps at 6 (integrated AMD Radeon, 1440x810, MSAA 2, 22:00, room view, city hidden, Scene pass on the GPU, 2026-12-24): all 22 lights 41 to 50 ms, cap 8: 27.6 (the bedside lantern's cube shadow is 5 of them), cap 6: 18 to 21, cap 4: 17, cap 4 with no shadow maps: 13. The 12 area lights are about half of the fill cost. At cap 6 their light comes from the baked direct maps, with baked shadows.
- **A light that does not reach a pixel is not shaded** (`arealoop.ts`, every tier): a pixel outside a spot's cone or past a lamp's range skips that light's shading, and a mesh with a light map skips the window's stand-in and its shadow lookup (`lightmapapply.ts`). The picture is the same. Same view with all 22 lights: Scene 44.7 to 35.5 ms; at cap 6: 19.1 to 18.0.
- **A face turned from a light reads no shadow of it** (`arealoop.ts`, 2026-12-25): a point, spot or sun light behind both the bent normal and the clearcoat's normal adds 0, so its shadow lookup and its shading are skipped. An area light that is out is skipped, and what the area lights share (the lobe's fit, the Fresnel scale) is worked out once a pixel, before their loop. The picture differs by at most 5 of 255, on a few pixels.
- A capped light is hidden (`visible = false`). Its fixture still glows. Its baked direct map takes its place on the still meshes (`<id>-direct`); with no direct map its bounce is lifted (`CAPPED_BOUNCE` 2.5).
- Room shadow maps by level (`SHADOW_LEVELS`, `room3d/consts.ts`), in px: key / sun / desk / bedside (cube) / floor (cube) / downlight.

| Level   | key  | sun  | desk | bedside | floor | downlight | Used by |
| ------- | ---- | ---- | ---- | ------- | ----- | --------- | ------- |
| 0 Off   | none | none | none | none    | none  | none      | Low     |
| 2 Med   | 2048 | 1024 | 1024 | 512     | 512   | 1024      | Medium  |
| 3 High  | 4096 | 2048 | 1024 | 1024    | 1024  | 2048      | High    |
| 4 Ultra | 8192 | 4096 | 2048 | 2048    | 2048  | 4096      | Ultra   |

- The city has one shadow caster, the sun. Its map is 0 / 2048 / 4096 / 4096 for Low / Medium / High / Ultra (`SHADOW_LEVELS`, `outside/view.ts:42`). The city has no other tier hook.
- Lightmaps: 12 room maps, each 994x1152, RGBM, no mips, nearest filter. The machine and the city have no lightmaps. No `LightProbe` or SH grid exists.

## Levels of detail and detail tiers

Parts, the room and the city each use a different method. Full bands are in [`lod.md`](lod.md#3d-distance-bands-city) and [`lod.md`](lod.md#the-stand-in).

- **Machine parts** (`partlod.ts`): a stand-in set replaces far parts with a few merged meshes. It holds each part's LOD1 where the builder gives one, else LOD0. Stand-ins cut draws (514 to 182 meshes at the overview); LOD1 cuts the overview's triangles 22 %.
- **LOD1 and LOD2** come from the builders (`geometry.userData.low`); only the overview stand-in draws LOD1, and nothing draws LOD2 (the fan's). The scheme is in [`lod.md`](lod.md#the-scheme).
- **Build my PC** keeps every part at full detail from its own zoom in (`LOD_CEIL`, see `lod.md`), at Medium and High. At Low the stand-ins draw by the size rule at every zoom (PHONE-01): 585 draw calls to 223 on the phone profile.
- **Room**: no distance LOD. The room's draw cut comes from merges only.
- **City**: distance changes detail and generation. Only generation limits remove objects (see the table in `lod.md`). Rings do not drop objects, and buildings have no distance cull (the far ring keeps every far building).

## Merges

| Merge                                         | Where                                                                                                                                                                                                                                                                                                                                                               | Effect                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mergeStatic`                                 | room, at build (`room3d/build.ts`, `merge.ts`)                                                                                                                                                                                                                                                                                                                      | one mesh per material                                                                                                                                                                                                                                                                                                                                                                                                                |
| `mergePalette`                                | room (`PALETTE_CELL` 2 m, `room3d/consts.ts`)                                                                                                                                                                                                                                                                                                                       | per-cell meshes, so the frustum can still cull them                                                                                                                                                                                                                                                                                                                                                                                  |
| `mergeSiblings` + `shareMaterials`            | machine, once at build (`machine/share.ts`)                                                                                                                                                                                                                                                                                                                         | still meshes of one parent become one palette mesh; gated by the `merge` flag only, not by tier. `mergeSiblingsSteps` is the same a set at a time (it yields after each), for `Machine3D.make`                                                                                                                                                                                                                                       |
| `shareMaterials(…, { across: true })`         | Low only: the machine (`machine/share.ts`, PHONE-01)                                                                                                                                                                                                                                                                                                                | equal still materials of different parts become one (a fade subtree still shares only inside itself); Build my PC at Low, 424 materials to 362 (the 217 distinct looks are not all reachable: the rest carry a fade or a writer's state); zoom frame 28.7–29.5 to 31.3–32.1 fps at CPU /4 on its own. High keeps one set per part. A part that goes away disposes a material the others use: three sets it up again at the next draw |
| `mergeStatic(prop, { own: true, ok: glows })` | Every tier (Low only until 2026-12-24): the router's status lights and its jacks' lenses (`room3d/router.ts`, CITY-06)                                                                                                                                                                                                                                              | the glowing meshes of one material under a prop with its own id become one mesh, so a pick still finds the prop; one writer sets a material's glow, merged or not                                                                                                                                                                                                                                                                    |
| `mergeWithin`                                 | Every tier: the monitor housing (`propMonitorParts.ts`) and the architect lamp (`room3d/lamp.ts`, CITY-06; `pbr` keeps its steel's reflection at Low; both Low only until 2026-12-24), the room's router and wall socket plate (MACH-02, `room3d/`); cable plugs, cord ends and grommets (LPC5, `cablerig3d.ts`); machine wires (`machine3d.ts`) (not the key heap) | still meshes under one parent become one mesh; the machine key carries `\| low` and the room's key carries it too (`rebuild` in `board3d.ts`), so a tier change across the Low line rebuilds both                                                                                                                                                                                                                                    |
| stand-ins (`standIns`, `standins.ts`)         | far machine parts                                                                                                                                                                                                                                                                                                                                                   | a stand-in set of merged meshes                                                                                                                                                                                                                                                                                                                                                                                                      |
| `Sweep`                                       | city buildings and trees (`sweep.ts`)                                                                                                                                                                                                                                                                                                                               | one draw per ring, cut to the camera's frustum                                                                                                                                                                                                                                                                                                                                                                                       |
| `sweptMerge`                                  | city street (`CELL` 24 m, `sweep.ts`)                                                                                                                                                                                                                                                                                                                               | street pieces merged per material, in bearing order                                                                                                                                                                                                                                                                                                                                                                                  |
| instancing                                    | room books, city cars, signal lamps, swept rings, machine fixings                                                                                                                                                                                                                                                                                                   | no `BatchedMesh` is used anywhere                                                                                                                                                                                                                                                                                                                                                                                                    |

**One material for most machine parts (MACH-01). Decided 2026-11-17: not started.** Measured in a sandbox game (1600x900, real GPU, dev server, 25 s after the start): the machine has 105 materials on 214 meshes at High and 98 on 229 at Low. Of the 105, 34 carry a painted map and 71 are plain; the 71 fall into 14 groups by roughness, metalness and the `pal` hook (rounded to 0.25 and 0.5). So colour in vertices would take the machine to about 48 materials, still over the target of 40: the rest is an atlas for the 34 painted sheets (dies, labels, PCBs), which is a second job of the same size. The costs are every part builder's material calls, the rounding of roughness and metalness (it moves each pixel of the machine at High, so `highident` is regenerated and the owner looks at every part), and the program variants that each patch adds (GFX-05). The gain is not measured and has a ceiling: the parts that move (fans, panels, strips) cannot merge whatever their material. The look is the product at High (graphics priority, `art-style.md`) and phone cost no longer constrains a decision (TODO, 2026-11-15), so the rewrite is not worth its risk now. Take it up again if a profile shows High limited by the machine's material count (the share of the two uniform functions in the profile), and then start with Low, which has no `highident` to keep.

What stays unmerged on the machine: meshes that are named or have `userData`, glow, fade or are transparent, are owned by a writer (`own`, `PartSkin`), are instanced or skinned or morphed, are mirrored, sit directly under the root, or are under `skip`. Shared materials differ by colour, roughness and metalness only, so they read those from vertex colours. Emissive and mapped meshes do not share a program, so "one draw" is one draw plus its emissive draw.

Measured:

- Maxed sandbox machine: 1,440 meshes to 724, and 808 materials to 436 (figures from the retired overhaul plan, no SHA stated).
- Menu at Low, machine: 487 meshes to 238, 239 materials to 102 (same doc).
- Per-part and per-case draws after merge: not measured at `03fe0bc`. The case had 462 meshes and about 950 draws in Build my PC (geo run at `bfe11c6`).

**Repeated meshes left after the merges (LPC3 count, 2026-11-14, `repeats.test.ts`, `REPEATS_DUMP=1` lists them).** Equal meshes (same vertices, size and look) that draw more than 4 times, High, maxed machine plus room, 942 draws in all:

| Where   | Sets | Draws to save | Largest sets                                                                                                                        |
| ------- | ---- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Machine | 11   | 60            | 6 perforated tray floors, 8 merged pieces of 1,836 vertices, 6 fans of 120 mm (4 meshes each), 8 + 6 + 6 see-through or cable boxes |
| Room    | 3    | 18            | 10 meshes under `tray`, 6 under `router`                                                                                            |

A set of 16 merged case pieces is gone: each mesh that no ray stops at (`seeThrough`) had its own ray function, and `mergeSiblings` keeps different ray functions apart, so none of them merged. They now share `NO_RAY` (`pick.ts`): the maxed machine draws 640 meshes near, was 678. Any new "no ray" mesh must use `seeThrough` or `NO_RAY`, never a new function. The 18 standoff marks of the tray were one quad a position; they are now one mesh a word (`mounts`, `casetray3d.ts`): 628 draws near. The empty drive trays and the Velcro straps were groups of their own, and `mergeSiblings` merges by parent; their meshes now go straight into the cage and the tray group (`driveCage`, `trayDetail`): 611 draws near. Rule: a still sub-assembly that nothing finds, moves or fades alone adds its meshes to its parent, not a group.

So instancing can save at most 78 draws. The six fans carry the most vertices (24,288 each, merged); they are in six part scopes (`userData.id`), which fade and outline alone, so an instanced set needs a per-instance fade first. The test holds the count: it may only fall.

**Decision (MACH-02, 2026-11-16): merge a set that shares one scope, at every tier; build no per-instance pick or fade.**

- The count was high: 12 of the machine's "draws" were the pick boxes of the empty bays and slots (`trayHit`, on the undrawn layer). `repeats.test.ts` now counts drawn meshes only, as `highident` does: machine 44, room 18.
- The room's sets each sat in one scope: the key rack's 10 hooks (`tray`), the router's 6 vents, the mailbox. `mergeWithin` already took them at Low; it now takes them at every tier. High: `tray` 16 draws to 1, `router` 24 to 11, `mail` 8 to 2 (34 draws less; room sets left: 4 draws, five small meshes straight under the room's root at x -4450 to -3970, which no merge by parent takes). A High room shot at 14:00 matches the old one (router crop L .069 to .070); the room links 6 programs more (182 to 188), which MACH-01's shared material takes back.
- The machine's sets are left: the fans (20 draws), a flat quad in each of the 8 parts `dev23` to `dev30` (7), 8 merged 1,836-point pieces in 8 groups (7), the fan plugs on their cables (5) each sit in their own part scope, which picks, outlines and fades alone, and the fans' rotors spin. Instances of them need an id map for the pick, an opacity per instance in a patched material, and a sync of each rotor's matrix: a lot of new code for 39 draws of about 600, and the stand-ins already join them at a distance (MACH-06). The case's 6 perforated tray floors (5 draws) keep their perforation material, which no merge takes; MACH-01's one material is where they join.

## The scene pass on the CPU

Measured 2026-12-24 (RTX 5080, Chrome, 1920x1080, no frame limit, `bench:3d --only "room idle,board idle"`, two interleaved rounds against `51384415` on two dev servers).

**Where the time goes (High, room idle, the whole frame).** `renderScene` 69 %. `setProgram` 55 %: the uniform upload 31 %, the lights' structures 19 %, `refreshMaterialUniforms` 8.5 %. `updateMatrixWorld` 8 %, `projectObject` 7 %, the shadow casters' scan (`walk`, `shadowcasters.ts`) 5 %. A frame drew 448 meshes with 354 materials: 329 materials draw one mesh each, and 113 of them are the machine's painted sheets (labels, dies, perforated panels), each with its own texture. So the cost is the count of materials, not the count of draws.

**Done (`stillFrames` in `drawsort.ts`, called by `createStage`).**

- The opaque draws go in program order (`byProgram`; `ProgramRanks` ranks the materials after the first frame, then each 32 frames). Program changes a frame: room view 196 to 76, board view 243 to 62. **Not at Low** (every rank is 0 there, which is three's own order): the machine has faces at one depth (a header's pins on its floor, an M.2 screw's head), and the later draw wins. Low's case shade gives the lit materials a program of their own, so the program order turned those pairs round (dark pins in the board view). At High each such pair is in one program, so its order stays; the shots of the room, the board and the CPU match.
- The scene keeps its matrices (`keepWorldStill`, `stillworld.ts`): three's own update of the scene composes and multiplies only what moved. Its samples in the profile: 217 to 15 of 3,500.
- High merges what Low merged: the architect lamp (16 draws to 4), the monitor's body (32 to 12) and the router's lights (36 to 14). High's fingerprint (`highident`) changes; the shots match (mean difference 0.38 of 255, the film grain).

| View, tier       | Scene pass CPU ms | Calls      | fps            |
| ---------------- | ----------------- | ---------- | -------------- |
| Room idle, High  | 7.63 to 6.72      | 475 to 423 | 103.6 to 116.4 |
| Board idle, High | 10.40 to 7.69     | 642 to 614 | 74.6 to 94.7   |
| Room idle, Low   | 5.69 to 5.62      | 509 to 509 | 150.0 to 150.8 |
| Board idle, Low  | 6.14 to 5.99      | 638 to 638 | 134.0 to 137.6 |

Low does not gain (measured with the program order on; Low now has the kept matrices only): its Scene pass takes 4.5 to 4.9 ms on the GPU, and the CPU time of the pass (5.6 to 6.1 ms) is mostly the wait for it. A slow CPU may show the gain; it is not measured.

**The lights' blocks (`lightblocks.ts`, 2026-12-25).** three keeps the lights in the uniforms of each program, in view space: when the camera moves, each program takes each field of each light again. Now each array of lights and of shadow matrices is a std140 uniform block, with one buffer for all the programs, filled once a render and only if a value changed. High, 2560x1440, camera in motion, GL calls a frame: `uniform3f` 3,285 to 110 (room), `uniformMatrix4fv` 1,493 to 539 (room) and 1,603 to 633 (board). The scene target is the same at the room, the board and the CPU, day and night: 0.01 % of the pixels differ, by rounding.

- The patch is on three's shader chunks, for all renderers of the page. So make each renderer with `litRenderer` (`litrenderer.ts`), also a small one: a plain `WebGLRenderer` draws no light.
- `threeparts.ts` types the parts of three that its types leave out. `threeparts.test.ts` holds three's version: on a new three, read the listed files again first.

**The short way to draw (`fastdraw.ts`, 2026-12-25).** three draws a mesh the first time. What it did is kept: the program, the material's values, the vertex array. While nothing that three looks at changes, the next draws send only what differs. All but 15 to 30 draws a frame go this way. High, camera in motion, a quarter of the resolution (so that the CPU sets the frame rate), off and on in turn on one page, with other work on the machine: median frame 8.8 to 6.4 ms (room), 17.2 to 12.8 ms (CPU), 23.3 to 11.2 ms (board); Scene pass on the main thread 6.4 to 4.4, 4.1 to 3.0 and 9.5 to 4.5 ms. The scene target is the same bit for bit, day and night.

- A changed `material.version`, texture, `side`, geometry, attribute or index gives the mesh back to three for one draw. A fade, a glow, a colour or a map's strength (`SOFT` in `materiallook.ts`) goes the short way.
- three always draws: sprites, skinned or morphed meshes, wireframes, physical materials with rare effects, a render to the canvas, a scene with fog or clipping planes.
- three also draws the first mesh that it sees with a camera: it sets the camera up there.
- Do not call `gl.useProgram`, `gl.bindVertexArray` or `gl.uniform*` past three inside a render: `fastdraw.ts` does not hear it.

**The walks over the tree (2026-12-25).** `syncWorld` compares 10 numbers an object, not 26: a hook on `Object3D.updateMatrix` tells of a compose between two syncs. The shadow casters' scan does not read a caster that `syncWorld` did not place again. `findById` stops at the object it looks for. On the live scene, with cold caches, `syncWorld` takes 0.58 to 0.22 ms (room) and 0.81 to 0.76 ms (board).

**One walk for a draw (`flatdraw.ts`, 2026-12-29).** The walk of `syncWorld` also writes down what shows and what casts. three's own walk and the shadows' scan read these lists, so a draw walks the tree once, not three times. The drawn list and its order are the same. For three, the list takes the place of the scene's children for one read: its first object gives the children back as soon as three asks whether it shows. What is under a hidden object is brought up to date in one of 8 draws, and in the draw that shows it.

**A bench with no frame limit stalls (2026-12-26).** On the test machine, frames of 100 to 800 ms come also in a still room, with and without the changes above. The main thread waits for the GPU process, and the graphics card has no work. The cause is not found. With no frame limit, more frames a second bring more of these stalls. So compare stalls with the display's frame limit on (`--no-vsync-off`).

**Not done, measured.**

- **Low's stand-ins join nothing across materials.** `caseShaded` adds `|case` to the program key of each lit material of the Low machine, so `materialKey` gives null and a stand-in made later joins only the meshes of one material object. With `|case` left out of the key (`PURE` in `sharing.ts`), the room view at Low drew 377 meshes, not 510 (the machine 236, not 361). But two things changed in the shots: the cable under the monitor went dark in the room view, and a row of pin tips lost its glint in the board view. The cause is not found. It is the largest cut left at Low.
- **An atlas for the machine's painted sheets** (MACH-01, above): 113 materials of one mesh each at the room view. This is where the material count is, and a job of its own.
- **A cull of meshes under a pixel**: 12 draws at the room view (status lights), so no.

## Cheap materials (Low)

`cheapMaterials` (`src/core/render/three/cheapmaterials.ts`) runs at Low only, and on the room only (`cheap` in `three/world/build.ts`).

- **The machine keeps High's materials at Low** (2026-11-15). Its metal reads by reflection: as Lamberts the case interior drew near black and the RAM boards plain green. The GPU time is the same on the bench machine (RTX 5080, 2560 x 1355, board idle: 5.5 ms with Lamberts, 5.2 ms with PBR; the frame is CPU-bound). Not measured on an integrated GPU.
- **Case shadow** (`caseshade.ts`, Low's machine only): Low draws no shadow map, so each spot light is scaled by the face of the case's box its ray leaves through (`CASE_PASS` in `machine/consts.ts`: glass side 0.75, top filter 0.2, steel 0). One ray-box exit a light, no texture. Point lights (the case's own RGB) are not shaded.

- A `MeshStandardMaterial` that is neither patched nor lightmapped becomes one `MeshLambertMaterial` (`lambertOf` in `lambert.ts`, `cheapOf` in `cheapmaterials.ts:53`). Only these become Lambert.
- A Standard that is patched or has a `lightMap` stays Standard (`isPatched(m) || m.lightMap`, `cheapmaterials.ts:57`). The room's 12 lightmaps therefore stay Standard at Low. On these kept Standards, it strips `normalMap`, `roughnessMap`, `metalnessMap`, `aoMap` and `bumpMap` (`cheapmaterials.ts:8`).
- The source Standard is not disposed (`cheapmaterials.ts:53-67`). Three.js drops a program only when its material is disposed or rebuilt.
- At Low the room probe takes no bounce, and is captured again only when the room's light changes (`probePlan` in `cheapmaterials.ts`, `lightKey`). A probe kept from before the lamp cap lit the case's back wall a half brighter than High's.
- Mesh counts do not change. The swap changes programs. Its effect on material counts is not checked.
- **`pbr` stays (decision, 2026-11-16, MACH-04).** The machine's merge keeps High's PBR patch at Low. Low must read as High: without `pbr` Low drew about 33 % darker, and the GPU time is the same. The `KEEP_SPEC` flag is gone: the machine never takes the Lambert swap, so the flag did nothing.
- **Low VRM fins accepted (2026-11-16, MACH-05).** Real-GPU shots (`shot-case.mjs --part vrm` and `--part cooler`, RTX 5080, 14:00) show the same sink at Low and High: the same fin count, the anodised gradient and the fan shrouds. Only the edges differ (Low has no MSAA). The machine keeps High's materials at Low, so the fins cost the same draws as at High. No change.
- **Metals** (metalness above `NON_METAL`, 0.1): the Lambert reads `metalColor`, mixed toward the dark-metal range (`DARK_METAL`, `#2a2d32` to `#4e5360`) by the metalness. Warm metals (`warmMetal`: copper, brass, gold) keep their colour. Paint and plastic keep theirs. These names are in `three/lambert.ts`. The pump cap uses `NON_METAL` at Low instead of a dark metal, so the brushed face stays a Lambert of its colour.
- **Palette meshes at Low** (`palettePatch(sh, low, keep)`, `LOW_FRAG` in `palettematerial.ts`): a merged palette mesh also draws as a Lambert: no specular, colour `lowMetal` (the dark-metal mix, warm metals kept), metalness 0. A black plug stays black. High keeps the PBR patch. The machine's merge (`mergeSiblings` with `pbr`) keeps the PBR patch at Low too: its metal reads by reflection, a Lambert case interior drew near black (L 0.002, High 0.009; now 0.014), and the GPU time does not change (5.4 ms a board frame at 2560 x 1355).
- **Merge guard at Low**: `mergeSiblings` takes `byLook` at Low, so a warm metal (`lookOf`: metalness above 0.5 and warm) merges only with another warm metal.
- **Coarser meshes** (`byDetail`): the cooler's heat pipes go from 220×16 to 40×8 segments and its coils from 339×6 to 48×6 (`cooler3d.ts`, `three/cooler/`). The NVMe label is one flat quad over the packages at Low (`nvme3d.ts`).
- **Tests**: `cheapmaterials.test.ts`, `merge.test.ts`, `mergelook.test.ts`, `lowdetail.test.ts`, `materials.test.ts`, `buildmode3d.shared.test.ts`. High's geometry and placement are pinned by `highident.test.ts` against `highident.expected.json`. Its materials are not. The Low cuts that matter for keeping metal or weave are pinned by `lowkeep.test.ts`.

Effect, measured on the RTX 5080:

- Low has more compiled programs than High: 203 to 206 against 127 to 134. The cause is not tested. The leading estimate is that the source Standard programs stay in the renderer cache.
- Low is faster than High: room idle 4.3 ms GPU against 9.0 ms, with 930 against 968 calls.
- Possible cuts (not done): fold Physical into Standard; move AO to vertex colours so Low can still swap; dispose Standard after the swap.

Code inventory (grep, `03fe0bc`): 20 Standard sites, 533 `mat()` calls (on 440 lines) in the 37 production files that import `mat` from `materials.ts` (`rg -o '(^|[^\w.])mat\('` over non-test `src/`), 3 Physical, 1 Lambert, 11 Basic, 13 `ShaderMaterial` plus 1 Raw, 14 patch definitions.

## Textures

- There is no atlas and no Draco on main. Both shipped GLBs are meshopt files (`npm run bake:models`, docs/3D_STYLE.md "Size and compression rule") and carry 0 textures.
- **KTX2 in models (KTX1).** `gltf.ts` `ktx2Support(renderer)` gives the `GLTFLoader` a `KTX2Loader` (`createRenderContext` calls it; the first context wins). The loader's code is its own chunk. The Basis transcoder is served from `public/basis/` (a copy of three's, 585 KB; `gltf.test.ts` fails if it differs, so copy it again after a three upgrade) and loads with the first KTX2 texture. `loadModel` gives null when a texture of the model did not load, so the part keeps its primitives. KTX1 (this loader) is a prerequisite: it must be in place before any `.ktx2` file is added. No model carries KTX2 yet; the baked maps below load with their own `KTX2Loader` (`baked.ts`).
- **Baked maps (ASSET-06, ASSET-07, 2026-11-15).** `public/tex/` holds 20 KTX2 files and a manifest, made by `npm run bake:tex` (`tools/bake/textures.mjs`): a headless page runs the game's own seeded painters and the script encodes them with `ktx2-encoder` (Basis in wasm, a dev dependency; no system tool). The set: `part-brushed`, `part-grain` (256²), `cooler-brushed` (512²), and the city's `stucco`, `paving`, `asphalt`, `grass`, `bark` as a colour map and a normal map each. Colour is ETC1S, normal is UASTC with zstd, all with mips, flipped in y. `baked.ts` `loadBaked(renderer)` loads the set at boot; the first build waits for it. A painter asks `bakedTex(key)` and paints its canvas only when the key is absent (no file, a failed load, no DOM, `?nobaked`), so the painters stay the source. Since ASSET-05 (2026-11-16) the set also holds the room's board (`room-oak`, 512², `smokedOak`: the desk top and the bookcase), its floor (`room-planks`, 1024²), each with its normal map, and its rug (`room-rug`, 1024×768, also its bump map). The walls' plaster ships its relief and its sheen (`room-plaster-n`, UASTC; `room-plaster-r`, linear ETC1S; 512²). It has no colour map since 2026-11-16: the old one moved a texel 2 levels of 255 at most, so the material holds the paint (`WALL`, set as `color`, since `mat()` would move this grey to the parts' grey ladder); the wall's colour in a shot did not change (0.1 of 255). Size: 3.0 MB on disk; on the GPU 34.0 MB as RGBA8 with mips becomes about 8.5 MB (this RTX takes each as BC7, one byte a texel). Not baked, by decision: the 256² `weave` and veneer `oak` maps (each call has its own tint and strokes, and all of them are under 1 MB). The city's colour maps stay raw sRGB in a linear file, because their material decodes them (`DECODE_SRGB`). Not baked, by decision: the perforation sheets (128×222, alpha-tested, 0.15 MB). After a change to a painter, run `npm run bake:tex` again; `baked.test.ts` checks the manifest against the files.
- Runtime canvases carry the other maps: 64 to 512 px, art tiles up to 2048 px. Anisotropy is the `filtering` option (default 8). An art tile that no view needs stays on a shelf (`artshelf.ts`, 340 MB; none on a computer with little memory). Large tiles bake one by one, some frames apart (`FRAME_PX`, `bakequeue.ts`).
- Texture counts (`renderer.info.memory.textures`): High 265, Low 219 in the main scenario. Counts are per page, not per view. Textures in MB and VRAM are not measured. No tool reports them.
- **Lightmap size and budget.** 12 maps at 1033 × 1245 (`public/bake/room/manifest.json`), RGBM. 12.0 MB on disk (PNG). Unpacked RGBA8 on the GPU: 12 × 1033 × 1245 × 4 bytes = 58.9 MiB. Compressed to 1 byte a texel (BC7 class): 15.4 MB, under the Dev Lead's 16 MB lightmap cap. A lamp cap (Low) loads 3 more maps, the capped lamps' direct light (0.5 MB on disk, 14.7 MiB unpacked): 15 maps would be 19.3 MB compressed, over the cap, so pack them tighter before compression ships. The game ships PNG, not compressed (`src/features/room/light.md`, Size and budget).

## City culling and the Firefox occlusion gate

Culling layers, in order. Before them all, layer 0: the buildings, the trees, the parts of both, the streets and the parked cars that no point of the window's glass sees are not built, at any tier (`outside/seen.ts`; `src/features/room/light.md`, "What no eye can see").

1. **Frustum, per mesh** (three.js bounds). Room, machine and city.
2. **`Sweep.cut`** (`outside/sweep.ts`). Each city mesh draws only the run of pieces from the first to the last one the frustum touches. A sweep run still draws the whole run.
3. **Car cut** (`cars.ts`). Moving cars use `reach()` (`carCull.ts`) on each route. Parked cars use 48 m cells with a per-car test (`carParked.ts`). On a frame that draws the sun's map, a parked car or a ring piece is placed when the eye's frustum or the sun's shadow box holds it (`Fleet.park`, `Sweep.cut`, `also`).
4. **Occlusion query** (`outside/sight.ts`). One `ANY_SAMPLES_PASSED_CONSERVATIVE` query on the window quad. While the eye is still and the answer says hidden, the city is not drawn.
5. **Two layers at Low and Medium** (`citystill.ts`). For a still eye only what moves is drawn on each frame, over a picture of the rest ([lod.md](lod.md), "The city at Low"). High draws the city on each frame (`EVERY`; each 2nd over about 100 frames a second, `RAPID_EVERY`, with the work shared by both: `cityflow.ts`; `src/features/room/light.md`, "A picture over some frames").
6. **Window-box crop** (`view.ts`, `setViewOffset`). The city camera is cropped to the window's screen box.

**Low city cuts** (this branch, code at `384106a`; [lod.md](lod.md#the-city-at-low-outside)). At Low, every building ring past 300 m is merged into one mesh, street cells are 96 m, and `lowfacade.ts` / `detail.ts` apply. Car distances at Low are 100 m (full model) and 350 m (clip); a far car drives by its own fixed key (`share`), so none blinks. Window-avenue cars clip at 900 m (`CLIP_AVENUE_LOW`, `cars.ts`; CITY-07). Every car distance runs from the window's point (`GRID.av0`), not the eye. Firefox Low takes the same cuts as Chrome Low (CITY-05: its old gate is gone, the numbers are in lod.md). High has none of these cuts.

**The Firefox gate.** `sight.ts` reads the query only two frames after it ends (`age >= 2`). The code comment says Firefox blocks on a query that is not done. The gate has three effects:

- The answer is always late. A tiny window sliver can keep the whole city drawn.
- The answer counts only while the eye stands still. Any eye move clears `hidden` and redraws at once, so nothing pops.
- With a lost GL context, no call reaches the GPU.

There is no browser sniffing. Buildings hidden behind others are not a draw-time test: they are never built (layer 0 above).

Firefox numbers (desktop geo run, 4K, `bfe11c6`):

- Cutting 570k triangles at the same draws did not help. Chrome Low 9.2 to 10.5 ms, Firefox Low 19.4 to 22.3 ms. The gap is inside Chrome's about 3 ms noise.
- Hiding the city helped Firefox: Low −2.3 ms, Medium −5.9 ms. It also removed about 100 draws, so the cause is not split.

## Debug toggles (`?debug`)

The overlay is in `src/app/debug/` (`overlay.ts`, `controls.ts`, `city-layers.ts`, `stats.ts`). The toggles exist only with `?debug`. Nothing they set is saved. **Auto** turns them all off.

| Toggle         | Hides                                                                      | How                                                         |
| -------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Hide city      | the whole city                                                             | window quad `visible = false`, so `outsideDraws()` is false |
| Hide machine   | the machine root                                                           | `setRootHidden`                                             |
| No city lights | lamps, windows, sign light, glow, emissives                                | lamps hidden, sign layer moved, `key = -1`                  |
| No buildings   | buildings only                                                             | moved to layer 30                                           |
| No trees       | street and park trees only                                                 | moved to layer 30                                           |
| No streets     | streets and the land under them                                            | moved to layer 30                                           |
| Freeze city    | clock stops: traffic, leaves, clouds, steam                                | `off` flag                                                  |
| No cars        | cars and signal lamps                                                      | layer 30                                                    |
| No city sky    | sky dome                                                                   | layer 30                                                    |
| No glow        | glow chain                                                                 | `key = -1`                                                  |
| No steam       | steam mesh                                                                 | layer 30                                                    |
| No mirror      | room in the glass                                                          | `key = -1`                                                  |
| City 1x        | not a hide: draws the city at 1 px per screen pixel instead of `SUPER` (2) | `flat` flag                                                 |

Notes:

- Layer 30 (`HIDDEN_LAYER`) is used so sweep writes to `mesh.visible` do not undo a hide. Hidden objects stay in the scene. Whether their CPU cut work still runs is not verified.
- `No buildings`, `No trees` and `No streets` each hide alone (`view.ts` `parts.buildings`, `parts.trees`, `parts.streets`).
- `view.off` takes `lights`, `glow`, `freeze`, `flat` and `mirror` (`view.ts` reads `this.off.has('mirror')` and zeros the room in the glass).
- Hide city may not subtract the city triangle count. The stats overlay still reported about 868k city triangles with Hide city on (Razr sweep).

The stats overlay shows fps, average and p95 frame time, draw calls, and city triangles and calls. City triangles are an estimate from mesh draw ranges (`city-layers.ts:36`).

## Measurement and tools

| Command               | File                     | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run bench:play`  | `tools/bench-play.mjs`   | Plays a player's own save (`<save.json>`) with every PC on, against a server that already runs (`PORT`, `vite preview` for the optimized build), and reports the frames that the player sees, the slowest first. Flags are in the file's header.                                                                                                                                                                                                                          |
| `npm run bench:3d`    | `tools/bench3d.mjs`      | Plays the idle views, the flights, the door, the hover, a cable, a lifted part and the running machine with the real pointer. Reports frame times, GPU time per pass, scene and shadow passes per frame, draw calls, programs, textures (count), CPU time per part, rebuilds and hot functions.                                                                                                                                                                           |
| `npm run flame`       | `tools/flame.mjs`        | Flame graphs of a view (`--scene room,board,cpu,running,orbit`): the page, its workers, the compositors and Chrome's GPU process, with each freeze in time order and the thread that held it. Writes an HTML page per scene and a trace for ui.perfetto.dev. It measures an empty page first: when that page freezes too, the PC is the cause (a running `nvidia-smi` is enough).                                                                                         |
| `npm run bench:4k`    | `tools/bench3d.mjs`      | 2560x1355 at DPR 1.5, Medium, `room night hover`.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `npm run bench:modes` | `tools/bench-modes.mjs`  | Same runs in Firefox (`--firefox`) or on a phone profile; `--query "citycuts=…"` sets the page's query. Reports only.                                                                                                                                                                                                                                                                                                                                                     |
| `npm run shot`        | `tools/shot.mjs`         | Headless Chrome on the real GPU (`--firefox`: Firefox). Flags: `--view cpu\|board\|x,y,z`, `--clip hud`, `--preset`, `--prod`, `--hour`, `--look`, `--query`. Stops if the GL renderer is SwiftShader (unless `SOFTWARE=1`).                                                                                                                                                                                                                                              |
| `npm run animcheck`   | `tools/animcheck.mjs`    | Build my PC's jobs (fit, remove, Undo, swap; `--phases build,remove,undo,fans` adds the heatsink, mount fans, monitor and loop) on each case and board tier, then checks what each leaves behind: parts displaced, turned or hidden against a fresh build, RAM latches, the side panel, refusals. 10 to 30 min; it found the fan and monitor turn bug (2026-11-19). Flags: `--combos`, `--kinds`, `--phases`, `--speed`, `--out`.                                         |
| `npm run stills`      | `tools/stills.mjs`       | Renders parts headless to `public/stills/` with a hash manifest.                                                                                                                                                                                                                                                                                                                                                                                                          |
| (no npm script)       | `tools/bench-costs.mjs`  | Phone sweeps (Razr, Low) used for the toggle numbers above.                                                                                                                                                                                                                                                                                                                                                                                                               |
| (no npm script)       | `tools/bench-groups.mjs` | Wraps the renderer in the page (dev server only, via `window.__board`) and files each draw by group: machine, room, scene, shadow, post, city, mirror, probe, other. It prints a table and writes JSON. Flags: `[out.json] [--device razr-fold-folded] [--preset low] [--views idle,zoom]`. It changes no game code.                                                                                                                                                      |
| (no npm script)       | `tools/shot-case.mjs`    | Opens the sandbox with the assembled machine and frames one device from its own box (`--part cooler\|nvme2\|ram`, plus `--preset`, `--yaw`, `--pitch`, `--fill`). Uses the dev hook `__board.frameSpec` (`three/world/devhook.ts`), which sets the view with `jumpRaw` and skips the room clamp. Any flight or input turns the clamp back on. The hook is dev only: `devhook.test.ts` checks that the prod source has no `jumpRaw` or `frameSpec` outside the DEV object. |

`bench:3d` flags: `--preset High|Low`, `--only "a,b"` (scenario names such as `room idle`, `board idle`, `cpu idle`, `door first open`, `running room`, `room night hover`), `--size`, `--dpr`, `--gpu <regex>`, `--need-timers`, `--no-profile`, `--baseline old.json`, `--lowpower`, `--set "msaa=4,lights=8"` (graphics options over the preset's, for the cost of one option). A portrait screen (a phone) skips `room night hover`: there the overview does not hold the case. It starts its own dev server on port 5197. `shot` uses port 5199. Both take `PORT`.

`bench:3d` does not run the city toggles. It loads `?3d`, not `?debug`.

City GPU cost on the RTX 5080 (2026-12-23, 2560x1355 at DPR 1.5, High, vsync on at 160 Hz, the 60 fps limit, frame times of the drawn frames over 5 s): the picture's target is about 6200 x 4000 with 2 samples, and a repaint costs 5 to 8 ms of GPU. The target does not resolve its depth (`resolveDepthBuffer: false`, `picture.ts`): nothing reads it, and the resolve copied the depth of the whole target on each repaint. Before: a zoom with the window on screen drew 53 fps with 78 late frames, the look out of the window 54 fps with 67. After: 60 fps and no late frame in both. With no fps limit the same views went from p95 38 to 44 ms to p95 25 ms. The target grows by whole steps of 256 px (`GROW`), so a zoom toward the window makes a new target a few times, not on each frame. What is left is the fill of the supersampled picture (about 5 ms at this size; 1.7 ms at City 1x).

Last RTX 5080 run (`03fe0bc`, Chrome / ANGLE D3D11, GPU timers on, Auto-adjust off):

| View            | High GPU ms | High calls | High programs | Low GPU ms | Low calls | Low programs |
| --------------- | ----------- | ---------- | ------------- | ---------- | --------- | ------------ |
| Room idle       | 9.0         | 968        | 127           | 4.3        | 930       | 203          |
| Board idle      | 7.9         | 891        | 127           | 3.9        | 866       | 203          |
| CPU idle        | 2.8         | 163        | 127           | 0.6        | 130       | 202          |
| Door first open | 9.7         | 1,057      | 128           | 4.4        | 923       | 203          |

Room idle, High: 1,715k triangles drawn, 3.16 shadow maps per frame. Low: 1,611k triangles, no shadow maps. GTAO takes about 0.5 ms of High room time (half size, bilateral upsample). Medium runs GTAO at half size too, about 0.2 ms. Low has no GTAO.

The occlusion's own costs (`postao.ts`, 2026-12-25, integrated AMD Radeon, Medium, 1920x1080, before to after): the denoise 4.4 to 2.2 ms in the room (a neighbour off the pixel's plane by `depthPhi` has no weight, so its normal is not worked out), the picture's copy and the blend 5.0 to 2.9 ms (one draw, not two). This GPU shares the system's memory, so the bytes a pass reads and writes set its time: a target has only the channels it needs.

**A GPU time on a fast card is not the GPU's work.** The timer of a pass runs from its first command to its last. On the RTX 5080 the page sends the scene's draws slower than the card draws them, so the card waits inside the pass: the Scene pass read 5 ms at 2560x1440 and still 5 ms at 160x90. To read the true cost, queue other GPU work before the frame (twenty occlusion passes), so the draws wait for the card. Scene, High, 2560x1440, then: room 1.2 (day) to 1.7 ms (22:00), board 1.3, CPU die 1.4. The way to a higher frame rate there is fewer draws and state changes, not cheaper pixels.

Program counts are cumulative per page. Textures are the same in every view (the scene is shared).

The city in the window costs 0.7 ms GPU at High and 0.1 ms at Low on the RTX (door first open minus room idle). That is a lower bound.

Razr (motorola razr fold, Low, 485x997 at DPR 2.225, frame time under the 60 Hz cap, `03fe0bc`):

| Setting        | Mean fps | Avg ms | City tris |
| -------------- | -------- | ------ | --------- |
| Base           | 45.8     | 21.9   | 869,016   |
| No city lights | 58.6     | 17.0   | 867,109   |
| No buildings   | 60.1     | 16.6   | 93,679    |
| No cars        | 49.9     | 20.1   | 781,146   |
| Hide city      | 59.9     | 16.7   | 868,338   |
| City 1x        | 41.0     | 26.7   | 871,062   |

The same commit read 16.8 fps in a later bake session. The two sessions are not averaged. The cause is not known.

## Not on main

- **Far-city cards and night-window layer.** Designed, not built. No card path exists for buildings or trees.
- **KTX2 assets.** The loader is in (see "KTX2 in models"); no asset is baked to KTX2 yet, and the painted maps (`rawSrgb`, `DECODE_SRGB`) have no KTX2 path.

## Known gaps

- VRAM is not measured: WebGL has no query for it and no tool here reads it. Texture MB is an estimate only (2026-11-15, maxed sandbox machine, room view, a scratch walk of `__board.scene` materials, each texture counted as RGBA8 with mips): High 193 textures, about 192 MB; Low 179 textures, about 178 MB; none compressed. The estimate leaves out render targets and counts one-channel maps as four. `renderer.info` gave 226 and 188 GL textures.
- Model and KTX2 assets: `mouse.glb` holds no texture (0 MB); its geometry is about 43 KB on the GPU (`gltf-transform inspect`). No KTX2 asset ships, so its size is not measured.
- Medium is not benched on the RTX.
- Draws per part and per case after merge are not measured at `03fe0bc`.
- Phone triangle cost with the same draws is not measured.
- Per-ring city cost is not measured.
- The cause of Low's extra programs is not known.
- GL textures rise 5 to 7 about 50 s after boot (218 to 223 to 229). This is not a tier-switch leak: a run with no switch shows the same steps, and `main` does too. Targets are made on first use as game time passes (the `CityGlow` chain of 5 levels starts at night; shadow and depth targets). Not traced further. A long run to check that it levels off is not done. GL buffers stay flat (1567).
- The Razr sessions on `03fe0bc` read 45.8 fps and 16.8 fps. The cause is not known.
- (Fixed, CITY-07 and CITY-08.) Parked cars took the distance from the window and moving cars from the eye: both take it from the window now. A frame that draws the sun's map placed the whole city; it places what the eye and the shadow box hold. See lod.md "The frame of the sun's map".
