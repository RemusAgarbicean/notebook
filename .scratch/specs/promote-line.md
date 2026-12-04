# Spec: Promote a Journal line to a Task or Open question

Labels: `ready-for-agent`
Status: merged to main (feature/promote-line), with Log lines on log Journal entries (a later request) on the same branch.
Source: roadmap rank 2 (`.scratch/roadmap/roadmap.md`), ticket `.scratch/roadmap/issues/05-line-to-record.md` (prototype variant C).

## Problem Statement

During a meeting I write notes as a list: who said what, who will do what, what we still don't know. Afterwards the actions and open points are buried in the notes. Turning one into a Task or an Open question means creating the Record by hand, retyping the line, finding the Attendee to ask, and adding a Mention back to the meeting so I can find where it came from.

## Solution

In the read view of a Journal entry's Notes, pointing at a line, or giving it the keyboard focus, shows two buttons: **☐ Task** and **? Question**. A button opens a small form under the line:

- **Title**, pre-filled with the line without its list mark, checkbox or the `[[ ]]` brackets, and editable.
- A Task also gets **Due** (optional).
- A Question also gets **Ask**: the entry's Attendees as chips. Those mentioned in the line are pre-selected; with a single Attendee, that Person is.
- **Create** (or Enter) and **Cancel** (or Esc).

Creating the Record:

- keeps the line's wording and appends ` → [[Title]]` (the Mention the app would insert for that Record);
- drops the box of a `- [ ]` / `- [x]` line, so only the Task holds Done;
- starts the new Record's notes with the original line;
- adds no Relation: the Mention is the only link back, and puts the entry in the new Record's "Mentioned in".

Afterwards a notice under the Notes says what was created, with **Undo**: it deletes the new Record (without leaving a "Deleted … Undo" notice of its own) and puts the line back as it was.

Lines that show no buttons: blank lines, headings, code, lines in a quote or a table, paragraphs of more than one line, and lines that already end in `→ [[…]]`. Nothing shows while editing.

Keyboard: each promotable line is a tab stop. On a focused line, **T** opens the Task form and **Q** the Question form.

## Out of scope

- The **Promote line…** palette command: it waits for palette commands (roadmap rank 3) and is added then.
- Notes of other Record types.
- Any marker syntax or promotion while editing (rejected in the ticket).

## Testing

- `promote.ts` unit tests: which source lines are promotable and in which order, the title rule, the rewritten line (Mention appended, box dropped), Attendees named in the line.
- A UI test on a meeting entry: hover or focus a line, create a Task with a Due date and a Question with the pre-selected Attendee, check the notes, the new Records, Mentioned in, Undo, and the lines that show no buttons.
