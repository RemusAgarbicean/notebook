# Notebook

A personal, single-user information center for onboarding into a procurement analytics job: what each system does, who does what, what acronyms mean, and how it all connects.

## Records

**Record**:
Any typed entry the user keeps: a System, Acronym, Person, Diagram, Bookmark, Open question, Task, Journal entry, Team, Process, Concept, Snippet, Project or Questionnaire.
_Avoid_: entity, object

**System**:
A software tool or platform used at work (e.g. Coupa, SAP, Tableau), with what it does and who owns it.
_Avoid_: Tool, app, platform

**Acronym**:
An abbreviation and its expansion, with context on where it is used (e.g. PO, S2P).
_Avoid_: Abbreviation, term

**Person**:
A colleague or contact, with their role, team and what to go to them for.
_Avoid_: Contact, colleague, user

**Team**:
A group of People, such as a department or a brand's team.
_Avoid_: Group, department

**Process**:
A named business procedure (e.g. Source-to-Pay) involving Systems and People.
_Avoid_: Workflow, flow

**Concept**:
An idea to understand (three-way match, spend cube, a SQL window function), in the user's own words.
_Avoid_: Topic, note

**Snippet**:
A piece of code in one language (a query, a formula, a script), kept to be found and copied; it is never run.
_Avoid_: Gist, sample

**Project**:
A piece of work the user is involved in, with an outcome, that Tasks, People, Teams and other Records can be part of.
_Avoid_: Initiative, workstream, engagement

**Bookmark**:
A saved URL, such as a dashboard or a documentation page.
_Avoid_: Link

**Open question**:
Something the user doesn't understand yet, with whom to ask and, eventually, its answer.
_Avoid_: Question, doubt

**Task**:
Something the user needs to get done; it is either open or done.
_Avoid_: To-do, action item

**Recurring Task**:
A Task with a repeat rule; ticking it off keeps it open and moves its due date to the next date in the rule.
_Avoid_: Routine, habit, repeating to-do

**Push**:
Moving an open Task's due date later; on a Recurring Task it moves only the current occurrence.
_Avoid_: Defer, reschedule, snooze (for Tasks)

**Snooze**:
Hiding an Open question from the daily view and the Review until a chosen date.
_Avoid_: Defer, hide, mute

**Journal entry**:
A dated note, covering both meeting/1:1 notes and the daily learning log.
_Avoid_: Meeting note, log, diary

**Log line**:
A timestamped row added to a log Journal entry through the day (`- 14:32 Called Ana`); it is a list item in the entry's Notes.
_Avoid_: Event, log row, entry

**Tag**:
A free-text label attachable to any Record.
_Avoid_: Label, category

## Questionnaires

**Questionnaire**:
A Record holding an ordered list of Items to put to Respondents.
_Avoid_: Survey, form

**Item**:
One question on one Questionnaire, with its own copy of the wording, its Answer type and its answer.
_Avoid_: Field, entry

**Question**:
A reusable question in the Question bank. Not to be confused with an Open question.
_Avoid_: Template question

**Question bank**:
Every Question in the Notebook, grouped by category.
_Avoid_: Question library, question pool

**Question set**:
A named, ordered list of Questions that fills a Questionnaire in one step.
_Avoid_: Template, checklist

**Answer type**:
What kind of answer an Item takes: short text, long text, yes/no, single choice, multiple choice, number, date or scale 1–5.
_Avoid_: Field type, question type

**Respondent**:
A Person a Questionnaire is for.
_Avoid_: Stakeholder (as a slot name), recipient

**Follow up**:
Turning an unanswered Item into an Open question asked of the Questionnaire's Respondents.
_Avoid_: Escalate, chase

## Connections

**Relation**:
A deliberate, directed, labelled connection from one Record to another (e.g. Maria owns Coupa), seen from both ends.
_Avoid_: Link, reference

**Relation label**:
The pair of readings on a Relation, one from each end (e.g. owns / owned by).
_Avoid_: Label on its own in UI text, Tag

**Mention**:
A `[[Record]]` reference inside a Record's notes; it is part of the text, not a Relation.
_Avoid_: Wiki link, backlink

**Image**:
A picture (PNG, JPEG or WebP) pasted, dropped or picked into a Record's notes, stored inside the Notebook's file and shown where the text refers to it as `![alt](image:<id>)`; it belongs to the Record whose text holds the reference.
_Avoid_: Attachment, screenshot (as the stored thing), file, picture

**Arrange**:
Putting the blocks of a Record page (Fields, Notes, an Answer, Relations…) in another order. The order is kept per Record type, in the Notebook.
_Avoid_: Layout editor, customize

