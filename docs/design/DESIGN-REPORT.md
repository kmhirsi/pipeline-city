# Design report: pipeline-city

> [!WARNING]
> **Needs work.** pipeline-city: grade **D** (63 / 100).
> Failing: too many or near-duplicate colours; lengths off the scale; inline styles.
>
> - Merge near-identical tokens, starting with --c-shade and HOLE.
> - Replace hand-written space values with the declared space tokens (0, 4.3, 5.9, 6.4, 6.4, 7.9, 8.5, 12.8 px).
> - Replace the hand-written colours that match a token: #ffffff → powerColor, #05070c → shade, #2a2d32 → VENEER.

Generated 2026-12-28 at `e3fa7a9c4` by `delamain design`. The full spec is in `design-spec.json` next to this file. The sections below follow the UI view of the Delamain Web UI.

## Summary

|                     |                                                                                |
| ------------------- | ------------------------------------------------------------------------------ |
| Kind                | visual                                                                         |
| Surfaces            | Canvas or WebGL drawing (927), Web (CSS and markup) (344)                      |
| Files read          | 1245 of 3993 (1230 tests, docs, fixtures and other non-product files left out) |
| Design values found | 7664                                                                           |
| Tokens              | 148 colour, 9 space, 0 radius, 3 size, 0 font                                  |
| Distinct colours    | 208                                                                            |
| Design docs         | -                                                                              |

## Sections

