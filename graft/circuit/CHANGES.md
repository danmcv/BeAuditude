# Changes to the library

Every pedal uses this one library. A change made for one schematic lands here, so the next version of every schematic has it.

## 0.21.2, 2026-12-31
Daniel's bug report: on Common Machine, the small picture of what surrounds INFLEXION was mangled, because seven parts share Q4's base.
- **The signal path first.** A crowded picture shows what comes in, the part, and what it feeds. Bias and feedback wait behind "+5 more", which opens them and shuts them again. A picture that is not crowded shows everything, as before. `around` in `graph/stages.js` gives every part a role: path, bias or feedback.
- **R50 stands on the before side.** It brings signal to the same base INFLEXION feeds, so it is another way in, and joins the line from the left. It was on the after side for two reasons: the picture went by where the junction was drawn, and the signal direction through R50 was worked out backwards, because the side branch through C51 reaches that base in fewer parts than the main path does. The main path now sets directions first, and branches follow, nearest junction first.
- **No slanting line over a transistor.** What hangs on a base drops straight down or up from it, then runs level to its name. A test point's number moves to wherever no line runs through it.
- A new check draws this junction from a small made-up circuit, folded and open.

## 0.21.1, 2026-12-31
Two passes looking for errors: thousands of random edits to the circuits, and random clicking, dragging and typing on the page itself.
- **Saved work is safer.** An edit made in the first moment after opening a schematic, before its saved copy arrived, would have been written over that copy. Now nothing is written until the saved copy has been read, and early edits are added on top of it. An older copy coming back can no longer undo a newer edit either.
- Harden could refuse when two parts drawn leg to leg had their joint cut, because they stood on the same spot. One of them now steps aside.
- A trimmer whose test joint was cut away crashed the bench. It now keeps the setting it had in the untouched circuit.
- Fixed crashes: a key pressed while carrying a part, a key pressed while a schematic is loading, and the small drawing when the selected part has just gone.
- A leg off the grid gets its short lead when its net is drawn as a label.
- Choosing a schematic no longer keeps the keyboard, so F works straight away.

## 0.21.0, 2026-12-31
Daniel: G for reGravitate, with the transistors as anchors.
- **Settle (G)**: transistors hold still, and in a stage without one its diodes do. Everything else resettles round them with even gaps, joined legs in line and nothing overlapping. With several parts picked, only those move. It is one step, so Undo takes it back, and pressing it again stops once nothing improves. `graph/gravity.js`, with its numbers in `graph/rules.js`.
- Nets drawn as labels (LOOP, TAP, REF) pull on nobody.
- **Bridge** no longer joins two ends when another part sits across them, as C7 and Q3 did across R11. It takes the part out, says why, and leaves the joining to you.
- A line from a part back to itself goes round the body where it can be seen, and a part shorted that way says so. Move never makes one by accident; Wire does, on purpose.
- **Shape a line**: rest on it for a moment and a grip appears. Pull it, and the shape stays with the line wherever its parts go. Double-click the grip to let it go.
- A line that crosses the empty corner of a part's box, like Q3's loop, can now be taken hold of. Only the drawn symbol itself comes first.
- **Delete** is its own move: gone, with no ghost. Undo and the slider still have it. T or D makes a ghost.
- **Moves (?)** lists every move and its key.
- Lining up a big sheet for Harden is quicker, and says so while it works.

## 0.20.0, 2026-12-31
Daniel: keys under one hand, and a ghost that still belongs.
- **Keys**: Q move, W wire, E egg (round the picked parts when there are several), R turn, T or D ghost, F Float, H Harden, Ctrl Z and Ctrl Y for the history. They work anywhere on the page except while typing.
- **Ghosts** (Daniel: "transicipate") are out of the circuit but not out of sight. Faint lines still reach for the joints they left, and never pull the real lines. The same key brings the part back. A ghost can be dragged out of the way.

## 0.19.0, 2026-12-31
Daniel: the hardening is where the rules need to shine, or work together with the graph.
- **Harden** now lets the drawing rules speak before it draws. Each part you touched may step up to four grid squares to stand in line, wherever that saves bends, crossings or wire by the prices in `graph/rules.js`. Parts you did not touch stay put.
- That is one step in the history ("9 parts lined up by Harden"), so Float and Harden show the same places, and Undo takes it back.
- **Float** has the same eye: a part carried near a straight line clicks into it, with a thin guide to what it lines up with. Hold Alt to place it freely.

## 0.18.0, 2026-12-31
Daniel played with Float: how do wires, ground and VCC move, and can the nameplates?
- **Wires**: drag one by its nearer end to carry that end to another joint, or let go in the open to cut it. Click one, then Delete, cuts it too.
- **Ground and VCC** are in the tray, and can be put on a leg or a line. Dragging from a mark that is already there gives the same supply to another leg and keeps the first. Click one, then Delete, takes it off.
- A leg dragged onto a loose leg now wires the two together. Before, it let go of its own joint, which is how R12 lost its supply to Q5.
- **See it before it lands**: the part in your hand is drawn where it would go, with dashed lines to the joints it would reach. R or a right click turns it, or swaps its ends when both are joined.
- **String it up**: with a two-ended part picked from the tray, click one joint and then another, and it hangs between them. Click open space second and that end stays loose.
- A transistor turns through all four ways up, and a PNP arrives with its emitter on top.
- **Nameplates** of stages can be dragged. They still follow their parts, and stay put in Harden.
- Fixed: a ghost brought back to a crowded place lost its position.

