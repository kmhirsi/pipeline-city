// The tooltip descriptions of what only a server has (logic.ts): the PC's words for a heatsink or a fan are not true there.

/** One plain line for each part, by the place it goes in. */
export const SERVER_PLAIN: Readonly<Partial<Record<string, string>>> = {
  'socket-s':
    "A server's processor: more cores at a lower clock, for many programs at once. A server works with one, and takes two.",
  'heatsink-s':
    "Low fins over a server's processor, with no fan of their own. The row of fans in the case blows through them.",
  'psu-bay':
    'A power supply that goes in at the rear, also while the server runs. One is enough to run; with two, one can die and the server stays on.',
  'fan-bay':
    'One of the five fans that cool a whole server. When one dies, the others turn faster, and you can change it while the server runs.',
};

/** One plain line for each chassis, by its case tier. */
export const CHASSIS_PLAIN: Readonly<Partial<Record<number, string>>> = {
  4: 'A short server, two units high. It fits both racks. It takes a network card, but no graphics card.',
  5: 'A deep server, two units high, for the full rack. Its three card slots take graphics cards.',
};

export const SERVER_BOARD_PLAIN =
  'The board of a server: two processors, eight sticks of ECC memory, and a small computer of its own that the laptop can always reach.';
