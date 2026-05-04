---
name: gh-issue-dev
user-invokable: true
argument-hint: "<#xxx | <number> | <issue URL>>"
description: "Token-safe GitHub-issue-to-PR workflow. Use when the user references a GitHub issue (#xxx, a bare number, or an https://github.com/.../issues/N URL) and asks to implement, fix, work on, pick up, or tackle it. Reads the issue WITHOUT exploring code first to keep the context window cheap, runs a short focused interview to clarify ambiguities, then explores targeted code, surfaces discrepancies between the user's intent and the code reality, runs a second interview if needed, plans, implements, and ships a PR with a conventional commit scoped to the issue number. Use this skill instead of jumping straight into code whenever the work is anchored to a GitHub issue — even if the user only says 'do #123' or pastes an issue link."
---

# GH Issue Dev — Token-Safe Issue-to-PR Workflow

A 9-phase, 5-checkpoint workflow. Two ideas drive the shape:

1. **Token-safe** — don't read project source files until you understand the issue and the user's intent. Context is a budget, not a buffer.
2. **Interview, then reconcile** — clarify with the user *before* exploring, then explore, then surface contradictions between what the user said and what the code actually does, and clarify again. This catches misunderstandings cheaply.

Each checkpoint is a hard pause. Never skip one — wait for explicit user input.

## Phase 1: Fetch the issue (no code)

Resolve the identifier to a number, then fetch:

```bash
gh issue view <number> --json number,title,body,comments,labels,assignees,state,url
```

If the user pasted a URL, extract the number from it. If a bare number is given, treat it as `#<n>` in the current repo.

**Do not read any project source files yet.** Reading code now is wasted context — you don't yet know which files matter.

From the issue, extract:
- **What** — the requirement / acceptance criteria
- **Why** — context, user impact, the underlying problem
- **Constraints** — affected areas, breaking-change risk, linked PRs/issues, labels (e.g. `bug`, `breaking`, `good-first-issue`)

If the issue is a one-liner with no detail, say so plainly and ask the user to flesh it out before going further. Don't invent intent.

## Phase 2: Clarify — CHECKPOINT 1

Goal: turn the issue into something you could hand to a stranger and have them build the same thing you would.

Reread the issue body and comments. List every ambiguity, missing decision, or unstated assumption. Drop anything you can answer confidently from the issue text alone. From what remains, pick the **3-5 highest-leverage questions** — questions where a different answer would change *what* you build, not just *how*.

Trivia is forbidden. If the answer doesn't change the implementation, don't ask.

Ask **one question at a time**, with a recommended answer attached. Wait for the user's reply before asking the next.

Format:
```
Q<n>/<total>: <question>
Recommended: <your best guess + 1-line reason>
```

If a question would be cheaper to answer by reading the code later, mark it `[deferred to Phase 4]` and skip it for now — those get folded into the reconcile phase.

**STOP after each question. Resume only when the user answers.**

When all questions are answered, restate the resolved understanding in 3-5 bullets so both of you have the same mental model written down. Treat this as the spec going forward.

## Phase 3: Explore (targeted)

Now — and only now — look at code. Drive exploration from the resolved understanding in Phase 2, not from a generic walkthrough.

- Identify the files, modules, types, and data flows that touch the change
- Find existing patterns to reuse rather than inventing new ones
- Note anything the code seems to contradict in the user's answers — those are landmines, save them for Phase 4

Stay surgical. If you catch yourself reading a file "just to be safe", stop. You can always come back.

## Phase 4: Reconcile — CHECKPOINT 2

Compare what the user said in Phase 2 against what the code actually does. Surface every discrepancy, even small ones:

- "You said X is global, but the code scopes it per-tenant — which is right?"
- "You implied this field is required, but the schema marks it optional"
- "You expect a function called `foo`, but the code uses `bar` for the same concept"
- Plus any questions you `[deferred to Phase 4]`

If there are zero discrepancies, say so explicitly and move to Phase 5.

If there are discrepancies, run a **focused second interview** in the same one-at-a-time format, only on the conflicts. Update the resolved understanding bullets at the end.

**STOP. The user must confirm each resolution before planning.**

## Phase 5: Plan — CHECKPOINT 3

Present a concise implementation plan:
- Files to create / modify (with paths)
- The approach for each change in 1-2 lines
- Any decisions still open

Keep it tight — no essays. The user is approving direction, not reading a design doc.

**STOP. Wait for explicit approval before writing any code.**

## Phase 6: Implement

Write the code. Follow project conventions — invoke any project-level skills (e.g. `<repo>-dev`, framework skills) where they fit. After all changes:

1. Run the project's lint / typecheck / test commands (check `AGENTS.md`, `CLAUDE.md`, or `package.json` scripts)
2. If a check fails and you can't fix it, stop and report — don't bypass with `--no-verify`

## Phase 7: Review — CHECKPOINT 4

Present a summary of all changes:
- Files modified / created
- 1-line description per change
- Any deviation from the approved plan, with reason

**STOP. Let the user review the diff before committing.** Fix and re-present if issues come back.

## Phase 8: Commit

Conventional commit, with the issue number as the scope:

```
<type>(#<issue-number>): <description>
```

- **type**: `feat`, `fix`, `refactor`, `docs`, `style`, `perf`, `chore`, `test`, etc. — pick from the actual nature of the change
- **scope**: `#<n>` exactly, including the `#`
- **description**: imperative mood, lowercase, no trailing period

Examples:
```
feat(#456): add currency filter to room selection
fix(#123): handle null response in cart totals
refactor(#789): extract booking validation into composable
```

If multiple commits make sense, reuse the same scope for each and keep each commit focused on one logical change. Always include the `Co-Authored-By` trailer.

## Phase 9: PR — CHECKPOINT 5

Branch name:
```
<type>/<issue-number>-<short-slug>
```
Example: `feat/456-currency-filter`, `fix/123-null-cart-totals`

**Ask the user to confirm before creating the PR.** Then `gh pr create` with:

- **Title**: same as the primary commit message
- **Body** (use HEREDOC for correct formatting):

```markdown
## Summary
- <1-3 bullets: what changed and why>

## Issue
Closes #<number>

## Test plan
- [ ] <verification steps>

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```

Use `Closes #<number>` so the issue auto-closes on merge. If the work only partially addresses the issue, use `Refs #<number>` instead and say so.

## Phase 10: Done

Return to the user:
- The PR URL
- One-line summary of what was implemented
- Any follow-ups worth tracking — open questions, tech debt, future issues to file

---

## Token-safety quick rules

- Phase 1 reads only the issue, never code
- Phase 2 asks only questions whose answers change the implementation — cap at 5
- Phase 3 reads only files implied by the Phase 2 answers
- If you find yourself running broad searches "to understand the codebase", you've drifted out of the workflow — return to the resolved understanding bullets and ask whether the next read is actually needed