## 0.17.0, 2026-12-30
Daniel: HARDEN and FLOAT.
- **Float** lets the circuit change: move parts, drag a leg to another joint, wire joints together, take parts out, bridge them, and graft new ones from a tray (R, C, diode, pot, NPN, PNP, MOSFET, op-amp). It keeps running on the bench as it changes. **Harden** draws the result as a checked sheet and leaves every line alone that was not touched.
- The gestures are bloom-graft's: into a line, beside a part, off a joint. Only one + is ever shown, at the place the part in your hand would go.
- The circuit file is never edited. Each change is a step kept with the project, so taken-out parts stay as ghosts, a click brings one back, and a slider walks through the history.
- **Eggs**: a translucent shell round some parts or a whole zone, with a name. Shut, it is a function block with its gain curve on the shell; eggs shut by themselves when zoomed far out. Drag a part over the shell to put it in or take it out.
- Values can be typed the way they are printed: 4k7, 2R2.

## 0.16.0, 2026-12-30
Daniel: are the drawing rules getting cluttered? A second reviewer read them, every rule was switched off in turn to see what it earned, and the ones that earned nothing are gone.
- `graph/rules.js` holds the eight layout rules in plain words and every number they use. `graph/draw.js` is now four short modules: `place`, `route`, `tidy` and the few lines that call them.
- Gone: the random shaking, the stay-home fee and its discount, the pre-planned wires, the clock. The same circuit now gives the same drawing on any computer, with fewer bends and crossings.
- New in their place: legs that point at each other are joined straight first; a standing part slides only sideways and a lying one only up or down, so rows stay level.
- The drawing check now also catches a part joined the wrong way round and a wire through a part's body.
- The slider's bars show what the value under the slider changes against the value that is set, for each measurement.
- The plucked plot shows about eight waves of any note: 100 ms at low E, 25 ms at high E.

## 0.15.0, 2026-12-30
Daniel: Set, Undo and Ask on a value.
- **Set** makes the slider's value the part's value at once and answers with what it did, measured before against after. **Undo** steps back, one Set at a time. The part stays marked "not built yet" until "It's built" is pressed in the notebook.
- **Ask** opens a box, **Ask now** sends it to Claude with the whole circuit, **Close** puts it away. The question and answer are kept with the part and in the notebook.
- `ui/claude.js`: the one way to Claude, shared with the picture reader.

## 0.14.0, 2026-12-30
Daniel: "where the gain happens" as a side to side story.
- `ui/story.js`: one node a stage in a line, each as high as the signal stands there against the guitar at 0 dB, with the step between neighbours on the line. A value on trial draws the built line dashed behind it. Choosing a node goes to that stage.

## 0.13.1, 2026-12-30
Daniel, on his Modal Drive: R22 should stand in line with D2, and SUBSTANCE should turn so C17 hangs straight down.
- Parts now slide into line with the parts they are joined to, before the settling and again after it.
- A pot on the signal line turns so its far lug points at the rail it leads to.
- The planned signal line is never rerouted when a side part moves.

## 0.13.0, 2026-12-30
Daniel: untangle, resettle, square up again; words orbit their part.
- `graph/draw.js` rewritten. The signal runs in one straight line, biasing comes in from above and below, feedback parts stack over their transistor. Then it settles: the worst-wired part is moved, turned or swapped, everything is wired again, and the change stays only if the sheet got calmer. Empty stretches close up; the sheet is taller.
- `settleWords` in `graph/layout.js`: each name tries every side of its symbol and settles where it covers least. Hand-placed drawings use it too, starting from the side they ask for.
- Stage names slide along the top of their stage to a clear spot.

## 0.12.1, 2026-12-30
- Fixed: the picture reader could sit on "Looking for Claude…" with its button locked. It now reaches for Claude when pressed, and says plainly what is in the way.

## 0.12.0, 2026-12-30
Daniel: drop in a picture, get a schematic in this style.
- **Add a schematic from a picture** (`ingest/`): Claude reads the picture as a list of parts and joints, `compile.js` checks it and builds the project files, and anything odd is sent back once for a second look. Saved ones sit in the Load menu.
- `graph/draw.js` places a circuit from its parts list alone: spine first, rail parts hung from it, side paths under it, then wires that can only make legal drawings. Tested by redrawing both pedals.
- New parts in the engine: PNP, JFET, op-amp and inductor.

## 0.11.0, 2026-12-30
- A state also remembers the part value being tried, and shows it in its name.
- **Hear** plays the live sound and the ghost at the same average loudness, and says how far apart they really are.
- A switch marked `sings` in the project shows the note the pedal sings with the strings quiet (HOWL).

