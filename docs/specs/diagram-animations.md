# Diagram animations: Cues on a timeline, played in the editor, in Presentation, in embeds and on Attached Diagrams

## Problem Statement

A Diagram shows a process all at once. When I explain a process (a purchase-to-pay flow, a system landscape, how a request moves through services), the order of things matters: this step happens, then this one lights up, then data flows along this Edge, and only then does this Node appear. Today the only way to show that is to talk over a still picture or to copy the Diagram several times. I want to animate a Diagram so the process unfolds in order, play it while I explain it, and share it so others can watch it too.

## Solution

Every Diagram can have an **Animation**: a list of **Cues** shown as bars on a time ruler under the canvas. A Cue applies one **Effect** to one Node or one Edge:

- **Node Effects:** appear (fade or grow), disappear (fade or shrink), change color (to another fill), change size (scale), pulse (a few times, or until the end), highlight (a glow).
- **Edge Effects:** draw on (the line traces itself from source to target), disappear, change color, change thickness, flow (dashes moving along the line in its direction), token (a dot that travels along the Edge from source to target, once or repeatedly).

Each Cue starts **after previous**, **with previous** or **at** an exact time. It has a delay and a duration, and you can drag its bar to change them. **Pauses** split the Animation into **Steps**.

An Animation plays in two ways:

- **Continuous:** play, pause, scrub and loop, ignoring the Pauses.
- **Stepping:** the Animation stops at each Pause and goes on with a click, Space or the arrow keys. The left arrow goes back a Step.

It plays in four places:

- **The editor**, to preview and scrub while building the Animation.
- **Presentation mode**, a full-screen, read-only view for showing the Diagram to people.
- **Embeds**: the iframe embed plays it with its own controls.
- **Attached Diagrams**: the picture on a Concept, Process or Project page plays it.

A Diagram without an Animation looks and behaves exactly as it does today, and Export PNG always draws the Diagram as it is, without the Animation.

## User Stories

### Building an Animation

1. As a Diagram author, I want to select a Node and add an Effect to it, so that it becomes a Cue on the timeline.
2. As a Diagram author, I want to select an Edge and add an Effect to it, so that I can animate connections as well as boxes.
3. As a Diagram author, I want to select several Nodes and Edges and add the same Effect to all of them in one go, with the first starting after previous and the rest with previous, so that a group animates together without adding Cues one by one.
4. As a Diagram author, I want a timeline panel under the canvas that I can open and close, so that it stays out of my way when I'm only drawing.
5. As a Diagram author, I want each Cue shown as a bar on a time ruler, labelled with its Node or Edge and its Effect, so that I can see what happens when.
6. As a Diagram author, I want to drag a Cue's bar sideways to change when it starts, so that I can retime it directly.
7. As a Diagram author, I want to drag a Cue's right end to change its duration, so that I can make an Effect slower or faster.
8. As a Diagram author, I want to set a Cue to start after previous, with previous or at an exact time, so that I can chain things or run them together.
9. As a Diagram author, I want Cues that follow a Cue I retime to move with it, so that a chain keeps its order without my fixing every bar.
10. As a Diagram author, I want to reorder Cues by dragging them in the list, so that I can change the order of a sequence.
11. As a Diagram author, I want to type a Cue's delay and duration in seconds, so that I can be precise when dragging isn't.
12. As a Diagram author, I want to pick a Cue's easing (linear, ease in, ease out, ease in-out), so that motion looks natural.
13. As a Diagram author, I want to duplicate a Cue, so that I can repeat an Effect on another Node quickly.
14. As a Diagram author, I want to delete a Cue with Delete or from its menu, so that I can take mistakes out.
15. As a Diagram author, I want to insert a Pause between Cues, so that the Animation waits for me there when stepping.
16. As a Diagram author, I want Pauses drawn as clear markers on the ruler, so that I can see where the Steps are.
17. As a Diagram author, I want selecting a Cue to select its Node or Edge on the canvas, and the other way round, so that I always know which element a Cue moves.
18. As a Diagram author, I want a Node or Edge that has Cues to show a small mark while the timeline is open, so that I can see what's animated at a glance.
19. As a Diagram author, I want undo and redo to cover every change to the Animation, so that experimenting is safe.
20. As a Diagram author, I want the Animation saved with the Diagram automatically, like every other change, so that I never lose it.
21. As a Diagram author, I want Cues of a Node or Edge I delete to go with it, so that the Animation never points at nothing.
22. As a Diagram author, I want a copied and pasted Node or Edge to come without its Cues, so that pasting doesn't make surprise animations.
23. As a Diagram author, I want to zoom the time ruler, so that I can work on long and short Animations alike.

