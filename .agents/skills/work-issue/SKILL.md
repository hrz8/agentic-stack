---
name: work-issue
user-invokable: true
argument-hint: "<#xxx | <number> | <issue URL>>"
description: "Token-safe GitHub-issue-to-PR workflow. Use when the user references a GitHub issue (#xxx, a bare number, or an https://github.com/.../issues/N URL) and asks to implement, fix, work on, pick up, or tackle it. Reads the issue WITHOUT exploring code first to keep the context window cheap, runs a short focused interview to clarify ambiguities, then explores targeted code, surfaces discrepancies between the user's intent and the code reality, runs a second interview if needed, plans, implements, and ships a PR with a conventional commit scoped to the issue number. Use this skill instead of jumping straight into code whenever the work is anchored to a GitHub issue — even if the user only says 'do #123' or pastes an issue link."
---

# Work Issue — Token-Safe GitHub Issue-to-PR Workflow

A 9-phase, 5-checkpoint workflow. Two ideas drive the shape:

1. **Token-safe** — don't read project source files until you understand the issue and the user's intent. Context is a budget, not a buffer.
2. **Interview, then reconcile** — clarify with the user _before_ exploring, then explore, then surface contradictions between what the user said and what the code actually does, and clarify again. This catches misunderstandings cheaply.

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

Reread the issue body and comments. List every ambiguity, missing decision, or unstated assumption. Drop anything you can answer confidently from the issue text alone. From what remains, pick the **3-5 highest-leverage questions** — questions where a different answer would change _what_ you build, not just _how_.

Trivia is forbidden. If the answer doesn't change the implementation, don't ask.

For issues that change behavior, _test scope_ is a legitimate Phase 2 topic — e.g. "should we add unit tests for X, and at what level?". A different answer changes scope (new fixtures, mocking strategy, etc.). Skip if existing coverage obviously suffices, or if the change is doc-only / pure refactor.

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

- Files to create / modify (with paths) — include test files if you're adding/updating coverage
- The approach for each change in 1-2 lines
- Test strategy in 1 line (which suites will exercise the change, any new tests planned)
- Any decisions still open

Keep it tight — no essays. The user is approving direction, not reading a design doc.

**STOP. Wait for explicit approval before writing any code.**

## Phase 6: Implement

Write the code, following project conventions and any relevant project-level skills (e.g. `<repo>-dev`, framework skills).

If the plan includes new or updated tests, write them alongside the change so the new behavior is actually exercised. Confirm at least one assertion fails without the production change (sanity-check that the test isn't a no-op).

Then run the **test ladder** — this is the same ladder that runs again after every Phase 7 feedback fix and gates Phase 8.

1. **Affected first** — run targeted unit tests covering the files you touched. Fast feedback while context is fresh; surfaces obvious breakage before you waste time on the full suite.
2. **Full project checks** — run lint / typecheck / test per `AGENTS.md`, `CLAUDE.md`, or `package.json`. Run the commands for every tier whose code you changed (a multi-tier repo may have different commands per tier — e.g. `npm run lint` only on some, `npm run typecheck` only on others, `npm test` everywhere).

**Tests are a hard gate.** If anything fails, fix the root cause. Never bypass with `--no-verify`, never `.skip` / `xit` / comment out a failing test, never loosen assertions to make red go green. If a failure looks pre-existing or unrelated, stop and report it to the user rather than shipping around it.

The latest run must be green at the end of Phase 6.

## Phase 7: Review — CHECKPOINT 4

Present a summary of all changes:

- Files modified / created
- 1-line description per change
- **Test results** — which suites ran (affected + full), all green
- Any deviation from the approved plan, with reason

**STOP. Let the user review the diff before committing.**

If feedback comes back: fix the code, then **re-run the Phase 6 test ladder** (affected → full) before re-presenting. A change that hasn't been re-tested isn't ready for re-review — silent regressions love feedback loops.

## Phase 8: Commit

**Preconditions:**

1. The most recent run of the Phase 6 test ladder is green and reflects the code being committed. If anything has changed since (Phase 7 fixes, last-minute tweaks), re-run the ladder before the commit. Don't commit on a stale green.
2. **GPG passphrase is cached** if signing is enabled. Check with `git config --get commit.gpgsign` (also worth checking `--global` and any active `user.signingkey`). If signing is on, the first commit will hang or fail waiting for a TTY passphrase prompt that you can't satisfy from inside the agent. Ask the user to prime `gpg-agent` from their own terminal before you commit, e.g.:

   ```
   !echo "test" | gpg --clearsign > /dev/null
   ```

   The leading `!` runs the command in their session so the passphrase prompt is interactive. After that the cached passphrase covers your commits for the agent's TTL window. If signing isn't configured, skip this step.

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
```

Use `Closes #<number>` so the issue auto-closes on merge. If the work only partially addresses the issue, use `Refs #<number>` instead and say so.

### Tracking comment (always)

After the PR is opened, **always post a tracking comment on the issue** with the PR link. If the implementation diverged from what the issue originally asked for — scope reduced or added, approach swapped during Phase 4 reconcile, decisions changed during Phase 7 feedback — append a short "Deviations" section so anyone reading only the issue can spot the surprises without diffing the PR.

```bash
gh issue comment <number> --body "$(cat <<'EOF'
PR: <pr-url>

Deviations from the original issue:
- <one bullet per change vs. the issue text — what changed and why>
EOF
)"
```

Drop the "Deviations" section when the PR matches the issue as written — keep just the PR link. The comment itself is non-negotiable; the deviation bullets are the part that's conditional.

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
- The test ladder is the gate at the end of Phase 6, after every Phase 7 fix, and as a precondition to Phase 8. Affected suites first, then the full project checks. Green or stop — never bypass
- If `commit.gpgsign` is on, prime `gpg-agent` from the user's terminal before committing — otherwise the commit will hang on a passphrase prompt the agent can't answer
