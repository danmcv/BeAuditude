# Open Graft (working name)

A modular workbench that joins four ways of looking at one design: where a circuit **rests** (DC), how it **moves** (waveforms and sound), where its **gain** happens (process blocks), and what it **relates** to (a graph of wires, flows, influences and ideas).

## Why it exists
*Open question for Daniel. Write it in `purpose` in the project file. Every feature should be able to point at it.*

## The four rules
1. **One plain file is the design.** People and AI read and edit the same `project.json` and `circuit.txt`. Views never keep their own copy.
2. **Engines know nothing about screens.** Everything outside `ui/` runs in a browser, in Node, or in a test.
3. **Suggesting is not deciding.** Anyone may propose a value, with a reason. Only an approval changes what is "built".
4. **Measured beats asserted.** Values are marked built, measured, drawing or assumed. Influence is computed by turning a part, never typed in as fact.

## Modules
| Folder | Question it answers | Depends on |
|---|---|---|
| `core/` | What is the design, and why? Values, proposals, decisions | nothing |
| `circuit/` | What do the volts and amps do? Netlist, devices, solver, bench trims | nothing |
| `signal/` | What would you hear? Tone, harmonics, pluck, audio | a circuit |
| `process/` | Where is the gain? Blocks, series, parallel, feedback loops, delay | nothing, plus one bridge from a circuit |
| `graph/` | What is connected to what, and in which sense? Which stage is a part in, and does the drawing match the netlist? | a project and a netlist |
| `ui/` | How does a person see all of it at once? | all of the above |

## Adding things
- **A device:** one entry in `circuit/devices.js` (pins, defaults, current and slope).
- **A project:** a folder in `projects/` with `project.json` and `circuit.txt`. Add a layout file (named in `layout` in the project) to get a schematic you can click.
- **A part in the schematic:** one line in `circuit.txt`, then one symbol and its wires in the layout file. `npm test` says if the drawing and the netlist disagree.
- **A kind of symbol:** its pins in `graph/layout.js` and its shape in `ui/symbols.js`.
- **A process block:** any function from frequency to a complex gain.
- **A view:** a function in `ui/app.js` that reads `state` and draws. The page has three viewports, each with a front (what you do) and a back (why it comes out that way): Signal (waveform, Bode plot), Circuit (schematic, one zone alone with its resting currents and voltages), Part (value, purpose). A view that is flipped away is not computed. A control sits on the thing it changes: knobs and pick strength under the waveform, switch positions clickable on the schematic. There is no part menu: a part is chosen by clicking it, and whatever has no symbol is listed under "Not on the drawing".
- **A kind of relation:** one line in `KINDS` in `graph/relations.js`.

## Stages and zones
Nobody types in which stage a part belongs to. `graph/stages.js` reads it off the wiring, using the stages' start and end points in the project, and the schematic shades each stage around its parts. The rule, in Daniel's words: a resistor extends a zone; a capacitor on a side branch makes a hemizone and pairs with an inductor found there; a capacitor in the signal path is a bridge, where two zones overlap, or a semizonal bridge inside one zone; a part that leads back around one or more transistors closes a loop zone. An observed stage and a written purpose are proposals until the person agrees. A part listed under a stage in the project is the person's choice and overrules the wiring.

