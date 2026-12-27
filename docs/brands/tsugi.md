# tsugi

![tsugi design sheet](tsugi.png)

Sells second-hand parts, tested and sold on: a maker over several kinds of part (`maker` on the part, [BRAND_CHOICE](../BRAND_CHOICE.md)). Module: `src/core/render/brands/tsugi.ts`.

## Idea

To mend (tsugi): a broken plate that was put together again. The seam is what you see. The parts are old, cheap and honest: they say how long they last.

## Colours

| Role   | Hex       | Note                     |
| ------ | --------- | ------------------------ |
| accent | `#7fb8a4` | verdigris, the seam      |
| light  | `#b9babf` | pale ink on dark         |
| dark   | `#1f2624` | green black ink on light |
| plate  | `#141a18` | the ground of the tag    |
| body   | `#4a524f` | worn metal               |
| trim   | `#7fb8a4` | the seam round a part    |

## Type

Low and round, all small letters: `s 0.15`, `round 0.6`, `xh 0.72`, `track 0.08`, soft ends.

## Use

- The part itself is the old maker's, with the old maker's name on it. tsugi adds two things (`mend3d.ts`): the mended seam and a small tag.
- The seam is lit while the machine runs. It goes out when the part is near its end (`DIM_AT` in `usedParts.ts`).
- Do not make the seam gold: it must not look like KAME.
