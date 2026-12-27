// Dev only: what `tools/menu-stills.mjs` asks of the page before any script, so the stills it takes are the menu's first live frame.
declare global {
  /** `dark`: the lamps are out and the PC is off. In both stills nothing moves: they are one moment. */
  var __menuStill: { dark: boolean } | undefined;
}

/** What the tool asked for. Undefined in the game. */
export const stillAsked = (): { dark: boolean } | undefined =>
  import.meta.env.DEV ? globalThis.__menuStill : undefined;
