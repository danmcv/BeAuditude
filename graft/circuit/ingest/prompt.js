// WHY: the quality of a reading is mostly the quality of the question. The answer is plain data that ingest/compile.js can check.
const SHAPE = `{"name": "...", "supply": 9, "purpose": "one sentence: what kind of circuit this is",
 "parts": [
  {"id": "R1", "type": "R", "value": "4.7k", "pins": ["a", "b"], "does": "..."},
  {"id": "Q1", "type": "NPN", "model": "2N5088", "pins": ["collector", "base", "emitter"], "does": "..."},
  {"id": "FUZZ", "type": "POT", "label": "FUZZ", "value": "100k", "taper": "A", "pins": ["clockwise lug (3)", "wiper (2)", "counter-clockwise lug (1)"], "does": "..."},
  {"id": "SW1", "type": "SWITCH", "label": "FAT", "options": ["on", "off"], "pins": ["common", "throw for on", "throw for off"], "does": "..."}],
 "stages": [{"label": "Input booster", "from": "IN", "to": "n4", "parts": ["C1", "Q1", "R1"], "aside": false}],
 "unsure": ["short notes on anything you could not read or had to guess"]}`;
const RULES = `Read this circuit schematic and return it as data. Work wire by wire: a mistake in what joins what matters far more than a mistake in a value.

Joints (nets)
- Every "pins" entry is the name of the joint that pin sits on. Two pins are connected if and only if they carry the same name. Invent short names: n1, n2, n3.
- Reserved names: IN is where the guitar signal enters the circuit, OUT is where it leaves to the amp, GND is ground, VCC is the supply rail.
- Wires that only cross are NOT joined. They are joined at a dot, or where one wire ends on another (a T).
- The same label or symbol in two places (Vref, VB, +9V, A, B) is one joint.

Types and pin order
- R, C, L: two ends. D: [anode, cathode]. Zeners and LEDs are D with the model named.
- NPN, PNP: [collector, base, emitter]. The arrow is on the emitter: out for NPN, in for PNP. NMOS and NJF: [drain, gate, source].
- OPAMP: [output, + input, - input], one entry for each op-amp, supply pins left out.
- POT: [clockwise lug, wiper, counter-clockwise lug]. If the lugs are numbered these are 3, 2, 1. Clockwise is louder or more. Trimmers are POT too. A wiper tied to a lug has the same joint name. An unused lug is null.
- SWITCH: [common, throw, throw, ...] with "options" naming each throw in the same order; an unused throw is null. A switch with two poles is two SWITCH entries with the same "gang" name and the same options.
- Leave out: the bypass footswitch, the status LED, jacks, the battery, and polarity protection. A resistor and capacitor that filter the supply stay in.
- If the supply is negative (a positive-ground PNP fuzz) give "supply": -9 and still call that rail VCC.
- Use the ids printed in the picture. If there are none, number them R1, C1, Q1 from left to right. Write values as printed. If a value cannot be read, use "" and say so in "unsure".

Stages and purposes
- "stages" cut the signal path from IN to OUT into 2 to 6 blocks a pedal builder would name: booster, clipping, tone stack, recovery, output. Each starts at the joint where the one before ends. The first starts at IN, the last ends at OUT. A loop or a bias supply beside the path gets "aside": true.
- "does" says what that part does here in one plain sentence, not what such parts do in general.

Before you answer, check: every joint except IN and OUT appears on at least two pins; every transistor has all three pins; the signal can be followed from IN to OUT.`;
/** The question for a first reading. crops: how many close-ups follow the whole picture. */
export const askRead = ({ name, note, crops }) => `${RULES}\n${name ? `\nIts owner calls it "${name}".` : ''}${note ? `\nThe owner adds: ${note}` : ''}${crops ? `\n\nThe first image is the whole schematic. The other ${crops} are close-ups of it, left to right then top to bottom, overlapping a little. Use them to read values and dots; do not list a part twice.` : ''}\n\nReply with only one JSON object in this shape:\n${SHAPE}`;
/** The question for a second look, with what the library found wrong or what the owner says is wrong. */
export const askAgain = ({ reading, problems, said }) => `${RULES}\n\nHere is an earlier reading of the same picture:\n${JSON.stringify(reading)}\n\n${problems.length ? `A checker found these faults in it:\n- ${problems.join('\n- ')}\n` : ''}${said ? `The owner looked at the result and says: ${said}\n` : ''}\nLook at the picture again at those places, correct them, and keep everything that was right. Reply with only the full corrected JSON object, in this shape:\n${SHAPE}`;