**Relation slot**:
A named picker on a Record type (e.g. a System's Owner) that adds and removes Relations with a fixed label.
_Avoid_: Reference field, foreign key

**Diagram**:
A canvas of Nodes and Edges, used for mind maps and system diagrams.
_Avoid_: Mind map, chart, canvas

**Diagram file**:
A whole Diagram as JSON (format "notebook-diagram"), Animation included, written by hand, by an agent with the notebook-diagram skill, or by Export Diagram file; importing one makes a new Diagram. Its links name Records by type and title, not id.
_Avoid_: Diagram JSON, diagram export

**Attached Diagram**:
A Diagram in a Concept's, Process's or Project's Diagrams slot (a "shows" Relation); that page draws it as a picture that opens the Diagram.
_Avoid_: Embedded diagram, linked diagram

**Attached Snippet**:
A Snippet in a Concept's Snippets slot; it can be written and edited on the Concept page, and is the same Snippet everywhere.
_Avoid_: Embedded snippet, example

**Node**:
A box on a Diagram; free text, or linked to a Record of any type (another Diagram included), in which case it shows that Record's title. It has a fill, a shape and a border style (solid, dashed, dotted or none).
_Avoid_: Shape, box

**Edge**:
A line connecting two Nodes on a Diagram; it is part of the drawing and never a Relation, even between linked Nodes.
_Avoid_: Link, arrow, connector

**Animation**:
A Diagram's Cues and Pauses, played to make a process unfold: in the editor's timeline, in a Presentation, in an embed and on an Attached Diagram. A Diagram without one is drawn as stored.
_Avoid_: Timeline (the timeline is where it is edited), slideshow

**Caption**:
A Cue that shows a banner at the top or bottom of the view, saying what is happening; it animates no Node or Edge. A **Callout** is the same on one Node: a speech bubble beside it.
_Avoid_: Subtitle, tooltip, annotation

**Cue**:
One Effect on one Node or Edge (or, a Caption, on the view) in an Animation: when it starts (after the Cue before it, with it, or at a time in its Step), a delay, a duration, its motion curve and the Effect's options.
_Avoid_: Keyframe, track, transition

**Effect**:
What a Cue does, grouped in the Animate dock: Enter (appear: fade, grow, slide, or an Edge drawing on), Exit (disappear), Emphasis (change color, change size, pulse, glow, shake, bounce, spin, blink, spotlight), Motion (move), Lines (change thickness, flow, token) and Explain (Callout, Caption).
_Avoid_: Animation type

**Pause**:
A stop in an Animation: stepping through, playback waits there for the next click. The stretch between two Pauses is a **Step**; a Pause that loops plays its Step over and over while it waits.
_Avoid_: Slide, break

**Presentation**:
A Diagram full screen and read-only, from the start of its Animation, stepped through with a click, Space or the arrow keys.
_Avoid_: Slideshow, play mode

**Prep**:
What the Notebook gathers for a meeting's Attendees: the Open questions to ask them, the open Tasks shared with them and their recent Journal entries.
_Avoid_: Briefing, agenda

## Capture

**Today strip**:
The act-now section at the top of Home: Due now, Journal, Ask.
_Avoid_: Today panel, dashboard, agenda

**Inbox**:
Where unsorted thoughts wait until the user sorts each one into a new Record, adds it to an existing Record, or deletes it.
_Avoid_: Queue, scratchpad

**Inbox item**:
One line of captured text in the Inbox, possibly containing Mentions; it has no type and is not a Record until it is sorted.
_Avoid_: Capture (as a noun), note, draft

## Upkeep

**Review**:
A periodic pass over the Records that have gone Stale or Broken, acting on each one in place (answering, pushing, confirming, fixing) or skipping it until the next Review.
_Avoid_: Audit, cleanup, health check

**Stale**:
Said of a Record that has waited too long for attention: an unanswered Open question, an overdue Task, an active Project with no open Tasks, a System, Process, Person or Team neither edited nor checked in months, or an old Inbox item.
_Avoid_: Old, outdated, expired

**Checked**:
The date the user last confirmed in a Review that a Record is still accurate without editing it; it counts against staleness like an edit does.
_Avoid_: Verified, reviewed, touched

**Broken**:
Said of a Record whose notes hold a Mention that matches no Record, or which has an empty required field.
_Avoid_: Invalid, incomplete, orphan

## Storage

**Backup**:
A dated copy of the whole Notebook, taken automatically once a day and before upgrades, imports and restores, or by hand, and kept next to it. Restoring a Backup replaces the Notebook with that copy.
_Avoid_: Snapshot, version

**Recent Notebooks**:
The up to five Notebook folders this browser remembers, most recently opened first, so the user can reopen or switch to one without picking its folder again; removing one from the list leaves the folder as it is.
_Avoid_: History, favourites, last opened, workspaces