### Node Effects

24. As a Diagram author, I want a Node to appear by fading in or by growing from its centre, so that I can introduce it at the right moment.
25. As a Diagram author, I want a Node that appears later to be hidden before its Cue, so that the audience sees it arrive.
26. As a Diagram author, I want a Node to disappear by fading or shrinking, so that I can take it away when it's done.
27. As a Diagram author, I want a Node to change to another fill (a palette color or a color of my own) and keep it, so that I can show a change of state.
28. As a Diagram author, I want a Node to grow or shrink to a scale I choose and stay that size, so that I can stress it.
29. As a Diagram author, I want a Node to pulse a number of times or until the end, so that I can draw attention to it.
30. As a Diagram author, I want a Node to glow for the length of its Cue, so that I can highlight the active step.
31. As a Diagram author, I want Effects to work on every shape, Frames and Texts included, so that every part of the drawing can take part.

### Edge Effects

32. As a Diagram author, I want an Edge to draw itself on from its source to its target, arrowhead last, so that a connection visibly forms.
33. As a Diagram author, I want an Edge to disappear, so that I can show a connection ending.
34. As a Diagram author, I want an Edge to change color and keep it, so that I can show a path becoming active.
35. As a Diagram author, I want an Edge to change thickness and keep it, so that I can stress a path.
36. As a Diagram author, I want an Edge to show flow (dashes moving in its direction) for a while or until the end, so that I can show that something streams along it.
37. As a Diagram author, I want a token (a dot in a color I choose) to travel along an Edge from source to target, once or a number of times, so that I can show one thing (a request, a document) moving through a process.
38. As a Diagram author, I want a token to follow the Edge's real path (curved, straight or step), so that it stays on the line.
39. As a Diagram author, I want flow and tokens on a two-way pair to move in each Edge's own direction, so that the pair still reads correctly.
40. As a Diagram author, I want Effects on Dividers (draw on, disappear, color), so that separators can take part too.

### Playback

41. As a Diagram author, I want a Play button in the timeline that plays the whole Animation from the playhead, so that I can preview it.
42. As a Diagram author, I want to drag the playhead to any time and see the Diagram as it is at that moment, so that I can check a single frame.
43. As a Diagram author, I want to loop playback, so that I can watch a part over and over while I tune it.
44. As a Diagram author, I want to switch between continuous and stepping playback, so that I can preview both ways it will be shown.
45. As a Diagram author, I want editing the Diagram to always show it in its final, unanimated state, so that I'm never editing a half-faded Node.
46. As a Diagram author, I want stopping playback to bring back the editing view, so that playback never changes what's saved.
47. As a presenter, I want a Present button that opens the Diagram full screen, read-only, at the start of its Animation, so that I can show it to people.
48. As a presenter, I want Space, the right arrow and a click to go to the next Step, and the left arrow to go back one, so that I can talk through the process at my own pace.
49. As a presenter, I want Home and End to go to the start and the end, so that I can restart or skip ahead.
50. As a presenter, I want a small step counter and play controls that fade when idle, so that they don't distract.
51. As a presenter, I want to pan and zoom during Presentation, so that I can point at detail.
52. As a presenter, I want Escape to leave Presentation and return to the editor, so that getting out is obvious.
53. As a presenter, I want Presentation to follow the app's light or dark theme, so that it matches the room I'm presenting in.

### Embeds and Attached Diagrams

54. As someone embedding a Diagram, I want the embed to carry the Animation and play it with its own controls, so that people reading my page can watch the process.
55. As someone embedding a Diagram, I want to choose in the Embed dialog whether the embed plays automatically, loops or waits for a click, so that it fits the page it's on.
56. As a viewer of an embed, I want to step through it with clicks or the arrow keys, so that I can follow at my own pace.
57. As a viewer of an embed, I want pan, zoom and tooltips to keep working, so that animation takes nothing away from the existing embed.
58. As a reader of a Concept, Process or Project page, I want an Attached Diagram with an Animation to show a Play control, so that I can watch the process where I read about it.
59. As a reader, I want an Attached Diagram to show the final state until I press Play, so that the page doesn't move by itself.
60. As someone embedding a Diagram, I want an embed of a Diagram without an Animation to be exactly as it is today, so that existing embeds don't change.

