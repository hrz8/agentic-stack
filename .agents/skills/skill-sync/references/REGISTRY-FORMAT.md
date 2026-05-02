# Registry Format

The registry file at `<project>/skills/registry.yaml` tracks all skills managed
by skill-sync. It is updated automatically by the `add` and `remove` commands.

## Schema

```yaml
# skills/registry.yaml
skills:
  - scope: "anthropic"          # Organisation/author grouping
    name: "docx"                # Skill name (matches directory and SKILL.md name)
    repo: "anthropics/skills"   # GitHub owner/repo
    path: "skills/docx"         # Subdirectory path within the repo ("" for root)
    branch: "main"              # Git branch to track

  - scope: "tanstack"
    name: "react-start"
    repo: "TanStack/router"
    path: "packages/react-start/skills/react-start"
    branch: "main"
```

## Fields

| Field    | Required | Description                                                    |
|----------|----------|----------------------------------------------------------------|
| `scope`  | Yes      | Lowercase grouping name (e.g. `anthropic`, `tanstack`, `community`) |
| `name`   | Yes      | Skill name. Must match the SKILL.md `name` field and directory name. |
| `repo`   | Yes      | GitHub `owner/repo` identifier.                                |
| `path`   | Yes      | Subdirectory within the repo. Empty string `""` for root-level skills. |
| `branch` | Yes      | Git branch to track. Typically `main`.                         |

## Notes

- The registry is append-only via `skill-sync.sh add`. The `remove` command
  deletes entries.
- You can hand-edit the registry if you need to bulk-import skills or fix
  entries. Run `skill-sync.sh update` afterwards to sync everything.
- The registry is safe to commit to version control and share with your team.
  Running `skill-sync.sh update` on another machine will clone and symlink
  everything from scratch.

## Directory Mapping

Each registry entry maps to these filesystem locations (relative to git root):

```
<project>/skills/.repos/<owner>/<repo>/              # Shared sparse clone
<project>/skills/<scope>/<name>/                     # Symlink into clone
<project>/.agents/skills/<scope>-<name>/             # Cross-tool symlink
<project>/.claude/skills/<scope>-<name>/             # Claude Code symlink
```

## Portable Team Setup

To share a skill set across your team:

1. Commit `skills/registry.yaml` to your project repo
2. Each team member runs from the project root:
   ```bash
   bash skills/skill-sync/scripts/skill-sync.sh update
   ```
3. All skills are cloned and symlinked identically.
