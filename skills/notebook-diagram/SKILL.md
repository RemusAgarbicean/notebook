---
name: notebook-diagram
description: Writes a Diagram file, the JSON the Notebook app imports as a new Diagram (Diagrams list → Import a Diagram). Use whenever someone asks for a diagram, flowchart, process map, system landscape, mind map or org chart for their Notebook, or to turn notes, a process description or a list of systems into one.
---

# Notebook Diagram files

A Diagram file is one JSON object that describes a whole Diagram: its Nodes, Frames, Texts and Edges and how each looks. The user imports it from the Diagrams list (**Import a Diagram** button), which makes a new Diagram and opens it. The import checks the file strictly and lists every mistake with where it is, so follow this page exactly.

## Workflow

1. Work out what the diagram is for: the steps, systems, people or ideas (Nodes), the groups they fall into (Frames), how they connect (Edges), and any longer explanation that belongs beside the drawing (Texts). Ask only if the subject itself is unclear.
2. Write the file. Leave out positions (`x`, `y`) so the import lays everything out, unless the user gave you an exact layout.
3. Check it against the rules below, then save it as `<title>.json` (or show it in a `json` code block when you can't write files).
4. Tell the user to import it from the Diagrams list with **Import a Diagram**, and that **Tidy** in the Diagram's toolbar re-lays it out if needed.

`example.json` next to this file is a complete, valid example: a purchase-to-pay process with a decision, a two-way approval loop, Frames and a linked System.

## The file

```json
{
  "format": "notebook-diagram",
  "version": 1,
  "title": "Purchase-to-pay",
  "notes": "Optional Markdown shown on the Diagram's page.",
  "layout": "LR",
  "snap": false,
  "nodes": [],
  "frames": [],
  "texts": [],
  "dividers": [],
  "edges": [],
  "animation": []
}
```

| Field | Required | Value |
|---|---|---|
| `format` | yes | always `"notebook-diagram"` |
| `version` | yes | always `1` |
| `title` | yes | the Diagram's title, not empty |
| `notes` | no | Markdown for the Diagram's notes |
| `layout` | no | `"LR"` (left to right, the default) or `"TB"` (top to bottom): the way the import lays things out and the way Edges leave Nodes |
| `snap` | no | `true` to turn on snap to grid |
| `nodes` | no | list of Nodes |
| `frames` | no | list of Frames |
| `texts` | no | list of Texts |
| `dividers` | no | list of Dividers |
| `edges` | no | list of Edges |
| `animation` | no | the Animation: Cues and Pauses that play the Diagram step by step, see Animation |

No other fields are allowed, here or in any object below. A misspelled field is an error, not ignored.

## Nodes

```json
{ "id": "approve", "label": "Approved?", "shape": "diamond", "fill": "orange", "border": "dashed" }
```

| Field | Required | Value |
|---|---|---|
| `id` | yes | any non-empty string, unique among all Nodes, Frames **and** Texts. Use short readable ids (`"req"`, `"ariba"`). |
| `label` | yes, unless `link` is given | the text; `\n` starts a new line. Keep it short: about 30 characters a line. |
| `shape` | no | a shape name from the list below; `"rectangle"` by default |
| `fill` | no | `"grey"`, `"red"`, `"orange"`, `"green"`, `"blue"` or `"purple"`, or any color as `"#rrggbb"`; no fill by default. The palette fills switch shade with the light and dark theme; a `"#rrggbb"` fill stays as given, with black or white text, whichever reads better. Prefer the palette unless the user names a color (a brand color, say). |
| `border` | no | `"solid"` (default), `"dashed"`, `"dotted"` or `"none"` |
| `borderWidth` | no | `"thin"` (default), `"medium"` or `"thick"` |
| `link` | no | `{ "type": "<record type>", "title": "<exact title>" }`: links the Node to a Record already in the Notebook, see below |
| `width`, `height` | no | size in pixels; leave out to fit the text |
| `x`, `y` | no | top-left corner in pixels; see Positions |

### Shapes

| Use for | Names |
|---|---|
| Basic | `rectangle`, `rounded`, `pill`, `circle`, `ellipse`, `triangle`, `right-triangle`, `pentagon`, `hexagon`, `octagon`, `star`, `plus`, `parallelogram`, `trapezoid` |
| Flowchart | `terminator` (start/end), `process` (step), `diamond` (decision), `data` (input/output), `document`, `documents` (several), `predefined` (subprocess), `manual-input`, `manual-operation`, `preparation`, `delay` (wait), `display` (screen), `stored-data`, `internal-storage`, `connector`, `off-page` (off-page connector), `merge`, `extract`, `or`, `summing-junction` |
| Data and systems | `cylinder` (database), `database-stack` (several databases), `queue`, `server`, `cloud` (SaaS, internet), `component`, `folder` |
| People | `actor` (role, stick figure), `person` |
| Annotation | `note` (plain text, no border: use for comments), `folded-note` (a sticky note), `speech`, `callout`, `bracket` |
| Arrows | `arrow-right`, `arrow-left`, `arrow-up`, `arrow-down`, `arrow-left-right`, `block-arrow`, `chevron` (a stage in a sequence) |

For a flowchart: `terminator` for start and end, `process` for steps, `diamond` for decisions with Edges labelled `"yes"` / `"no"`. For a system landscape: `cylinder` for databases, `cloud` for SaaS, `server` or `component` for applications, `actor` for user roles.

### Links to Records

`link` ties a Node to a Record the user already keeps, so the Node shows that Record's title and opens it. `type` is one of `system`, `acronym`, `person`, `team`, `process`, `concept`, `snippet`, `project`, `questionnaire`, `diagram`, `bookmark`, `open_question`, `task`, `journal_entry`. `title` must match the Record's title (case doesn't matter).

Only add links for Records you know exist, from what the user told you or pasted. When no Record has that title, the import keeps the Node as plain text with `label` (or the link's title) and tells the user which links it couldn't make; nothing else is created.

## Frames

A Frame is a titled box drawn behind a group of Nodes: a phase, a team, a system boundary.

```json
{ "id": "procure", "label": "Procure", "fill": "purple", "contains": ["req", "approve", "po"] }
```

| Field | Required | Value |
|---|---|---|
| `id` | yes | unique among all Nodes, Frames and Texts |
| `label` | no | the title shown at its top |
| `fill`, `border`, `borderWidth` | no | as for Nodes |
| `contains` | no | ids of the Nodes inside it. A Node is in at most one Frame; Frames can't contain Frames. |
| `x`, `y`, `width`, `height` | no | see Positions |

## Texts

A Text is a note on the canvas, written in Markdown and shown formatted: an explanation, assumptions, open points, a legend. Nothing connects to it, so it can't be an Edge's `from` or `to`, or be in a Frame's `contains`. Use a Node with `"shape": "note"` instead for a short label that an Edge should point at.

```json
{ "id": "assumptions", "text": "**Assumptions**\n- One approver below 10k\n- Invoices arrive by email" }
```

| Field | Required | Value |
|---|---|---|
| `id` | yes | unique among all Nodes, Frames and Texts |
| `text` | yes | Markdown: `**bold**`, `*italic*`, `` `code` ``, `[link](https://…)`, `# heading`, `- bullets`, `1. numbers`, `- [ ] tasks`; `\n` between lines |
| `fill` | no | as for Nodes; no fill by default (just text on the canvas) |
| `width` | no | in pixels; 240 by default. The height follows the text. |
| `height` | no | a minimum height in pixels |
| `x`, `y` | no | see Positions |

## Dividers

A Divider is a straight line on its own, to separate parts of a Diagram: phases, swim lanes, before and after. Nothing connects to it and it has no id. Its ends are points on the canvas, so **a Diagram with Dividers needs positions** (`x` and `y`) on every Node, Frame and Text; see Positions. For groups that the layout should keep together, use a Frame instead.

```json
{ "x1": 0, "y1": 260, "x2": 900, "y2": 260, "line": "dashed" }
```

| Field | Required | Value |
|---|---|---|
| `id` | no | only to animate it: a Cue names it by this id, unique among everything with an id |
| `x1`, `y1` | yes | one end, in pixels |
| `x2`, `y2` | yes | the other end |
| `line`, `width`, `color` | no | as for Edges: `solid` or `dashed`; `thin`, `medium` or `thick`; a palette color or `#rrggbb` |

## Edges

```json
{ "from": "approve", "to": "rework", "label": "no", "color": "red" }
```

| Field | Required | Value |
|---|---|---|
| `id` | no | only to animate it: a Cue names it by this id, unique among everything with an id |
| `from`, `to` | yes | Node ids (not Frames). The arrow points at `to`. |
| `label` | no | short text on the line |
| `arrow` | no | `"end"` (default), `"both"` or `"none"` |
| `line` | no | `"solid"` (default) or `"dashed"` |
| `path` | no | `"curved"` (default), `"straight"` or `"step"` (right angles) |
| `width` | no | `"thin"` (default), `"medium"` or `"thick"` |
| `color` | no | `"grey"` (default), `"red"`, `"orange"`, `"green"`, `"blue"` or `"purple"`, or any color as `"#rrggbb"` |

A loop or two-way relationship is two Edges, `a → b` and `b → a`: the Notebook draws them side by side. Use `"arrow": "both"` only for a single line that means "both ways at once". Use `"arrow": "none"` with `"line": "dashed"` for loose associations, such as a note pointing at a step.

## Animation

An Animation makes a process unfold: Nodes appear in order, a path lights up, a token travels along an Edge. It is a list of **Cues** (one Effect on one Node, Frame, Text, Divider or Edge) and **Pauses**. Played straight through, the Cues just run; presented, playback stops at each Pause until the next click, so each stretch between Pauses is a Step. Add an Animation only when the user asks for one (to animate, present or walk through a process).

```json
"animation": [
  { "target": "req", "effect": "appear" },
  { "target": "req-approve", "effect": "appear" },
  { "target": "approve", "effect": "appear", "start": "with", "variant": "grow" },
  { "pause": true },
  { "target": "req-approve", "effect": "token", "repeat": "end", "color": "orange" },
  { "target": "approve", "effect": "color", "color": "green", "delay": 0.5 }
]
```

| Field | Required | Value |
|---|---|---|
| `target` | yes | the `id` of a Node, Frame, Text, Divider or Edge. Give an Edge or Divider an `id` to animate it. |
| `effect` | yes | see the table below |
| `start` | no | `"after"` (default: when the Cue before it ends), `"with"` (when the Cue before it starts) or a number: seconds from the start of its Step |
| `delay` | no | seconds to wait after `start`; 0 by default |
| `duration` | no | seconds it runs; each Effect has its own default (about 0.5). For `"repeat": "end"`, the length of one round. |
| `easing` | no | `"in-out"` (default), `"linear"`, `"in"` or `"out"` |
| `variant`, `color`, `scale`, `width`, `repeat` | no | the Effect's options, below; only the Effects listed take them |

| Effect | On | Options |
|---|---|---|
| `appear` | all | `variant`: `"fade"` (default) or `"grow"` for Nodes, Frames and Texts; `"draw"` (default: the line traces itself from `from` to `to`) or `"fade"` for Edges. Hidden until it runs. |
| `disappear` | all | `variant` as for `appear` (`"grow"` shrinks it away; `"draw"` erases an Edge) |
| `color` | all | `color`: a Node fill (palette or `"#rrggbb"`) for Nodes, Frames and Texts; a line color for Edges and Dividers. It keeps the color. |
| `size` | Nodes, Frames, Texts | `scale`: how big, 1 being its own size (default 1.25). It keeps the size. |
| `pulse` | Nodes, Frames, Texts | `repeat`: how many swells (default 2), or `"end"` |
| `glow` | Nodes, Frames, Texts | `color`: a line color (default `"orange"`); glows for its duration |
| `thickness` | Edges | `width`: `"thin"`, `"medium"` or `"thick"` (default). It keeps the width. |
| `flow` | Edges | `repeat`: `"end"` (default: dashes move along it from then on) or a number of rounds |
| `token` | Edges | `repeat`: how many trips (default 1) or `"end"`; `color`: a line color, the Edge's own by default |

Dividers take only `appear`, `disappear` and `color`. A Pause is `{ "pause": true }` and nothing else. Typical pattern for a process: each step appears after the one before, the Edge leading to it draws on first, and a Pause sits after each stage so the presenter can talk.

## Positions

Either every Node, Frame and Text has `x` and `y`, or none has. Mixing is an error.

- **None (recommended):** the import lays the Diagram out in the `layout` direction, keeps each Frame's Nodes together and draws the Frame around them. Texts go in a column to the right of the drawing. Any `width`/`height` you give a Frame with Nodes in it is ignored; an empty Frame keeps its size (320 × 200 by default).
- **All:** coordinates in pixels, `y` growing downwards. Every Frame then also needs `width` and `height`, and a Node is in a Frame when its box lies inside the Frame's box (`contains` is ignored). A Node is about 80–220 px wide and 34–60 px high; leave 80 px between columns and 40 px between rows.

## Before you hand it over

- `format`, `version` and `title` are there; no fields beyond the ones above.
- Every `id` is unique across Nodes, Frames and Texts; every Edge `from`/`to` and Frame `contains` names a Node (not a Frame or Text).
- Every value is spelled exactly as listed (`"diamond"`, not `"decision"`; `"grey"`, not `"gray"`). Custom colors are six-digit hex with a `#` (`"#1d4ed8"`), not names like `"navy"` or short forms like `"#fff"`.
- Positions: all or none.
- Every Cue's `target` is an id in the file; Edges and Dividers that are animated have an `id`; each option is one its Effect takes.
- It is valid JSON: double quotes, no comments, no trailing commas.
