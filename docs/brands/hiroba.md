# HIROBA

![HIROBA design sheet](hiroba.png)

Makes motherboards with room to grow: two big cards share the jobs, on a board of a known size ([BRAND_CHOICE](../BRAND_CHOICE.md), section 6). Module: `src/core/render/brands/hiroba.ts`.

## Idea

A town square (hiroba) from above: a house at each corner, four streets, and the open place lit in the middle. The maker sells the place, not the houses.

## Colours

| Role   | Hex       | Note                     |
| ------ | --------- | ------------------------ |
| accent | `#d2c3a5` | pale stone, the place    |
| light  | `#ece6d8` | pale ink on dark         |
| dark   | `#25211d` | warm black ink on light  |
| plate  | `#1a1714` | the ground of its badges |
| body   | `#25211d` | warm slate, the board    |
| trim   | `#d2c3a5` | the stone of the sinks   |

## Type

Wide and open, almost square corners: `s 0.14`, `round 0.12`, `wide 1.16`, `track 0.16`.

## Use

- Its boards are warm slate with sinks, a cover and slots of pale stone (`PLAZA` in `skins.ts`). No standard board is pale.
- Each slot for a big card wears steel armour, so a player can count them in the case.
- Do not make the stone yellow: it must not look like the gold of KAME.
