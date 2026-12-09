## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Project structure

- `src/App.vue`, `src/main.ts`: the shell; they compose features and hold no feature logic.
- `src/app/`: app-wide screens and state: start screen, navigation, command palette, shortcuts, theme, settings dialogs.
- `src/core/`: the data layer: SQLite, storage, migrations, Records, Relations, backups. No Vue components.
- `src/features/<feature>/`: one folder per feature (records, relations, editor, journal, tasks, home, quiz, questionnaires, diagram), its components, logic and tests together. A large feature splits into `components/`, `composables/` and `model/` (pure logic), as `diagram/` does.
- `src/components/ui/`: shared building blocks with no feature knowledge: `Modal`, `Button`, `ConfirmDialog`, `Tabs`, the dialog directives.
- `src/composables/`: shared `use…` composables; `src/lib/`: shared pure helpers.
- Imports within a feature are relative (`./x`); across folders they go through `@/` (`@/core/records`).
- Tests sit beside what they test, named `<file>.test.ts`, or `<topic>-ui.test.ts` for tests that mount the app.