## Joining bloom-graft
Daniel is folding this work into [bloom-graft](https://github.com/danmcv/bloom-graft), where cyberontocurationism will use it as a tool kit. Nothing has been moved yet. What is ready to go, and what each piece expects:

| Piece | What it gives | What it expects |
|---|---|---|
| `graph/stages.js` | The zoning rule: zones, hemizones, bridges and feedback loops, found from the wiring | Parts, nets, supply rails and stages with a start and an end. A map of ideas needs its own version of these |
| `graph/rules.js` | The eight rules a circuit is laid out by, in plain words, and every number they use | nothing |
| `graph/draw.js` | Draws a circuit from its parts list: `place.js` finds positions, `tidy.js` lines parts up, `route.js` runs the wires | Parts with a net at every leg |
| `graph/graft.js` | Growing a circuit: every change is a step played over the file, so undo, ghosts and history are one thing. Eggs live here too | A netlist, a layout, and a tray of parts. The steps, ghosts and eggs are not about circuits; the tray is |
| `graph/harden.js` | Turns the edited circuit back into a checked sheet, keeping every line that was not touched | The same |
| `graph/gravity.js` | Resettles the parts round the transistors with even gaps | What `graft.js` returns |
| `ui/float.js`, `ui/egg.js` | The free mode: hands, tray, one + at the place a part would go, shells that shut into function blocks | What `graft.js` returns |
| `graph/layout.js` | A check that a drawing agrees with what it claims to draw | A layout file and a netlist |
| `circuit/` | Real volts, amps and gain | A netlist with real values. It could stand behind bloom-graft's DC lens, which makes up a resistance from line thickness |
| `ui/schematic.js`, `ui/symbols.js` | Drag, zoom, fly to a zone, show one zone alone | A browser page and `graph/layout.js`, so it belongs with the other screen code |

One rule for the join: here truth comes from the bench, and in bloom-graft it comes from what a person means. Every number and line should say which kind it is.

## For an AI working on this
Read `project.json` first. Propose with `project.propose(id, value, {by, why})`, never edit a built value. In the page the person sets a value with `project.set`, which can be undone and remembers what the board has until `project.built`; `project.notes(id)` is a part's lineage: every setting with its measured effect, every question with its answer. Say what a part is for with `project.proposePurpose(id, text, {by})`; only the person calls `agreePurpose`. If `project.openWhys()` is not empty, ask the person about one of them, once, when it fits. Run `npm test` after any change to an engine.

## Run it
`npm test` checks the engine against hand maths, the Dec 20 breadboard voltages and the Dec 24 model. `npm start` serves the page at http://localhost:8000.

## Known limits
- Germanium diode curve, both MOSFET gains, Q6's threshold, and the guitar and amp loads are assumptions, marked so in the project.
- The stage rule looks for feedback loops inside one stage only. A loop from a later stage back to an earlier one is not found yet.
- Op-amps have no bandwidth limit, and transistor gains of a schematic read from a picture are typical values.
- A circuit must call its input source `IN`, its output node `OUT` and its supply `VCC`. That is all the page assumes; switches, knobs, stages and names come from the project folder. To add a schematic to the **Load schematic** menu, add its folder to `projects/index.json`; `node test/run.js` then checks it like the others.
- The page shows dials from 0 to 10 and works out the pot's track from its `law` in the project. A `start` block says which part and dials it opens with.
- A shared copy, once saved, is what the page shows. Changes made to `project.json` afterwards need copying to it.
- Setting, asking or rewording in the page is not kept when the page is served locally. It says "Working on a copy".
- The level and phase plots and the stage gains are for a very quiet note, before anything clips.
- Not checked yet: touch on a real phone (pinch, drag, tapping a switch), and dark mode.
- No transistor capacitances yet. Process blocks have no editor on screen yet.

## Opening it on your own computer

- **Double click:** `node tools/onefile.mjs` makes `open-graft.html`, one file with everything inside. No server needed.
- **Localhost:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

Neither one saves proposals. The shared page on claude.ai does.

## One library, carried forward

Daniel's rule (Dec 30 2026): any change to a module goes into every later version.
- There is one copy of each module. A pedal is only data in `projects/`; it never gets its own copy of an engine or of the page.
- This repo is the source. The published page is packed from it with `node tools/pack.mjs`, never edited on its own.
- A change to a module gets a line in `CHANGES.md` and a new version in `package.json`. The page shows that version at the bottom.
- `node test/run.js` loads every schematic in the menu, so a change made for one pedal cannot quietly break another.
- When a `project.json` changes, raise its `edition`. The page then says so if the shared copy is behind.

## Checking a pedal and redoing its wave analysis

    node check.mjs projects/heavy-master          wiring slips, carried values, resting voltages, what each control does
    node tools/waves.mjs projects/heavy-master    redraws every plot (waves.svg) and lists the numbers that moved

`waves` in project.json says which voices to play and which controls to sweep. A knob's `law` and `flip` turn its dial
number into its share of the track. Both tools use the same engine, so they agree with each other by construction.