| Group       | Section                                       | State           | Open             |
| ----------- | --------------------------------------------- | --------------- | ---------------- |
| Identity    | [Mark](#mark)                                 | 🟡 Partly found | 1 gap            |
| Identity    | [Wordmark and lockups](#wordmark-and-lockups) | 🟡 Partly found | 1 gap            |
| Foundations | [Colour](#colour)                             | ❌ Failing      | 4 findings       |
| Foundations | [Type](#type)                                 | ✅ Complete     | -                |
| Foundations | [Space and shape](#space-and-shape)           | ❌ Failing      | 1 finding        |
| Expression  | [Components](#components)                     | ⚠️ Needs work   | 1 finding, 1 gap |
| Expression  | [Motion and sound](#motion-and-sound)         | ✅ Complete     | -                |
| Expression  | [Words](#words)                               | 🟡 Partly found | 1 gap            |
| Files       | [Assets](#assets)                             | ✅ Complete     | -                |
| Exceptions  | [Exceptions](#exceptions)                     | ❌ Failing      | 1 finding, 1 gap |

## Checks

|     | Check                                         | Weight | Score | Finding                                                                                                  |
| --- | --------------------------------------------- | ------ | ----- | -------------------------------------------------------------------------------------------------------- |
| ✅  | The UI code can be read                       | 10     | 100   | Read Canvas or WebGL drawing, Web (CSS and markup).                                                      |
| ⚠️  | Design tokens are declared                    | 20     | 90    | 148 colour tokens, 9 spacing tokens, 0 radius tokens, 3 type-size tokens, 0 font tokens.                 |
| ⚠️  | Colours come from tokens                      | 25     | 70    | 70% of 3611 colour uses go through a token (1083 hand-written colours).                                  |
| ❌  | The palette is small and distinct             | 10     | 0     | 208 distinct colours after merging shades closer than ΔE 2.3; 115 near-duplicate token pairs.            |
| ❌  | Spacing, radius and type sizes follow a scale | 10     | 19    | 1% of 2217 lengths use a token; 1366 hand-written lengths sit off the 4-step grid or the declared scale. |
| ⚠️  | No copy-pasted rules or components            | 10     | 77    | 173 duplicates among 3589 style rules and 1134 components.                                               |
| ❌  | Few inline styles                             | 5      | 6     | 185 inline style values.                                                                                 |
| ✅  | Light and dark themes                         | 5      | 100   | Theme switching found (themed tokens); 18 colour tokens change per theme.                                |
| ⚠️  | Text colours have enough contrast             | 5      | 83    | 12 text and background pairs checked; 2 under 4.5:1.                                                     |
| ✅  | Few font families                             | 5      | 100   | 7 font families named (system-ui, Plex Sans, sans-serif, ui-monospace).                                  |

## Next steps

1. Merge near-identical tokens, starting with --c-shade and HOLE. _(up to +11)_
2. Replace hand-written space values with the declared space tokens (0, 4.3, 5.9, 6.4, 6.4, 7.9, 8.5, 12.8 px). _(up to +9)_
3. Replace the hand-written colours that match a token: #ffffff → powerColor, #05070c → shade, #2a2d32 → VENEER. _(up to +8)_
4. Move inline style values into classes that use the tokens. _(up to +5)_
5. Fold each group of identical rules into one shared class or component. _(up to +2)_
6. Declare the font families as tokens. _(up to +2)_
7. Darken or lighten ink until it reaches 4.5:1 on DARK.bg. _(up to +1)_

## Mark

**🟡 Partly found.** The logo, icon and favicon files the product ships, read from the repo.

<img src="../../public/icon.svg" alt="public/icon.svg" height="48">

- `public/icon.svg`

1 mark file found.

> [!NOTE]
> **Not found: rules for the mark.** The code holds the mark, not how to use it: clear space, smallest size, where it goes, what not to do.
>
> **Next step:** Write those rules into the design doc, next to the mark.

## Wordmark and lockups

**🟡 Partly found.** The product name, set in its own type, beside its mark.

**Pipeline City**, from the page title, set in system-ui, the first font the code declares. Mark: `public/icon.svg`.

> [!NOTE]
> **Not found: lockups.** No mark beside the name, and no rules for how the two sit together, were found in the code.
>
> **Next step:** Draw the lockups the product uses (mark and name side by side, mark alone) and keep them as files next to the mark.

## Colour

**❌ Failing.** Every colour token, the colours used in the code grouped by how close they are, and how text sits on its surfaces.

> [!WARNING]
> **Needs work: design tokens are declared.** 148 colour tokens, 9 spacing tokens, 0 radius tokens, 3 type-size tokens, 0 font tokens.
>
> **Next step:** Declare the font families as tokens.

<!-- -->

> [!WARNING]
> **Needs work: colours come from tokens.** 70% of 3611 colour uses go through a token (1083 hand-written colours).
>
> - `index.html:94`: #000000 (grey-950) ×144
> - `src/app/debug/buttons.ts:5`: #ffffff (grey-50) ×91 → use powerColor
> - `src/core/render/accelart.ts:97`: #05070c (grey-850) ×17 → use shade (ΔE 0.9)
> - `src/features/board/render/three/casekit/maps.ts:90`: #2a2d32 (grey-700) ×11 → use VENEER
> - `src/features/board/render/three/helperboard3d.ts:40`: #131518 (grey-800) ×11 → use --c-studio (ΔE 1.7)
> - `src/features/board/render/three/nvmelabel3d.ts:87`: #111317 (grey-800) ×8 → use --c-studio (ΔE 0.9)
>
> **Next step:** Replace the hand-written colours that match a token: #ffffff → powerColor, #05070c → shade, #2a2d32 → VENEER.

<!-- -->

> [!CAUTION]
> **Failing: the palette is small and distinct.** 208 distinct colours after merging shades closer than ΔE 2.3; 115 near-duplicate token pairs.
>
> - `--c-shade`: --c-shade #0a0a0c ≈ HOLE #0a0b0d (ΔE 0.4)
> - `--c-shade-86`: --c-shade-86 #0a0a0cdb ≈ HOLE #0a0b0d (ΔE 0.4)
> - `--ramp-pause`: --ramp-pause #0a0a0c00 ≈ HOLE #0a0b0d (ΔE 0.4)
> - `--ramp-wide`: --ramp-wide #0a0a0c00 ≈ HOLE #0a0b0d (ΔE 0.4)
> - `RUG_WOOL`: RUG_WOOL #3b3d42 ≈ STONEWARE #3d3e40 (ΔE 0.6)
> - `--fill`: --fill #080a0feb ≈ shade #070a12 (ΔE 0.7)
>
> **Next step:** Merge near-identical tokens, starting with --c-shade and HOLE.

<!-- -->

> [!WARNING]
> **Needs work: text colours have enough contrast.** 12 text and background pairs checked; 2 under 4.5:1.
>
> - `ink`: ink #0d0f13 on DARK.bg #04060f: 1.1:1
> - `--c-ink`: --c-ink #e2eaff on c #6c7aa8: 3.5:1
>
> **Next step:** Darken or lighten ink until it reaches 4.5:1 on DARK.bg.

### Tokens

| Token             | Value                                                                                                                 | Uses | Declared in                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- | ---- | -------------------------------------------------- |
| `MUTE`            | #a6b4da                                                                                                               | 214  | src/features/room/render/three/laptop/screen.ts:32 |
| `ACCENT`          | #3be3ff                                                                                                               | 175  | src/features/room/render/three/laptop/screen.ts:33 |
| `--k-ink`         | #e8eeff                                                                                                               | 163  | src/core/ui/tokens.css:83                          |
| `INK`             | #17191d / #1e2128e0 / #eceff4 / #e2eaff / #ff0000                                                                     | 152  | src/features/board/render/three/hddlabel3d.ts:9    |
| `--k-ink-2`       | #a6b4da                                                                                                               | 143  | src/core/ui/tokens.css:84                          |
| `LINE`            | #2a366a                                                                                                               | 94   | tools/brands/sheet.ts:10                           |
| `--k-cyan`        | #3be3ff                                                                                                               | 93   | src/core/ui/tokens.css:86                          |
| `--warn`          | #ffc247                                                                                                               | 90   | src/core/ui/ui.css:25                              |
| `--bad`           | #ff5a78                                                                                                               | 90   | src/core/ui/ui.css:26                              |
| `--alu`           | #3be3ff                                                                                                               | 76   | src/core/ui/ui.css:17                              |
| `--k-ink-3`       | #7886aa                                                                                                               | 71   | src/core/ui/tokens.css:85                          |
| `--k-line`        | #8296c32b                                                                                                             | 67   | src/core/ui/tokens.css:80                          |
| `--ok`            | #6dffa6                                                                                                               | 64   | src/core/ui/ui.css:24                              |
| `--ld`            | #ffc247                                                                                                               | 63   | src/core/ui/ui.css:19                              |
| `--glass-line`    | #96aaff29 / #96aaff26 / #ffffff24                                                                                     | 57   | src/core/ui/ui.css:28                              |
| `--die`           | #111b46                                                                                                               | 54   | src/core/ui/ui.css:10                              |
| `--c-warn`        | #ffc247                                                                                                               | 51   | src/core/ui/tokens.css:64                          |
| `--c-ink`         | #e2eaff                                                                                                               | 44   | src/core/ui/tokens.css:59                          |
| `--mul`           | #a68bff                                                                                                               | 44   | src/core/ui/ui.css:18                              |
| `--k-line-2`      | #8296c361                                                                                                             | 38   | src/core/ui/tokens.css:81                          |
| `--pin`           | #d4af5f                                                                                                               | 37   | src/core/ui/ui.css:11                              |
| `--k-cell`        | #96afe60f                                                                                                             | 33   | src/core/ui/tokens.css:78                          |
| `--bg`            | #04060f                                                                                                               | 33   | src/core/ui/ui.css:6                               |
| `--glass-hi`      | #ffffff0d / #ffffff0b                                                                                                 | 33   | src/core/ui/ui.css:29                              |
| `--c-shade-86`    | #0a0a0cdb                                                                                                             | 32   | src/core/ui/tokens.css:70                          |
| `--c-mute`        | #a6b4da                                                                                                               | 31   | src/core/ui/tokens.css:60                          |
| `--c-bad`         | #ff5a78                                                                                                               | 31   | src/core/ui/tokens.css:65                          |
| `--k-cell-2`      | #96afe61c                                                                                                             | 29   | src/core/ui/tokens.css:79                          |
| `--st`            | #6dffa6                                                                                                               | 28   | src/core/ui/ui.css:20                              |
| `--c-ok`          | #6dffa6                                                                                                               | 24   | src/core/ui/tokens.css:63                          |
| `--k-plate-solid` | #080a0ff5                                                                                                             | 23   | src/core/ui/tokens.css:76                          |
| `--k-cyan-bg`     | #3be3ff1c                                                                                                             | 23   | src/core/ui/tokens.css:88                          |
| `--k-cyan-line`   | #3be3ff99                                                                                                             | 23   | src/core/ui/tokens.css:89                          |
| `--veil`          | #ffffff0f                                                                                                             | 23   | src/core/ui/ui.css:35                              |
| `--k-line-3`      | #a0b4e199                                                                                                             | 22   | src/core/ui/tokens.css:82                          |
| `--on`            | #08102a / #07101f                                                                                                     | 22   | src/core/ui/ui.css:22                              |
| `--dot`           | #18214a                                                                                                               | 20   | src/core/ui/ui.css:16                              |
| `--tone`          | #ff7a92 / #4fc98a                                                                                                     | 19   | src/features/business/ui/servers/servers.css:393   |
| `--k-gold`        | #ffc247                                                                                                               | 18   | src/core/ui/tokens.css:92                          |
| `--c-accent`      | #3be3ff                                                                                                               | 14   | src/core/ui/tokens.css:61                          |
| `--k-cyan-ink`    | #021a22                                                                                                               | 14   | src/core/ui/tokens.css:87                          |
| `--trace`         | #1e4270                                                                                                               | 14   | src/core/ui/ui.css:8                               |
| `--br`            | #ff55dc                                                                                                               | 14   | src/core/ui/ui.css:21                              |
| `c`               | #6c7aa8 / #1b1c20 / #9599a2 / #b9babf / #d4af5f / #3a3d46 / #7a4a2e / #0b1416 / #0b0c0e / #1d1e22 / #c9cbd2 / #ffffff | 11   | src/core/render/live/psu.ts:61                     |
| `--sub`           | #0d1636                                                                                                               | 11   | src/core/ui/ui.css:9                               |
| `TILE`            | #121829                                                                                                               | 11   | src/features/room/render/three/laptop/screen.ts:34 |
| `--hair`          | #96aaff1a                                                                                                             | 9    | src/core/ui/ui.css:34                              |
| `--panel`         | #080c1e85 / #0a0e20a8 / #1e1e1fdb / #0e0e1099 / #090c1ce6                                                             | 8    | src/core/ui/ui.css:27                              |

_And 100 more, in design-spec.json._

### Colours in use, grouped by how close they are

| Colour    | Name       | Uses | Hand-written | Members                                         | Tokens                                                              |
| --------- | ---------- | ---- | ------------ | ----------------------------------------------- | ------------------------------------------------------------------- |
| `#000000` | grey-950   | 182  | 182          | #000000                                         |                                                                     |
| `#ffffff` | grey-50    | 148  | 139          | #ffffff #f6f8fb                                 | --glass-hi, --veil, --glass-line, powerColor, DEEP, c               |
| `#3be3ff` | cyan-150   | 34   | 23           | #3be3ff                                         | DARK.alu, --fill, --c-accent, --k-cyan, --k-cyan-bg, --k-cyan-line  |
| `#04060f` | grey-900   | 77   | 56           | #04060f #05070c #080a0f #030509 #050608 #050814 | DARK.bg, --c-void, --veil-loading, --scrim-menu, --scrim-wide, --bg |
| `#e2eaff` | grey-50    | 20   | 12           | #e2eaff #e8eeff #e9eeff #e9e6f5 #dfe7ff         | DARK.ink, --mm-trace, --c-ink, --ink, INK, --k-ink                  |
| `#ffc247` | yellow-150 | 14   | 6            | #ffc247                                         | DARK.ld, --cl, --frame, --c-warn, --k-gold, --ld                    |
| `#a68bff` | violet-300 | 16   | 8            | #a68bff #a78bfa                                 | DARK.mul, --c-brand, --k-violet, --mul, --ov-c, --part              |
| `#2a2d32` | grey-700   | 21   | 20           | #2a2d32 #282e38 #2a2d34 #262a32 #2a2d33 #26313a | VENEER                                                              |
| `#131518` | grey-800   | 64   | 60           | #131518 #111317 #16181c #10151e #101216 #17191d | INK, --c-studio, --lap-side, c                                      |
| `#d4af5f` | yellow-250 | 9    | 6            | #d4af5f                                         | DARK.pin, --pin, c                                                  |
| `#ff5a78` | red-300    | 10   | 6            | #ff5a78 #ff5470 #ff4d6d                         | DARK.bad, --c-bad, --bad                                            |
| `#1d1e22` | grey-750   | 32   | 26           | #1d1e22 #1b1d21 #1b1e26 #1b2027 #171d29 #1e1e1f | VENEER_GRAIN, OAK, c, --panel, INK                                  |
| `#d6d1c2` | grey-150   | 9    | 9            | #d6d1c2 #d6cfbf                                 |                                                                     |
| `#8296c3` | indigo-350 | 9    | 6            | #8296c3 #8a97c2 #8d9bc4                         | --k-line, --k-line-2, DARK.mute                                     |
| `#96afe6` | indigo-250 | 9    | 6            | #96afe6 #a0b4e1 #9fb0e0                         | --k-cell, --k-cell-2, --k-line-3                                    |
| `#d96ad6` | purple-300 | 7    | 7            | #d96ad6                                         |                                                                     |
| `#d9a23a` | amber-250  | 8    | 7            | #d9a23a #e0a82e                                 | WORKLOAD_COLOURS.calc                                               |
| `#6dffa6` | green-100  | 6    | 2            | #6dffa6                                         | DARK.st, --c-ok, --st, --ok                                         |
| `#a6b4da` | indigo-250 | 7    | 2            | #a6b4da #aab6d4                                 | --c-mute, --k-ink-2, --mute, MUTE                                   |
| `#3aa8d9` | blue-300   | 6    | 6            | #3aa8d9                                         |                                                                     |
| `#c9ced6` | grey-150   | 30   | 28           | #c9ced6 #c3c8d0 #c8ced8 #c8ccd1 #c9cdd3 #c4c9d1 | FAINT, c                                                            |
| `#5fd0ff` | blue-200   | 7    | 7            | #5fd0ff #4dd2ff                                 |                                                                     |
| `#0b0f18` | grey-850   | 53   | 41           | #0b0f18 #0a0e17 #0a0e22 #0a0e20 #0d1220 #0c101a | --c-panel, --menu-solid, --panel, ink, --on, GROUND                 |
| `#4e5360` | grey-550   | 11   | 10           | #4e5360 #4e535c #4a5059 #4c4f55                 | --c-trace                                                           |
| `#0a0a0c` | grey-850   | 6    | 1            | #0a0a0c #0a0b0d                                 | --c-shade, --c-shade-86, --ramp-pause, --ramp-wide, HOLE            |
| `#4cc38a` | green-250  | 7    | 5            | #4cc38a #4fc98a                                 | --part, --tone                                                      |
| `#e7b33a` | yellow-200 | 5    | 5            | #e7b33a                                         |                                                                     |
| `#e9ebee` | grey-50    | 23   | 22           | #e9ebee #e6e6e6 #f2f2ee #e8ebef #e8eef0 #eeeeee | INK                                                                 |
| `#d6d9de` | grey-100   | 28   | 28           | #d6d9de #d6dbe2 #d9dbe0 #d9dde3 #d4d9e0 #d3d8e0 |                                                                     |
| `#8fa3d6` | indigo-300 | 4    | 3            | #8fa3d6                                         | HALO                                                                |
| `#2a366a` | indigo-650 | 5    | 1            | #2a366a #20386a                                 | DARK.line, --c-line, --line, LINE                                   |
| `#96aaff` | indigo-250 | 4    | 1            | #96aaff                                         | --glass-line, --hair                                                |

### Tokens that are nearly the same colour

- `--c-shade` #0a0a0c and `HOLE` #0a0b0d
- `--c-shade-86` #0a0a0cdb and `HOLE` #0a0b0d
- `--ramp-pause` #0a0a0c00 and `HOLE` #0a0b0d
- `--ramp-wide` #0a0a0c00 and `HOLE` #0a0b0d
- `RUG_WOOL` #3b3d42 and `STONEWARE` #3d3e40
- `--fill` #080a0feb and `shade` #070a12
- `--k-plate` #080a0fe6 and `shade` #070a12
- `--k-plate-solid` #080a0ff5 and `shade` #070a12

### Text on surface

| Text                     | Surface                     | Ratio  | AA              | Theme |
| ------------------------ | --------------------------- | ------ | --------------- | ----- |
| `ink` #0d0f13            | `DARK.bg` #04060f           | 1.1:1  | fail            | 0     |
| `--c-ink` #e2eaff        | `c` #6c7aa8                 | 3.5:1  | large text only | 0     |
| `--k-violet-ink` #140a33 | `--k-violet` #a68bff        | 6.9:1  | pass            | 0     |
| `--k-cyan-ink` #021a22   | `--k-cyan` #3be3ff          | 11.6:1 | pass            | 0     |
| `#fff` #ffffff           | `#223` #222233              | 15.6:1 | pass            | 0     |
| `--ink` #e2eaff          | `--panel` #080c1e85         | 16.1:1 | pass            | 0     |
| `--ink` #e9eeff          | `--panel` #0a0e20a8         | 16.5:1 | pass            | 1     |
| `DARK.ink` #e2eaff       | `DARK.bg` #04060f           | 16.8:1 | pass            | 0     |
| `--ink` #e2eaff          | `--bg` #04060f              | 16.8:1 | pass            | 0     |
| `#f2f6ff` #f2f6ff        | `#0b1226` #0b1226           | 17.2:1 | pass            | 0     |
| `#eee` #eeeeee           | `rgba(0,0,0,0.8)` #000000cc | 18.1:1 | pass            | 0     |
| `#fff` #ffffff           | `rgba(0,0,0,0.6)` #00000099 | 21:1   | pass            | 0     |

Themes: light and dark, 18 tokens set per theme.

_None._

## Type

**✅ Complete.** The fonts the code declares and the type sizes it uses.

| Family       | Uses | Declared | First seen                                                   |
| ------------ | ---- | -------- | ------------------------------------------------------------ |
| system-ui    | 7    | no       | src/features/board/render/three/casedetail/shieldPrint.ts:76 |
| Plex Sans    | 4    | no       | index.html:54                                                |
| sans-serif   | 3    | no       | src/features/board/render/three/rack/heatsink.ts:84          |
| ui-monospace | 2    | no       | src/core/ui/ui.css:4329                                      |
| Plex Cond    | 1    | no       | src/core/ui/tokens.css:12                                    |
| Plex Mono    | 1    | no       | src/core/ui/tokens.css:44                                    |
| monospace    | 1    | no       | src/features/room/render/three/monitorparts.ts:139           |

### Type sizes, from tokens

| Size     | Uses  |
| -------- | ----- |
| 16 px    | 15    |
| 12.8 px  | 73    |
| 12.48 px | token |

## Space and shape

**❌ Failing.** The spacing and corner radii the code uses, as a scale.

> [!CAUTION]
> **Failing: spacing, radius and type sizes follow a scale.** 1% of 2217 lengths use a token; 1366 hand-written lengths sit off the 4-step grid or the declared scale.
>
> - `src/core/ui/fleet.css:32`: space 0.617rem
> - `src/core/ui/fleet.css:34`: space 0.617rem
> - `src/core/ui/fleet.css:60`: space 0.123rem
> - `src/core/ui/ui.css:123`: radius 0.6rem
> - `src/core/ui/ui.css:147`: radius 0.3rem
> - `src/core/ui/ui.css:310`: radius 0.467rem
>
> **Next step:** Replace hand-written space values with the declared space tokens (0, 4.3, 5.9, 6.4, 6.4, 7.9, 8.5, 12.8 px).

| Kind      | Scale                                                   | From     | Hand-written | Off scale | Most used                                     |
| --------- | ------------------------------------------------------- | -------- | ------------ | --------- | --------------------------------------------- |
| space     | 0, 4.3, 5.9, 6.4, 6.4, 7.9, 8.5, 12.8, 17.1, 25.6, 34.1 | tokens   | 1856         | 1189      | 6.4×154 8×152 9.6×136 4.8×120 12.8×100 3.2×81 |
| radius    | 3.2, 4.3, 4.8, 7.5, 8, 9.6, 11.2, 1584                  | inferred | 96           | 59        | 1584×23 3.2×12 9.6×7 4.272×7 8×7 4.8×6        |
| type size | 12.5, 12.8, 16                                          | tokens   | 246          | 118       | 12.8×73 16×15 12×11 14.4×8 11.2×8 11.728×8    |

## Components

**⚠️ Needs work.** The parts of the interface, read from the code.

> [!WARNING]
> **Needs work: no copy-pasted rules or components.** 173 duplicates among 3589 style rules and 1134 components.
>
> - `src/core/ui/fleet.css:369`: #hud .mn-name span: same rule as src/core/ui/shell.css:804 .next-line > .nl-why, src/features/business/ui/laptop.css:782 .lap-parts li > span:first-child
> - `src/core/ui/shell.css:804`: .next-line > .nl-why: same rule as src/core/ui/fleet.css:369 #hud .mn-name span, src/features/business/ui/laptop.css:782 .lap-parts li > span:first-child
> - `src/features/business/ui/laptop.css:782`: .lap-parts li > span:first-child: same rule as src/core/ui/fleet.css:369 #hud .mn-name span, src/core/ui/shell.css:804 .next-line > .nl-why
> - `src/core/ui/perf.css:4`: .build > .pf-hud: same rule as src/core/ui/status.css:472 .build > .al-hud
> - `src/core/ui/status.css:472`: .build > .al-hud: same rule as src/core/ui/perf.css:4 .build > .pf-hud
> - `src/core/ui/shell.css:181`: .k-ibtn.on: same rule as src/core/ui/shell.css:1472 .k-drawer .k-drawer-body :where(.trace-filter) > [type='button'].on, src/core/ui/shell.css:1645 .k-win .showcase-bar > button[type='button'].on, src/features/economy/ui/shop/choice/choice.css:47 .ch-switch.on
>
> **Next step:** Fold each group of identical rules into one shared class or component.

1 page, 1097 components.

| Name              | Kind      | Where                          |
| ----------------- | --------- | ------------------------------ |
| index             | page      | `index.html:1`                 |
| mountCueBoard     | component | `src/app/audio/cueBoard.ts:10` |
| command           | component | `src/app/commands.ts:18`       |
| purchase          | component | `src/app/commands.ts:23`       |
| sell              | component | `src/app/commands.ts:25`       |
| sellWhole         | component | `src/app/commands.ts:27`       |
| undoDeal          | component | `src/app/commands.ts:33`       |
| cancelSwap        | component | `src/app/commands.ts:35`       |
| setCpuClock       | component | `src/app/commands.ts:36`       |
| setRamClock       | component | `src/app/commands.ts:37`       |
| powerCycle        | component | `src/app/commands.ts:38`       |
| install           | component | `src/app/commands.ts:40`       |
| fitParts          | component | `src/app/commands.ts:42`       |
| uninstall         | component | `src/app/commands.ts:44`       |
| makeDriveSet      | component | `src/app/commands.ts:46`       |
| dropDriveSet      | component | `src/app/commands.ts:47`       |
| setSpareBay       | component | `src/app/commands.ts:48`       |
| connectCable      | component | `src/app/commands.ts:49`       |
| disconnectCable   | component | `src/app/commands.ts:50`       |
| powerButton       | component | `src/app/commands.ts:51`       |
| plugKey           | component | `src/app/commands.ts:52`       |
| ejectKey          | component | `src/app/commands.ts:56`       |
| declineKey        | component | `src/app/commands.ts:58`       |
| declineJob        | component | `src/app/commands.ts:59`       |
| uninstallOs       | component | `src/app/commands.ts:61`       |
| formatDrive       | component | `src/app/commands.ts:63`       |
| setSpoolSlots     | component | `src/app/commands.ts:69`       |
| setDataReserve    | component | `src/app/commands.ts:71`       |
| setSpoolAlloc     | component | `src/app/commands.ts:76`       |
| setSpoolDrive     | component | `src/app/commands.ts:81`       |
| acceptContract    | component | `src/app/commands.ts:83`       |
| ignoreContract    | component | `src/app/commands.ts:88`       |
| acceptOrder       | component | `src/app/commands.ts:90`       |
| stopOrder         | component | `src/app/commands.ts:91`       |
| setPort           | component | `src/app/commands.ts:93`       |
| setGroup          | component | `src/app/commands.ts:95`       |
| installBalancer   | component | `src/app/commands.ts:96`       |
| removeBalancer    | component | `src/app/commands.ts:97`       |
| setBalancing      | component | `src/app/commands.ts:98`       |
| placePc           | component | `src/app/commands.ts:100`      |
| placeRack         | component | `src/app/commands.ts:101`      |
| plugRoom          | component | `src/app/commands.ts:102`      |
| rackAdd           | component | `src/app/commands.ts:104`      |
| rackMove          | component | `src/app/commands.ts:110`      |
| rackRemove        | component | `src/app/commands.ts:111`      |
| buyUplink         | component | `src/app/commands.ts:112`      |
| remote            | component | `src/app/commands.ts:114`      |
| setBreaker        | component | `src/app/commands.ts:116`      |
| setFeed           | component | `src/app/commands.ts:117`      |
| setBatteryCircuit | component | `src/app/commands.ts:123`      |
| setAirCon         | component | `src/app/commands.ts:128`      |
| powerButtonAt     | component | `src/app/commands.ts:129`      |
| nameMachine       | component | `src/app/commands.ts:131`      |
| copyMachine       | component | `src/app/commands.ts:133`      |
| powerAll          | component | `src/app/commands.ts:135`      |
| setPrice          | component | `src/app/commands.ts:137`      |
| promote           | component | `src/app/commands.ts:138`      |
| stopPromotion     | component | `src/app/commands.ts:144`      |
| spawnKey          | component | `src/app/commands.ts:146`      |
| clearQueue        | component | `src/app/commands.ts:147`      |

_And 240 more, in design-spec.json._

### Parts that are drawn twice

- `src/core/ui/fleet.css:369` #hud .mn-name span: same rule as src/core/ui/shell.css:804 .next-line > .nl-why, src/features/business/ui/laptop.css:782 .lap-parts li > span:first-child
- `src/core/ui/shell.css:804` .next-line > .nl-why: same rule as src/core/ui/fleet.css:369 #hud .mn-name span, src/features/business/ui/laptop.css:782 .lap-parts li > span:first-child
- `src/features/business/ui/laptop.css:782` .lap-parts li > span:first-child: same rule as src/core/ui/fleet.css:369 #hud .mn-name span, src/core/ui/shell.css:804 .next-line > .nl-why
- `src/core/ui/perf.css:4` .build > .pf-hud: same rule as src/core/ui/status.css:472 .build > .al-hud
- `src/core/ui/status.css:472` .build > .al-hud: same rule as src/core/ui/perf.css:4 .build > .pf-hud
- `src/core/ui/shell.css:181` .k-ibtn.on: same rule as src/core/ui/shell.css:1472 .k-drawer .k-drawer-body :where(.trace-filter) > [type='button'].on, src/core/ui/shell.css:1645 .k-win .showcase-bar > button[type='button'].on, src/features/economy/ui/shop/choice/choice.css:47 .ch-switch.on
- `src/core/ui/shell.css:1472` .k-drawer .k-drawer-body :where(.trace-filter) > [type='button'].on: same rule as src/core/ui/shell.css:181 .k-ibtn.on, src/core/ui/shell.css:1645 .k-win .showcase-bar > button[type='button'].on, src/features/economy/ui/shop/choice/choice.css:47 .ch-switch.on
- `src/core/ui/shell.css:1645` .k-win .showcase-bar > button[type='button'].on: same rule as src/core/ui/shell.css:181 .k-ibtn.on, src/core/ui/shell.css:1472 .k-drawer .k-drawer-body :where(.trace-filter) > [type='button'].on, src/features/economy/ui/shop/choice/choice.css:47 .ch-switch.on

> [!NOTE]
> **Not found: live specimens.** The parts are listed from the code. Drawing them live needs the app running, which the spec does not do.
>
> **Next step:** Add a story or a specimen page per component, so each can be seen on its own.

## Motion and sound

**✅ Complete.** Durations, easings, keyframes and sound.

### Motion tokens

| Token           | Value                      | Declared in                  |
| --------------- | -------------------------- | ---------------------------- |
| `--d-none`      | 0 ms                       | `src/core/ui/tokens.css:205` |
| `--d-fast`      | 120 ms                     | `src/core/ui/tokens.css:206` |
| `--d-med`       | 160 ms                     | `src/core/ui/tokens.css:207` |
| `--d-trace`     | 240 ms                     | `src/core/ui/tokens.css:208` |
| `--d-flash`     | 80 ms                      | `src/core/ui/tokens.css:209` |
| `--d-slow`      | 400 ms                     | `src/core/ui/tokens.css:210` |
| `--d-long`      | 800 ms                     | `src/core/ui/tokens.css:211` |
| `--d-hold`      | 2600 ms                    | `src/core/ui/tokens.css:212` |
| `--d-loop`      | 1200 ms                    | `src/core/ui/tokens.css:213` |
| `--d-drift`     | 30000 ms                   | `src/core/ui/tokens.css:214` |
| `--d-loop-slow` | 1600 ms                    | `src/core/ui/tokens.css:215` |
| `--d-none`      | 0 ms                       | `src/core/ui/tokens.css:268` |
| `--d-fast`      | 0 ms                       | `src/core/ui/tokens.css:269` |
| `--d-med`       | 0 ms                       | `src/core/ui/tokens.css:270` |
| `--d-trace`     | 0 ms                       | `src/core/ui/tokens.css:271` |
| `--d-flash`     | 0 ms                       | `src/core/ui/tokens.css:272` |
| `--d-slow`      | 0 ms                       | `src/core/ui/tokens.css:273` |
| `--d-long`      | 0 ms                       | `src/core/ui/tokens.css:274` |
| `--d-hold`      | 0 ms                       | `src/core/ui/tokens.css:275` |
| `--d-loop`      | 0 ms                       | `src/core/ui/tokens.css:276` |
| `--d-drift`     | 0 ms                       | `src/core/ui/tokens.css:277` |
| `--d-loop-slow` | 0 ms                       | `src/core/ui/tokens.css:278` |
| `--ease`        | cubic-bezier(0.2, 0, 0, 1) | `src/core/ui/tokens.css:204` |
| `--d-none`      | 0 ms                       | `src/core/ui/ui.css:45`      |

### Durations

| Duration | Uses |
| -------- | ---- |
| 0 ms     | 22   |
| 400 ms   | 5    |
| 800 ms   | 4    |
| 600 ms   | 3    |
| 250 ms   | 3    |
| 300 ms   | 3    |
| 1600 ms  | 3    |
| 200 ms   | 2    |
| 2400 ms  | 2    |
| 120 ms   | 2    |
| 160 ms   | 2    |
| 240 ms   | 2    |

### Easings

| Easing                            | Uses |
| --------------------------------- | ---- |
| `ease`                            | 69   |
| `ease-in-out`                     | 16   |
| `linear`                          | 8    |
| `ease-out`                        | 7    |
| `cubic-bezier(0.3, 0, 0.2, 1)`    | 2    |
| `cubic-bezier(0.2, 0.8, 0.2, 1)`  | 2    |
| `cubic-bezier(0.25, 0.4, 0.6, 1)` | 1    |
| `ease-in`                         | 1    |

- Keyframes: boot-back, mm-late, pf-in, pf-grow, pay-pop, k-pulse, k-drawer-in, k-win-in, tut-new, live….
- 24 animations driven from script.
- Libraries: three.js.
- Reduced motion is handled in 15 places.

### Sound

- `docs/pipeline-city-audio/pipeline-city-audio/previews/music_reactive_preview.ogg`
- `docs/pipeline-city-audio/pipeline-city-audio/previews/sfx_preview.ogg`
- `docs/pipeline-city-audio/pipeline-city-audio/previews/ui_preview.ogg`
- `public/audio/ambience/amb_aircon_loop.ogg`

## Words

**🟡 Partly found.** The words on buttons, headings and labels, and how they are cased.

### Casing of 257 labels

sentence case 98% · title case 0% · upper case 1% · lower case 1%

| Text                                         | Where       | Casing   | First seen                                            |
| -------------------------------------------- | ----------- | -------- | ----------------------------------------------------- |
| Close                                        | button      | sentence | `src/core/ui/panels/CrashPanel.tsx:91`                |
| Menu                                         | aria-label  | sentence | `src/core/ui/Hud.tsx:152`                             |
| Dismiss                                      | title       | sentence | `src/core/ui/panels/Toasts.tsx:116`                   |
| Machine                                      | aria-label  | sentence | `src/features/board/ui/BuildFootBars.tsx:101`         |
| View                                         | aria-label  | sentence | `src/features/board/ui/BuildFootBars.tsx:140`         |
| Parts                                        | h3          | sentence | `src/features/business/ui/servers/Sensors.tsx:103`    |
| Contracts                                    | aria-label  | sentence | `src/features/economy/ui/progress/Deals.tsx:214`      |
| Power bill                                   | h3          | sentence | `src/features/economy/ui/progress/PowerBill.tsx:29`   |
| Port table                                   | aria-label  | sentence | `src/features/network/ui/PortTable.tsx:53`            |
| Room power                                   | aria-label  | sentence | `src/features/site/ui/RoomBrief.tsx:34`               |
| Controls                                     | aria-label  | sentence | `src/core/ui/panels/Controls.tsx:130`                 |
| New game                                     | aria-label  | sentence | `src/core/ui/panels/NewGame.tsx:183`                  |
| Settings                                     | aria-label  | sentence | `src/core/ui/panels/Settings.tsx:131`                 |
| Picture, light and detail settings           | title       | sentence | `src/features/board/ui/BuildBars.tsx:44`              |
| Run the machine                              | aria-label  | sentence | `src/features/board/ui/BuildBars.tsx:209`             |
| Benchmark                                    | aria-label  | sentence | `src/features/board/ui/BuildBench.tsx:72`             |
| Build my PC                                  | aria-label  | sentence | `src/features/board/ui/BuildMode.tsx:260`             |
| Operating system                             | aria-label  | sentence | `src/features/board/ui/BuildOs.tsx:142`               |
| Cancel                                       | aria-label  | sentence | `src/features/board/ui/BuildStartSaved.tsx:181`       |
| Machine in view                              | aria-label  | sentence | `src/features/board/ui/MachineSwitch.tsx:16`          |
| Show                                         | aria-label  | sentence | `src/features/cpu/ui/TraceLines.tsx:72`               |
| Continue                                     | button      | sentence | `src/features/economy/ui/progress/LevelUp.tsx:91`     |
| Levels                                       | aria-label  | sentence | `src/features/economy/ui/progress/Levels.tsx:186`     |
| Gallery                                      | aria-label  | sentence | `src/features/economy/ui/shop/Gallery.tsx:168`        |
| Part kinds                                   | aria-label  | sentence | `src/features/economy/ui/shop/GallerySpine.tsx:18`    |
| Overlays                                     | aria-label  | sentence | `src/features/economy/ui/shop/LensBranch.tsx:77`      |
| Stock clock                                  | title       | sentence | `src/features/economy/ui/shop/PickerCard.tsx:47`      |
| Shop                                         | aria-label  | sentence | `src/features/economy/ui/shop/Shop.tsx:152`           |
| Sell it whole, or sell it and keep its parts | title       | sentence | `src/features/economy/ui/whole/SellFootButton.tsx:16` |
| Instructions executed by kind                | aria-label  | sentence | `src/features/jobs/ui/AlmanacCode.tsx:52`             |
| Almanac                                      | title       | sentence | `src/features/jobs/ui/AlmanacPanel.tsx:40`            |
| Jobs                                         | aria-label  | sentence | `src/features/jobs/ui/AlmanacPanel.tsx:103`           |
| Work multiplier                              | aria-label  | sentence | `src/features/sandbox/ui/SandboxTools.tsx:66`         |
| Air                                          | aria-label  | sentence | `src/features/site/ui/AirCard.tsx:15`                 |
| Find a function                              | placeholder | sentence | `tools/flame-view.html:88`                            |
| Try again                                    | button      | sentence | `index.html:247`                                      |
| Sandbox                                      | aria-label  | sentence | `src/core/ui/Hud.tsx:117`                             |
| Game time                                    | title       | sentence | `src/core/ui/Hud.tsx:135`                             |
| Money. Finish client keys to earn more.      | title       | sentence | `src/core/ui/HudChips.tsx:24`                         |
| Turn off                                     | button      | sentence | `src/core/ui/HudNotes.tsx:24`                         |

> [!NOTE]
> **Not found: a voice guide.** The words were read, but no rules for tone, casing or naming were found.
>
> **Next step:** Write a short voice guide: casing, tense, and the words the product never uses.

## Assets

**✅ Complete.** The files the interface draws on.

| Kind   | Count | Examples                                                                                                                                                                                                                                                                          |
| ------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| image  | 291   | `docs/art/cpu2-die-crop.png`, `docs/art/palette.png`, `docs/art/references.png`, `docs/brands/axiom.png`                                                                                                                                                                          |
| font   | 10    | `docs/pipeline-city-menu-ui/assets/fonts/IBMPlexMono-Medium.woff2`, `docs/pipeline-city-menu-ui/assets/fonts/IBMPlexSans-Medium.woff2`, `docs/pipeline-city-menu-ui/assets/fonts/IBMPlexSans-Regular.woff2`, `docs/pipeline-city-menu-ui/assets/fonts/IBMPlexSans-SemiBold.woff2` |
| vector | 7     | `docs/pipeline-city-menu-ui/assets/ornament/edge-tab-chamfers.svg`, `docs/pipeline-city-menu-ui/assets/ornament/k1-bracket-desktop.svg`, `docs/pipeline-city-menu-ui/assets/ornament/k3-pin-row.svg`, `docs/pipeline-city-menu-ui/assets/ornament/k5-test-point.svg`              |

## Exceptions

**❌ Failing.** Everything that goes around the system: hand-written values, off-scale lengths, inline styles.

> [!CAUTION]
> **Failing: few inline styles.** 185 inline style values.
>
> - `tools/brands/sheet.html:7`: inline style
> - `tools/flame-view.html:82`: inline style
> - `tools/flame-view.html:83`: inline style
> - `src/app/audio/cueBoard.ts:14`: inline style
> - `src/app/audio/cueBoard.ts:23`: inline style
> - `src/app/boot.ts:27`: inline style
>
> **Next step:** Move inline style values into classes that use the tokens.

### Colours written by hand

| Value       | Uses | Nearest token                    | Where                                                                                                                         |
| ----------- | ---- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `#000000`   | 144  | -                                | `index.html:94`, `index.html:100`                                                                                             |
| `#ffffff`   | 91   | `powerColor` (ΔE 0)              | `src/app/debug/buttons.ts:5`, `src/app/debug/overlay.ts:67`                                                                   |
| `#05070c`   | 17   | `shade` (ΔE 0.9)                 | `src/core/render/accelart.ts:97`, `src/core/render/accelart.ts:177`                                                           |
| `#2a2d32`   | 11   | `VENEER` (ΔE 0)                  | `src/features/board/render/three/casekit/maps.ts:90`, `src/features/board/render/three/rack/guide.ts:58`                      |
| `#131518`   | 11   | `--c-studio` (ΔE 1.7)            | `src/features/board/render/three/helperboard3d.ts:40`, `src/features/board/render/three/rack/front.ts:43`                     |
| `#111317`   | 8    | `--c-studio` (ΔE 0.9)            | `src/features/board/render/three/nvmelabel3d.ts:87`, `src/features/board/render/three/nvmelabel3d.ts:90`                      |
| `#d6d1c2`   | 8    | `FAINT` (ΔE 4.4)                 | `src/features/board/render/three/rack/gear/batteryshell.ts:66`, `src/features/board/render/three/rack/gear/batterytray.ts:31` |
| `#0000004d` | 7    | -                                | `src/core/ui/shell.css:192`, `src/core/ui/shell.css:2937`                                                                     |
| `#d96ad6`   | 7    | `WORKLOAD_COLOURS.gpu` (ΔE 5.9)  | `src/core/ui/ui.css:4342`, `src/core/ui/ui.css:4374`                                                                          |
| `#d9a23a`   | 7    | `WORKLOAD_COLOURS.calc` (ΔE 2.2) | `src/core/ui/ui.css:4346`, `src/core/ui/ui.css:4370`                                                                          |
| `#ffffff0d` | 6    | `--glass-hi` (ΔE 0)              | `src/core/ui/ui.css:107`, `src/core/ui/ui.css:5587`                                                                           |
| `#3aa8d9`   | 6    | `WORKLOAD_COLOURS.log` (ΔE 2.3)  | `src/core/ui/ui.css:4350`, `src/core/ui/ui.css:4378`                                                                          |
| `#ffffff14` | 6    | `--glass-hi` (ΔE 0)              | `src/core/ui/ui.css:6814`, `src/core/ui/ui.css:7634`                                                                          |
| `#c9ced6`   | 6    | `FAINT` (ΔE 1.6)                 | `src/features/board/render/three/basement3d.ts:83`, `src/features/board/render/three/caseModel/looks.ts:51`                   |
| `#d4af5f`   | 6    | `DARK.pin` (ΔE 0)                | `src/features/board/render/three/helperboard3d.ts:34`, `src/features/board/render/three/helperboard3d.ts:40`                  |
| `#0b0f18`   | 5    | `ink` (ΔE 1.1)                   | `src/core/render/cable.ts:148`, `src/core/ui/fleet.css:264`                                                                   |
| `#0a0e17`   | 5    | `GROUND` (ΔE 0.8)                | `src/core/ui/fleet.css:231`, `src/core/ui/fleet.css:337`                                                                      |
| `#0000003d` | 5    | -                                | `src/core/ui/shell.css:2430`, `src/core/ui/shell.css:2614`                                                                    |
| `#4cc38a`   | 5    | `--tone` (ΔE 1.8)                | `src/core/ui/ui.css:4389`, `src/core/ui/ui.css:4700`                                                                          |
| `#e7b33a`   | 5    | `WORKLOAD_COLOURS.calc` (ΔE 3)   | `src/core/ui/ui.css:4658`, `src/core/ui/ui.css:4673`                                                                          |
| `#00000080` | 5    | -                                | `src/core/ui/ui.css:5577`, `src/core/ui/ui.css:7846`                                                                          |
| `#16181c`   | 5    | `TILE` (ΔE 2.7)                  | `src/features/board/render/three/niclabel3d.ts:21`, `src/features/board/render/three/niclabel3d.ts:68`                        |
| `#e9ebee`   | 5    | `--k-ink` (ΔE 2.2)               | `src/features/board/render/three/nvmelabel3d.ts:83`, `src/features/board/render/three/nvmelabel3d.ts:88`                      |
| `#1d1e22`   | 5    | `VENEER_GRAIN` (ΔE 0)            | `src/features/board/render/three/rack/frame.ts:172`, `src/features/helper/render/moduleArt.ts:25`                             |

_And 36 more, in design-spec.json._

### Lengths off the scale

- `src/core/ui/fleet.css:32` `0.617rem` (space)
- `src/core/ui/fleet.css:34` `0.617rem` (space)
- `src/core/ui/fleet.css:60` `0.123rem` (space)
- `src/core/ui/fleet.css:60` `0.617rem` (space)
- `src/core/ui/fleet.css:61` `0.741rem` (space)
- `src/core/ui/fleet.css:115` `0.617rem` (space)
- `src/core/ui/fleet.css:115` `0.741rem` (space)
- `src/core/ui/fleet.css:177` `0.617rem` (space)
- `src/core/ui/ui.css:123` `0.6rem` (radius)
- `src/core/ui/ui.css:147` `0.3rem` (radius)
- `src/core/ui/ui.css:310` `0.467rem` (radius)
- `src/core/ui/ui.css:310` `0.467rem` (radius)

### Inline styles

- `src/app/audio/cueBoard.ts:14`
- `src/app/audio/cueBoard.ts:23`
- `src/app/boot.ts:27`
- `src/app/debug/buttons.ts:13`
- `src/app/debug/overlay.ts:65`
- `src/app/debug/overlay.ts:69`
- `src/app/debug/overlay.ts:138`
- `src/app/debug/overlay.ts:193`
- `src/core/render/live/draw.ts:96`
- `src/core/render/live/draw.ts:165`
- `src/core/render/live/psu.ts:22`
- `src/core/render/live/psu.ts:127`

### Tokens that do not add up

- `--tabs-h` used 7×, never declared
- `x` used 7×, never declared
- `w` used 7×, never declared
- `--ui-scale` used 6×, never declared
- `y` used 6×, never declared
- `--tail` used 4×, never declared
- `Theme` used 3×, never declared
- `--pcs` used 2×, never declared
- `--seltop` used 2×, never declared
- `--sel` used 2×, never declared
- `Palette` used 2×, never declared
- `h` used 2×, never declared
- `HALO` declared, never used (`src/core/render/cable.ts:15`)
- `DARK.bg` declared, never used (`src/core/render/theme.ts:30`)
- `DARK.board` declared, never used (`src/core/render/theme.ts:31`)
- `DARK.trace` declared, never used (`src/core/render/theme.ts:32`)
- `DARK.sub` declared, never used (`src/core/render/theme.ts:33`)
- `DARK.die` declared, never used (`src/core/render/theme.ts:34`)
- `DARK.pin` declared, never used (`src/core/render/theme.ts:35`)
- `DARK.tile` declared, never used (`src/core/render/theme.ts:36`)
- `DARK.ink` declared, never used (`src/core/render/theme.ts:37`)
- `DARK.mute` declared, never used (`src/core/render/theme.ts:38`)
- `DARK.line` declared, never used (`src/core/render/theme.ts:39`)
- `DARK.dot` declared, never used (`src/core/render/theme.ts:40`)

> [!NOTE]
> **Not found: approved exceptions.** No list says which of these are meant.
>
> **Next step:** Fix the ones that are mistakes, and list the rest with a reason, so the next read can tell them apart.