### Files, export and compatibility

61. As a Diagram author, I want Export PNG to draw the Diagram without the Animation, so that the picture shows everything.
62. As a Diagram author, I want a Diagram saved before Animations existed to open unchanged and not be rewritten just for being opened, so that nothing old changes under me.
63. As an agent writing a Diagram file, I want to describe an Animation in the file, with Cues naming Nodes and Edges as the file already names them, so that I can produce animated process Diagrams.
64. As an agent writing a Diagram file, I want the import to report every mistake in an Animation (unknown Effect, unknown target, bad timing) with where it is, so that I can fix them all in one go.
65. As someone importing a Diagram file, I want the imported Diagram's Animation to play exactly as described, so that agent-made Animations are usable straight away.
66. As a Diagram author, I want to export a Diagram as a Diagram file (JSON), with its Animation, so that I can back it up, share it, or hand it to an agent to change.
67. As a Diagram author, I want exporting a Diagram and importing the file to give back the same Diagram with the same Animation, so that the round trip loses nothing.

### Accessibility

68. As a viewer who prefers reduced motion, I want pulses, flow and tokens toned down or replaced by a still highlight, and other Effects shortened to quick fades, so that the Animation doesn't make me unwell.
69. As a keyboard user, I want every timeline control (Cues, Pauses, the playhead, play/step buttons) to work with the keyboard, so that I can build Animations without a mouse.
70. As a screen reader user, I want each Step to be announced with what it shows ("Step 3 of 7"), so that I can follow a Presentation.

## Implementation Decisions

**Vocabulary (to add to the glossary):**
- **Animation**: a Diagram's Cues and Pauses.
- **Cue**: one Effect on one Node or Edge, with a start rule, a delay, a duration and an easing.
- **Effect**: what a Cue does.
- **Pause**: a stop between Cues.
- **Step**: the stretch of an Animation between two Pauses.
- **Presentation**: the full-screen, read-only playback of a Diagram.

Avoid "keyframe", "track", "transition" and "slide" as user-facing words.