## 0.10.0, 2026-12-30
- **States**: + keeps the dials and switches, a click puts them back, and the dot beside one shows it as a ghost on every plot. Start is how the schematic opens.
- Fixed: Held measured high notes before the bias had settled. It now waits a tenth of a second whatever the note.
- Results are kept under the settings that made them (400 of them), so a state you have seen before draws at once.
- Zooming is eased and limited per notch (`ui/wheel.js`). Room below the page for dragging the last line.

## 0.9.1, 2026-12-30
- Three lines to drag, each with a grip: one between plot and part, one under both (the schematic slides with it and keeps its size), one under the schematic.

## 0.9.0, 2026-12-30
- Arrows either side of the part's name walk back and forward through the parts you have stood on.
- The small drawing has lighter boxes, makes itself smaller when a part is busy, and can be dragged and zoomed like the schematic.
- The edges between the panels can be dragged. Double-click puts one back. The sizes are remembered.
- The schematic has a firm border.
- `tools/onefile.mjs` packs the whole workbench into one file that opens with a double click.

## 0.8.0, 2026-12-30
Daniel's layout.
- The part sits beside the plot (a quarter to three quarters) and the schematic is the full width under both, with its buttons below it.
- In the signal panel: app buttons, then the pedal's switches, then the plot, then every slider.
- Two kinds of button. The app's are plain tabs; the pedal's are boxed and named.
- In the small drawing, power and ground sit in the middle of their zones and the lines lean out to the legs.

## 0.7.0, 2026-12-30
- Nothing on the page asks to be approved. The phrase for a part just sits there; "Change this" opens the wording and the stage when wanted.
- The plucked wave fills the height of its plot, which is the same size as the others. Its volts are at the side.
- Everything is denser, so the signal, the circuit and the part fit on one screen. Touch screens keep larger buttons.

## 0.6.0, 2026-12-30
Daniel: a transistor is not a circle node.
- "What it touches" is now a small schematic (`ui/around.js`). Transistors are their own symbol with three legs, and lines go to the leg they belong to.
- Junctions are dots with the test point numbers of the big drawing.
- A part across two legs (C15 on Q5) lies across them.
- Every transistor in sight shows its own way to power and ground. `around` replaces `neighbours` in `graph/stages.js`.

## 0.5.4, 2026-12-30
- In the X, a transistor's own power and ground parts sit above and below, with their line going to the transistor and not to the part you stand on (Daniel's layout).
- Standing on such a resistor shows only its transistor, its rail and the other half of its divider.

## 0.5.3, 2026-12-30
From Daniel asking whether R103 belongs to C101 or to Q10.
- In the X, a part to power or ground that sits on a transistor's pin belongs to that transistor. Its neighbours show it dotted, "for Q10".
- A filtered supply (R37 with C100, R_F with C_F) counts as power.

## 0.5.2, 2026-12-30
- **Plucked** is taller and has an average line, taken over one wave at a time, so a dip after the pick and its recovery show.
- "Not on the drawing" is now "Numbers behind the model", in plain names with their values. Ideas are no longer listed there.

## 0.5.1, 2026-12-30
- **Plucked** shows the first 100 ms at full height. The outline of the whole note is gone: it did not say much to Daniel.

## 0.5.0, 2026-12-30
Daniel's X.
- "What it touches" is an X: before on the left, after on the right, power above, ground below. The sides are read from the wiring (`directions` and `neighbours` in `graph/stages.js`).
- "Flow" is gone (it only said which stage a part is in, which the text above says). "Influence" is gone from the picture: each line of "If you turn it up" now opens the plot that shows it.
- "Meaning" became "Why it is this way": every decision that names the part, including those from the design it was carried over from.

## 0.4.0, 2026-12-30
From Daniel: show the transient, clear the bottom, and stop asking one project's questions.
- **Plucked**: one string from silence, its attack and its whole length, beside the pluck that went in.
- **Harmonics**: a bar for each, with its musical interval.
- One **Note** control for every plot, the stage gains and the sound.
- "What it moves" is now "If you turn it up": six standard measurements in a fixed order, at the settings on screen. It no longer singles out the 2nd and 3rd harmonics.
- Proposing appears only while a value is being tried. Proposals, reasons and open questions share one closed Notebook.

## 0.3.0, 2026-12-30
From Daniel asking where GROUND's bump was.
- The Bode plot is split in two: **Level** and **Phase**, each with the full height. One line, one meaning.
- A faint line keeps the settings the page opened with, and the words under the plot give the biggest change and where it is.

## 0.2.0, 2026-12-30
The Harmonic Monster became the second schematic, and the library learned from it.
- **Load schematic** menu. The page builds its switches, knobs, stages and title from the project folder.
- Stages can hang beside the main path (GROUND + AIR, HOWL loop), and a reference can be marked quiet.
- Dials read 0 to 10 and use each pot's real taper (`signal/dial.js`), shared by the page and the wave sheets.
- Test points find their own spot on a drawing that does not place them.
- Parts can be "carried over" or "proposed". An unbuilt design says "As drawn", not "Built".
- Sliders stay quick on bigger circuits: a short run while moving, the full run when they stop.

## 0.1.0, 2026-12-28
Strange Master: circuit, signal, process and relation engines, then the clickable schematic.
