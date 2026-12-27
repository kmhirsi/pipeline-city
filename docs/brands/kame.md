# KAME

![KAME design sheet](kame.png)

Makes towers and drives that last: a maker over several kinds of part (`maker` on the part, [BRAND_CHOICE](../BRAND_CHOICE.md)). Module: `src/core/render/brands/kame.ts`.

## Idea

A tortoise (kame) from above: a shell in thick plates, the middle one gold. The parts are simple and heavy, and they fail less often.

## Colours

| Role   | Hex       | Note                          |
| ------ | --------- | ----------------------------- |
| accent | `#d4af5f` | gold, the plate in the middle |
| light  | `#b9babf` | aluminium ink on dark         |
| dark   | `#1d1e22` | charcoal ink on light         |
| plate  | `#1d1e22` | charcoal badge ground         |
| body   | `#4e5360` | gunmetal                      |
| trim   | `#d4af5f` | gold, one plate or one line   |

## Type

Heavy capitals with small round corners: `s 0.2`, `round 0.25`, `wide 1.06`, `track 0.1`.

## Use

- Rock tower: cut into the gold plate that joins the two towers (`cooler/towerParts.ts`).
- Shell S: on the label over a gold line (`ssdlabel3d.ts`), with a gold tab on the tray (`rack/caddy.ts`).
- One gold piece on each part, no more.