**Storage:**
- The Animation is an optional `animation` key in the canvas JSON. It is written only when it has at least one Cue, as `snap` is now, so a Diagram without one serialises byte for byte as before. The canvas parser reads an unknown or broken Animation as none, as it already does for the rest of the canvas.
- The stored shape is an ordered list of items. Each item is either a Pause or a Cue: `{ id, target: { kind: 'node' | 'edge', id }, effect, start: 'after' | 'with' | { at: seconds }, delay?, duration, easing?, options? }`. Defaults (no delay, ease-in-out, the Effect's default options) are not stored, the same way Edge options are not.
- Each Effect has its own small options: the `grow` or `fade` variant, the target fill or color (palette name or a color of the user's own, as fills and Edge colors already allow), the scale, the thickness, the number of repeats or "until end", and the token color.
- Times are stored in seconds. The list order is the authoring order, which "after previous" and "with previous" refer to.

**Timeline model (pure, no DOM and no Vue):**
- It parses and serialises the stored Animation, with the same "unknown means default" tolerance that `edgeOptions` has.
- It resolves the items into a **Schedule**: each Cue's absolute start and end, the Step boundaries (a time for each Pause), the total length, and, for every Node and Edge, its state before its first Cue. A Node whose first Cue is an appear starts hidden.
- For each Cue it gives an Effect description that the player can hand to the Web Animations API: keyframes over named properties (opacity, scale, fill color, glow, stroke color, stroke width, dash offset, draw length, position along the path for tokens), a delay, a duration, an easing, iterations and a fill mode. Effects whose end state lasts (color, size, disappear) hold it until a later Cue changes it.
- It gives the state of a target at any time t, used for the reduced-motion mode and for tests.
- Editing operations (add, move, resize, reorder, retime, delete a Cue; add or delete a Pause; drop the Cues of deleted elements) are pure functions from Animation to Animation, so the existing undo history records them like any other canvas change.
- Retiming a Cue keeps the rest of its chain in order, because "after previous" and "with previous" are resolved relative to it. Dragging a Cue that starts "at" an exact time changes that time.

**Player (a thin layer over the Web Animations API):**
- It takes a Schedule and the rendered Diagram, finds each target's element (the Node's root element; the Edge's path and arrowheads; a token element it adds over the Edge), and creates one paused `Animation` per Cue.
- Its interface: `play()`, `pause()`, `seek(t)`, `next()`, `previous()`, `toStart()`, `toEnd()`, `mode: 'continuous' | 'stepping'`, `loop`, plus reactive `time`, `step`, `steps` and `playing`.
- Seeking sets `currentTime` on every Animation, so scrubbing is exact.
- When the player is torn down it cancels everything, and the Diagram is back to its editing state. Nothing the player does is saved.
- It respects `prefers-reduced-motion` by using the model's reduced variant of each Effect.
- The Edge draw-on and token Effects need the path's length and the point at each distance along it. The player measures these from the rendered path, and measures again when the Diagram re-renders (Vue Flow redraws Edge paths when Nodes move).

**Editor UI:**
- A **Timeline** toggle in the Diagram toolbar opens a panel under the canvas with the time ruler, the Cue bars, Pause markers, the playhead and the play controls.
- **Add Effect** in the toolbar and on the right-click menu of a Node or Edge offers the Effects that fit what is selected.
- A Cue's details (start rule, delay, duration, easing, options) are edited in a small popover on its bar, built from the existing shared dialog building blocks and pickers (FillPicker, LinePicker).
- While playback is running or the playhead is off the end, the canvas is read-only. Editing anything brings the playhead back to the end.

**Presentation:**
- A **Present** button uses the existing full-screen mechanism plus the browser Fullscreen API. It mounts a read-only canvas (like the Attached Diagram preview) with the player in stepping mode.

**Attached Diagrams:**
- The read-only preview gets a Play/Step control when its Diagram has an Animation. It shows the final state until the reader presses Play.

**Embed:**
- The embed page stays one self-contained HTML file with no network access and the same content-security policy.
- It gets the Schedule as JSON and a small player script written against the same Schedule shape: it applies Web Animations to the elements of the SVG picture, which carry `data-` attributes naming their Node or Edge id.
- The Embed dialog gets playback options: autoplay, loop, or wait for a click.
- Without an Animation the page is unchanged.

**Export PNG:**
- Draws the editing state, as it does now. The player is never running during an export.

**Diagram file:**
- The Animation is part of the Diagram file in both directions. `DIAGRAM_VERSION` stays 1, and `animation` is a new optional top-level field.
- A new **Export Diagram file** action (beside Export PNG and Embed) writes the open Diagram as a Diagram file. That covers Nodes, Frames, Texts, Dividers, Edges, positions, looks, links (by Record type and title), snap and the Animation. It is the inverse of `readDiagramFile`: exporting and then importing gives back the same Diagram, Animation included. In the file, Cues name their targets by the file's own ids, never by canvas ids.
- Its Cues name targets the way the file already names Nodes and Edges. The import validates them strictly and reports every error with its path, following the existing `readDiagramFile` conventions.
- The skill description at `skills/notebook-diagram/SKILL.md` and `example.json` are updated in the same change.

**No new dependency:** the Web Animations API covers everything, including the `offset-path` motion used for tokens.

**Delivery order (each a vertical slice):**
1. Storage, the timeline model and the editor timeline with Node appear and disappear, with editor playback.
2. The remaining Node Effects.
3. Edge Effects, including draw-on, flow and token.
4. Pauses, stepping and Presentation.
5. Attached Diagrams.
6. Embeds.
7. The Diagram file: an export to a Diagram file (which doesn't exist today and is useful even without Animations, so it can come first), then the Animation in import and export, then the skill.

## Testing Decisions

- Good tests check behaviour that can be seen from outside: what the Schedule says happens when, what gets saved, what the controls show. They don't check internal function calls or the order of internal steps.
- **Timeline model (main seam):** unit tests beside the model, in the style of `layout.test.ts`, `borders.test.ts` and `undo.test.ts`. They cover:
  - after/with/at resolution
  - delays
  - chains that move when one Cue is retimed
  - Step boundaries
  - initial states, such as hidden before appearing
  - lasting end states and their hand-over between Cues
  - state at time t
  - each editing operation, including dropping the Cues of deleted elements
  - parse/serialise round trips, including that a canvas without an Animation serialises exactly as before
  - tolerance of unknown or broken stored data
- **App-mounting UI tests** (`<topic>-ui.test.ts`, as `diagram-ui.test.ts` does): adding an Effect from the toolbar and the context menu; editing a Cue's timing and options; Pauses; undo/redo; the saved canvas; and that Cues go with deleted elements. They also cover the play/step controls and the state they report (time, Step x of y) and Presentation opening and closing with its keys. The test DOM has no Web Animations API, so the player is replaced with a stub that records calls, or the tests check the player's reactive state. Real rendering is out of reach in these tests.
- **Embed tests** (`embed.test.ts`): the page contains the Schedule and the player only when there is an Animation, keeps its content-security policy, and carries the playback options. A page without an Animation is unchanged.
- **Diagram file tests** (`diagram-file.test.ts`): valid Animations import, and each kind of mistake is reported with its path. A round-trip test exports a canvas with every kind of element and an Animation, imports the file again, and checks that the two canvases are the same.
- **Export tests** (`export-ui.test.ts`): the PNG is unaffected by an Animation.
- No real-browser tests. That was decided: the seams above carry the logic.

## Out of Scope

- Animating position (moving a Node across the canvas) and animating Node text or labels.
- Camera moves (pan or zoom as part of the Animation).
- Audio, narration, or captions tied to Steps.
- Exporting the Animation as video or GIF.
- More than one Animation per Diagram.
- Triggers other than time and Pauses, such as clicking a Node in the embed to play a branch.
- Cues in the clipboard, and copying an Animation between Diagrams.

## Further Notes

- Edge rendering already draws arrowheads as separate polygons with inline styles, because html-to-image drops CSS on SVG. Draw-on and the color and thickness Effects have to animate the arrowheads together with the path, and the embed relies on inline styles too.
- Vue Flow sets transforms on Node wrapper elements for position. Scale and glow Effects must apply to the inner Node element, never the wrapper, or they will fight the layout.
- Attached Diagrams and Presentation mount extra Vue Flow stores. Each player must be scoped to its own canvas root, so two previews on one page never drive each other's elements.
- The flow Effect builds on the dashed line style. On an Edge that is already dashed it moves the existing dashes, and on a solid one it adds temporary dashes.

## Second round: the Animate dock, more Effects, curves and explanations

Asked for after the first round: more Token options, more Effects, looping, keys for the timeline, the Effect menu as a larger dock at the right, a curve editor, and something that pops up to explain what is happening.

- **Effects**, grouped as Enter, Exit, Emphasis, Motion, Lines and Explain. Added: slide in and out (from a side), shake, bounce, spin, blink, spotlight (dims everything else), move (by a distance, kept), Callout (a speech bubble beside a Node) and Caption (a banner at the top or bottom of the view, a Cue with no Node or Edge). Dividers also take blink, spotlight, move and shake.
- **Tokens**: a dot, square, diamond, arrow (turned along the line), star, or an emoji or short word; a size; a train of up to 12; their own color; either direction. Flow can run backwards too.
- **Looping**: besides the whole Animation looping and Effects repeating until the end, a Pause can loop: stepping, the Step before it plays over and over until the next click.
- **Curves**: eight named curves (smooth, even, speed up, slow down, overshoot, wind up, bounce, elastic) or a Bézier of one's own, edited by dragging two handles or with the arrow keys, with a preview.
- **Callouts and Captions** can hold: they stay while playback waits at the end of their Step and fade as the next starts.
- **The Animate dock** sits beside the drawing while the timeline is open, a card the drawing makes room for. Its Effects tab lists every Effect as a tile with a hint, dims those the selection can't take, and filters as you type (Enter adds). Its Cue tab holds every setting of the picked Cue, the curve among them; its Pause tab the loop.
- **Keys**, with the focus in the timeline: Space or K plays, L and J step, comma and period nudge the playhead, Home and End, S stepping, R loop, A the dock, E the curve, P a Pause, C a Caption, Ctrl D duplicate, Delete, + and -, ? lists them.
- Stored as before: each option only on the Effects that take it, and only when not its default. Diagram files take every option, with a message for each mistake; a Caption names no `target`. The embed plays all of it.
