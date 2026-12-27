# suzume

![suzume design sheet](suzume.png)

Makes frugal processors and cards: a maker over several kinds of part (`maker` on the part, [BRAND_CHOICE](../BRAND_CHOICE.md)). Module: `src/core/render/brands/suzume.ts`.

## Idea

Three sparrows (suzume) in a line: many small ones, and one leads. The parts have many small cores or lanes, a low clock and few watts.

## Colours

| Role   | Hex       | Note                       |
| ------ | --------- | -------------------------- |
| accent | `#e2eaff` | white, the bird that leads |
| light  | `#959aa3` | nickel ink on dark         |
| dark   | `#2a2d32` | slate ink on light         |
| plate  | `#131518` | near-black badge ground    |
| body   | `#959aa3` | satin grey metal, no light |
| trim   | `#b9babf` | aluminium                  |

## Type

Thin, round and lowercase: `s 0.13`, `round 1`, `wide 1.02`, `track 0.12`, `xh 0.72`, soft ends.

## Use

- Flock 4: engraved on the grey lid, one small block over each core (`cpulook.ts`).
- Wing 32: on the backplate (`gpuback3d.ts`), under 32 blocks of fins (`wingcooler3d.ts`).
- Do not light a suzume part. Do not change the order or the sizes of the birds.
