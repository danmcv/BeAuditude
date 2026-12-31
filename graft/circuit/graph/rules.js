// How a circuit is laid out, in plain words. Every number the layout uses is here, and nowhere else.
//
//   1. Never draw a false connection. (graph/layout.js checks it, leg by leg.)
//   2. The signal runs left to right in one straight line.
//   3. Supply above, ground below: biasing comes in from the top and the bottom.
//   4. Parallel parts stand side by side; feedback stacks over or under its transistor.
//   5. Joined legs stand in line, and legs that point at each other are joined straight.
//   6. Fewest crossings, then fewest bends, then least wire.
//   7. Parts and names never overlap; a name takes the clearest side of its part.
//   8. No wide empty stretches.

/** The grid every pin and wire sits on. */
export const G = 20;
/** Spacing on the sheet. */
export const SPACE = {
  floor: 160,  // between one row of a ladder to ground or supply and the next
  tallPot: 180, // the same for a pot, which is taller
  column: 120, // between parts standing side by side
  stack: 80,   // between feedback parts over one transistor
  slack: 60,   // the widest empty stretch that is left alone
  edge: 100,   // from the sheet's edge to the drawing
};
/** What a wire costs: rule 6 as numbers. The search for a path and the judgement of the finished sheet use the same list. */
export const PRICE = {
  step: 1, bend: 40, crossing: 35,
  name: 4,       // running through the room kept for a name
  wrongWay: 25,   // a ground mark pointing up, or a supply mark pointing down
  crowded: 30,    // a rail mark with something right behind it
  broken: 1000,   // a net that could not be wired and had to be flagged
  height: .05, width: .025, // the size of the sheet, so ties go to the tighter one
};
/** How far a part may slide to stand in line, sideways and up or down, and how many rounds of it. */
export const SLIDE = { x: 400, y: 200, rounds: 4 };
/** Hardening: how far a part you placed may step to stand in line, what each grid square of that costs, and how long to look: rounds, spots per part, and drawings in all (fewer on a big sheet, where each takes longer). */
export const NUDGE = { reach: 80, price: 2, rounds: 3, tries: 10, looks: 250 };
/** Regravitating: how often the neighbours are looked up again, how many small pulls each time and how strong, the air between rooms, and how many grid squares a part looks round for a straight line. */
export const GRAVITY = { rounds: 4, steps: 60, pull: .5, air: 14, look: 3 };
/** Devices with legs of their own, as opposed to parts with two ends. */
export const DEVICES = new Set(['npn', 'pnp', 'nmos', 'njf', 'opamp']);
