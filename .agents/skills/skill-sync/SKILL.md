---
name: skill-sync
description: Clone, update, and symlink Agent Skills from GitHub repositories into your local .agents/skills/ and .claude/skills/ directories. Use when the user wants to install, update, remove, or list external skills from GitHub. Handles monorepo subdirectory skills, subskills, and cross-referenced dependencies. Invoke with /skill-sync.
license: Apache-2.0
compatibility: Requires git. Bash (macOS/Linux) or PowerShell 5.1+ (Windows with Developer Mode for symlinks).
metadata:
  author: trinity-wizards
  version: "1.0.0"
---

# Skill Sync

Manages external Agent Skills sourced from GitHub. Clones repos, extracts skill
directories (including from monorepo subdirectories), symlinks them into both
`.agents/skills/` and `.claude/skills/`, and keeps everything up to date.

## Usage

Two scripts are provided — use whichever matches your shell:

| Platform      | Script                   |
| ------------- | ------------------------ |
| macOS / Linux | `scripts/skill-sync.sh`  |
| Windows       | `scripts/skill-sync.ps1` |

### Add a skill

```bash
# Bash — full GitHub tree URL (monorepo subdirectory)
bash scripts/skill-sync.sh add \
  --url https://github.com/TanStack/router/tree/main/packages/react-start/skills/react-start \
  --scope tanstack

# Bash — shorthand: owner/repo with --path
bash scripts/skill-sync.sh add \
  --repo anthropics/skills --path skills/docx --scope anthropic
```

```powershell
# PowerShell — same operations
.\scripts\skill-sync.ps1 add -Url https://github.com/TanStack/router/tree/main/packages/react-start/skills/react-start -Scope tanstack

.\scripts\skill-sync.ps1 add -Repo anthropics/skills -Path skills/docx -Scope anthropic
```

### Update skills

```bash
bash scripts/skill-sync.sh update                                          # all
bash scripts/skill-sync.sh update --scope tanstack --name react-start      # specific
```

```powershell
.\scripts\skill-sync.ps1 update
.\scripts\skill-sync.ps1 update -Scope tanstack -Name react-start
```

### List / Remove / Resolve cross-references

```bash
bash scripts/skill-sync.sh list
bash scripts/skill-sync.sh remove --scope tanstack --name react-start
bash scripts/skill-sync.sh resolve-refs --scope tanstack --name react-start
```

```powershell
.\scripts\skill-sync.ps1 list
.\scripts\skill-sync.ps1 remove -Scope tanstack -Name react-start
.\scripts\skill-sync.ps1 resolve-refs -Scope tanstack -Name react-start
```

## Directory Layout

All paths are relative to the active git repository root.

```
<project>/
├── skills/                              # SKILL_SYNC_HOME (auto-detected)
│   ├── .repos/                          # Shared sparse clones (hidden)
│   │   └── TanStack/
│   │       └── router/                  # Single sparse-checkout clone
│   ├── registry.yaml                    # Tracks all registered skills
│   ├── skill-sync/                      # This skill itself lives here too
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── references/
│   ├── tanstack/
│   │   ├── react-start -> .repos/TanStack/router/.../react-start
│   │   └── start-core  -> .repos/TanStack/router/.../start-core
│   └── anthropic/
│       └── docx -> .repos/anthropics/skills/skills/docx
├── .agents/skills/
│   ├── skill-sync          -> ../../skills/skill-sync
│   ├── tanstack-react-start -> ../../skills/tanstack/react-start
│   └── anthropic-docx       -> ../../skills/anthropic/docx
└── .claude/skills/
    ├── skill-sync          -> ../../skills/skill-sync
    ├── tanstack-react-start -> ../../skills/tanstack/react-start
    └── anthropic-docx       -> ../../skills/anthropic/docx
```

Key design points:

- **Scope-prefixed names** — symlinks in `.agents/skills/` and `.claude/skills/`
  use `<scope>-<name>` (e.g. `tanstack-react-start`, `anthropic-docx`). This
  prevents collisions when different orgs publish skills with the same name.
- **One clone per repo** — monorepo skills share a single sparse-checkout clone,
  so `TanStack/router` is cloned once even if you install 5 skills from it.
- **Dual symlink** — every skill is symlinked into both `.agents/skills/` (cross-
  tool standard) and `.claude/skills/` (Claude Code). A single source of truth.
- **Registry** — `~/repos/skills/registry.yaml` is the declarative manifest.
  Portable, version-controllable, and used by the update command.

> **Note on SKILL.md name field:** The upstream SKILL.md's `name` field (e.g.
> `name: react-start`) will not match the symlink directory name (`tanstack-
react-start`). This is an intentional trade-off. Claude Code uses the
> directory name for the `/slash-command`, so the command becomes
> `/tanstack-react-start` — which is actually more descriptive.

## Cross-References and Subskills

Skills like TanStack's `react-start` declare dependencies via:

1. A `requires` field in YAML frontmatter (e.g. `requires: [start-core]`)
2. GitHub links in the Markdown body pointing to sibling skills

The `resolve-refs` subcommand parses both and offers to install any missing
referenced skills. This is safe to run multiple times — it skips already-
installed skills.

**Subskills** (nested skill directories like `react-start/server-components/`)
are included automatically because the entire skill directory tree is symlinked,
not just SKILL.md. Claude Code discovers them via nested `.claude/skills/`
directory scanning.

## Workflow

When the user says something like:

> "Install the TanStack react-start skill"

1. Run `add` with the GitHub URL or repo+path
2. Run `resolve-refs` to pick up any cross-referenced skills
3. Confirm the symlinks are in place with `list`

When the user says "update my skills":

1. Run `update` to git-pull all cloned repos and verify symlinks

## New Developer Setup

When a developer clones the repo for the first time, all skill symlinks will be
broken because `skills/.repos/` is gitignored. One command fixes everything:

```bash
bash skills/skill-sync/scripts/skill-sync.sh update
```

```powershell
.\skills\skill-sync\scripts\skill-sync.ps1 update
```

This reads `skills/registry.yaml` (committed to git), clones every listed repo
into `skills/.repos/`, and all existing relative symlinks start resolving.

Consider adding this to your project's README, Makefile, or setup script:

```makefile
# Makefile
setup:
	bash skills/skill-sync/scripts/skill-sync.sh update
```

## Important Notes

- All symlinks use **relative paths** so they work across developer machines.
  Commit the symlinks in `.claude/skills/` and `.agents/skills/` to git — they
  will resolve correctly for every teammate who clones the repo.
- Add `skills/.repos/` to `.gitignore` — this directory contains the actual git
  clones which each developer creates locally via `skill-sync.sh update`.
- Commit `skills/registry.yaml` to git — this is the manifest that `update`
  reads to know which repos to clone.
- The script never modifies SKILL.md files. Cross-references remain as upstream
  GitHub URLs so that `git pull` stays clean with no merge conflicts.
- Skill names in `.claude/skills/` and `.agents/skills/` use `<scope>-<name>`
  format (e.g. `tanstack-react-start`, `anthropic-docx`) to avoid collisions.
