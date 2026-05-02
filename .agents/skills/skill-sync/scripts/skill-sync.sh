#!/usr/bin/env bash
# skill-sync.sh — Clone, symlink, and update Agent Skills from GitHub.
#
# Usage:
#   skill-sync.sh add    --url <github-tree-url> --scope <scope> [--name <override>] [--branch <branch>]
#   skill-sync.sh add    --repo <owner/repo> --path <subdir> --scope <scope> [--name <override>] [--branch <branch>]
#   skill-sync.sh update [--scope <scope> --name <name>]
#   skill-sync.sh list
#   skill-sync.sh remove --scope <scope> --name <name>
#   skill-sync.sh resolve-refs --scope <scope> --name <name>
#
# Environment:
#   SKILL_SYNC_HOME   Base directory (default: ~/repos/skills)
#   SKILL_SYNC_TARGET Project root where .agents/ and .claude/ live (default: pwd)

set -euo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

# Detect the active repository root. Falls back to pwd if not in a git repo.
_PROJECT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

SKILL_SYNC_HOME="${SKILL_SYNC_HOME:-$_PROJECT_ROOT/skills}"
SKILL_SYNC_TARGET="${SKILL_SYNC_TARGET:-$_PROJECT_ROOT}"
REPOS_DIR="$SKILL_SYNC_HOME/.repos"
REGISTRY="$SKILL_SYNC_HOME/registry.yaml"
AGENTS_SKILLS="$SKILL_SYNC_TARGET/.agents/skills"
CLAUDE_SKILLS="$SKILL_SYNC_TARGET/.claude/skills"

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

log()  { echo "▸ $*" >&2; }
warn() { echo "⚠ $*" >&2; }
die()  { echo "✖ $*" >&2; exit 1; }
ok()   { echo "✔ $*" >&2; }

ensure_dirs() {
    mkdir -p "$SKILL_SYNC_HOME" "$REPOS_DIR" "$AGENTS_SKILLS" "$CLAUDE_SKILLS"
    if [[ ! -f "$REGISTRY" ]]; then
        echo "# skill-sync registry — managed by skill-sync.sh" > "$REGISTRY"
        echo "skills: []" >> "$REGISTRY"
    fi
}

# Check if a skill name is already installed under any scope.
# Returns 0 (true) if found, 1 (false) if not. Prints the link name if found.
is_installed() {
    local name="$1"
    local match
    match=$(find "$CLAUDE_SKILLS" -maxdepth 1 -name "*-${name}" -type l 2>/dev/null | head -1)
    if [[ -n "$match" ]]; then
        basename "$match"
        return 0
    fi
    return 1
}

# Minimal YAML list appender (avoids python/yq dependency).
# Appends a skill entry to the registry. Idempotent — skips if entry exists.
registry_has() {
    local scope="$1" name="$2"
    grep -qE "scope: ${scope}.*name: ${name}" "$REGISTRY" 2>/dev/null
}

registry_add() {
    local scope="$1" name="$2" repo="$3" path="$4" branch="$5"
    if registry_has "$scope" "$name"; then
        warn "Already registered: $scope/$name"
        return 0
    fi
    # Replace empty skills array or append to existing list
    if grep -q "^skills: \[\]" "$REGISTRY" 2>/dev/null; then
        local tmp_reg
        tmp_reg=$(mktemp)
        sed "s|^skills: \[\]|skills:|" "$REGISTRY" > "$tmp_reg"
        mv "$tmp_reg" "$REGISTRY"
    fi
    cat >> "$REGISTRY" <<EOF
  - scope: "$scope"
    name: "$name"
    repo: "$repo"
    path: "$path"
    branch: "$branch"
EOF
    ok "Registered $scope/$name"
}

registry_remove() {
    local scope="$1" name="$2"
    if ! registry_has "$scope" "$name"; then
        warn "Not registered: $scope/$name"
        return 1
    fi
    # Remove the block (scope line through next entry or end)
    local tmp
    tmp=$(mktemp)
    awk -v scope="$scope" -v name="$name" '
    BEGIN { skip=0 }
    /^  - scope:/ {
        if (skip) skip=0
        if ($0 ~ "scope: \""scope"\"") {
            getline; # name line
            if ($0 ~ "name: \""name"\"") {
                skip=1
                next
            }
        }
    }
    skip && /^    / { next }
    skip && /^  -/ { skip=0 }
    !skip { print }
    ' "$REGISTRY" > "$tmp"
    mv "$tmp" "$REGISTRY"
    ok "Unregistered $scope/$name"
}

# Parse a GitHub tree URL into components.
# e.g. https://github.com/TanStack/router/tree/main/packages/react-start/skills/react-start
parse_github_url() {
    local url="$1"
    # Strip trailing slash
    url="${url%/}"
    # Remove https://github.com/
    local stripped="${url#https://github.com/}"
    # owner/repo/tree/branch/path...
    PARSED_OWNER=$(echo "$stripped" | cut -d'/' -f1)
    PARSED_REPO_NAME=$(echo "$stripped" | cut -d'/' -f2)
    PARSED_REPO="$PARSED_OWNER/$PARSED_REPO_NAME"
    # Extract branch and path: skip owner/repo/tree, take branch, rest is path
    local rest
    rest=$(echo "$stripped" | cut -d'/' -f4-)  # skip owner/repo/tree
    PARSED_BRANCH=$(echo "$rest" | cut -d'/' -f1)
    PARSED_PATH=$(echo "$rest" | cut -d'/' -f2-)
    # Derive skill name from last path segment
    PARSED_NAME=$(basename "$PARSED_PATH")
}

# Derive scope from owner if not provided.
default_scope() {
    echo "$1" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9-]/-/g'
}

# Clone or update a repo using sparse checkout.
ensure_repo() {
    local repo="$1" branch="$2"
    local owner repo_name clone_dir
    owner=$(echo "$repo" | cut -d'/' -f1)
    repo_name=$(echo "$repo" | cut -d'/' -f2)
    clone_dir="$REPOS_DIR/$owner/$repo_name"

    if [[ -d "$clone_dir/.git" ]]; then
        log "Repo $repo already cloned, pulling latest..."
        git -C "$clone_dir" fetch origin "$branch" --quiet
        git -C "$clone_dir" checkout "$branch" --quiet 2>/dev/null || true
        git -C "$clone_dir" reset --hard "origin/$branch" --quiet
    else
        log "Cloning $repo (sparse)..."
        mkdir -p "$clone_dir"
        git clone --filter=blob:none --sparse \
            "https://github.com/$repo.git" \
            "$clone_dir" --branch "$branch" --quiet
    fi
    echo "$clone_dir"
}

# Add a subdirectory to sparse checkout.
sparse_add() {
    local clone_dir="$1" subpath="$2"
    log "Adding sparse path: $subpath"
    git -C "$clone_dir" sparse-checkout add "$subpath" 2>/dev/null || \
    git -C "$clone_dir" sparse-checkout set --no-cone "$subpath" 2>/dev/null || true
    # Fallback: if sparse checkout isn't initialised, init it
    if ! git -C "$clone_dir" sparse-checkout list &>/dev/null; then
        git -C "$clone_dir" sparse-checkout init --cone
        git -C "$clone_dir" sparse-checkout add "$subpath"
    fi
}

# Compute relative path from one directory to another (portable: macOS + Linux).
relpath() {
    python3 -c "import os; print(os.path.relpath('$1', '$2'))"
}

# Create the scope symlink and the .agents/.claude symlinks.
# Symlink naming: <scope>-<name> to avoid collisions across scopes.
# ALL symlinks use relative paths so they work across developer machines.
create_symlinks() {
    local scope="$1" name="$2" target_dir="$3"
    local link_name="${scope}-${name}"

    if [[ ! -d "$target_dir" ]]; then
        die "Skill directory not found: $target_dir"
    fi

    # Validate: must contain SKILL.md
    if [[ ! -f "$target_dir/SKILL.md" ]]; then
        warn "No SKILL.md found in $target_dir — subskill parent? Continuing."
    fi

    # skills/<scope>/<name> -> .repos/<owner>/<repo>/<subpath>
    local scope_dir="$SKILL_SYNC_HOME/$scope"
    mkdir -p "$scope_dir"
    local scope_link="$scope_dir/$name"
    local rel_to_clone
    rel_to_clone=$(relpath "$target_dir" "$scope_dir")
    if [[ -L "$scope_link" ]]; then
        rm "$scope_link"
    elif [[ -d "$scope_link" ]]; then
        warn "$scope_link exists as directory, skipping"
        return 0
    fi
    ln -sf "$rel_to_clone" "$scope_link"
    ok "Linked $scope/$name -> $rel_to_clone"

    # .agents/skills/<scope>-<name> -> ../../skills/<scope>/<name>
    local agents_link="$AGENTS_SKILLS/$link_name"
    local rel_to_scope
    rel_to_scope=$(relpath "$scope_link" "$AGENTS_SKILLS")
    if [[ -L "$agents_link" ]]; then
        rm "$agents_link"
    fi
    if [[ -e "$agents_link" ]]; then
        warn ".agents/skills/$link_name already exists (not a symlink), skipping"
    else
        ln -sf "$rel_to_scope" "$agents_link"
        ok "Linked .agents/skills/$link_name -> $rel_to_scope"
    fi

    # .claude/skills/<scope>-<name> -> ../../skills/<scope>/<name>
    local claude_link="$CLAUDE_SKILLS/$link_name"
    local rel_to_scope_c
    rel_to_scope_c=$(relpath "$scope_link" "$CLAUDE_SKILLS")
    if [[ -L "$claude_link" ]]; then
        rm "$claude_link"
    fi
    if [[ -e "$claude_link" ]]; then
        warn ".claude/skills/$link_name already exists (not a symlink), skipping"
    else
        ln -sf "$rel_to_scope_c" "$claude_link"
        ok "Linked .claude/skills/$link_name -> $rel_to_scope_c"
    fi
}

# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------

cmd_add() {
    local url="" repo="" path="" scope="" name="" branch="main"

    while [[ $# -gt 0 ]]; do
        case "$1" in
            --url)    url="$2";    shift 2 ;;
            --repo)   repo="$2";   shift 2 ;;
            --path)   path="$2";   shift 2 ;;
            --scope)  scope="$2";  shift 2 ;;
            --name)   name="$2";   shift 2 ;;
            --branch) branch="$2"; shift 2 ;;
            *) die "Unknown flag: $1" ;;
        esac
    done

    # Parse URL if provided
    if [[ -n "$url" ]]; then
        parse_github_url "$url"
        repo="${repo:-$PARSED_REPO}"
        path="${path:-$PARSED_PATH}"
        branch="${branch:-$PARSED_BRANCH}"
        name="${name:-$PARSED_NAME}"
    fi

    [[ -z "$repo" ]] && die "Must provide --repo or --url"
    scope="${scope:-$(default_scope "$(echo "$repo" | cut -d'/' -f1)")}"
    # If path is empty, the repo root IS the skill
    if [[ -z "$path" ]]; then
        name="${name:-$(echo "$repo" | cut -d'/' -f2)}"
    else
        name="${name:-$(basename "$path")}"
    fi

    # Normalise name to spec: lowercase, hyphens only
    name=$(echo "$name" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9-]/-/g' | sed 's/^-//;s/-$//')

    log "Adding skill: $scope/$name"
    log "  repo:   $repo"
    log "  path:   ${path:-(root)}"
    log "  branch: $branch"

    # Check if this exact scope/name is already registered
    if registry_has "$scope" "$name"; then
        warn "Skill $scope/$name already registered. Run 'update' to refresh it."
    fi

    ensure_dirs

    # Clone/update repo
    local clone_dir
    clone_dir=$(ensure_repo "$repo" "$branch")

    # Add sparse path if subdirectory skill
    if [[ -n "$path" ]]; then
        sparse_add "$clone_dir" "$path"
        # Also sparse-checkout parent dirs for subskill support
        # (e.g. if path is packages/react-start/skills/react-start,
        #  subskills like server-components/ are inside it)
    fi

    # Determine actual skill directory
    local skill_dir
    if [[ -n "$path" ]]; then
        skill_dir="$clone_dir/$path"
    else
        skill_dir="$clone_dir"
    fi

    if [[ ! -d "$skill_dir" ]]; then
        die "Skill directory does not exist after checkout: $skill_dir"
    fi

    # Create symlinks
    create_symlinks "$scope" "$name" "$skill_dir"

    # Register
    registry_add "$scope" "$name" "$repo" "$path" "$branch"

    echo ""
    ok "Skill $scope/$name installed successfully."
    echo "  Source: $skill_dir"
    echo "  Agents: $AGENTS_SKILLS/${scope}-${name}"
    echo "  Claude: $CLAUDE_SKILLS/${scope}-${name}"
}

cmd_update() {
    local scope="" name=""

    while [[ $# -gt 0 ]]; do
        case "$1" in
            --scope) scope="$2"; shift 2 ;;
            --name)  name="$2";  shift 2 ;;
            *) die "Unknown flag: $1" ;;
        esac
    done

    ensure_dirs

    if [[ ! -f "$REGISTRY" ]]; then
        die "No registry found at $REGISTRY"
    fi

    # Parse registry entries (simple line-based parsing)
    local count=0
    local entry_scope="" entry_name="" entry_repo="" entry_path="" entry_branch=""

    while IFS= read -r line; do
        case "$line" in
            *"scope:"*)
                entry_scope=$(echo "$line" | sed 's/.*scope: "\(.*\)"/\1/')
                ;;
            *"name:"*)
                entry_name=$(echo "$line" | sed 's/.*name: "\(.*\)"/\1/')
                ;;
            *"repo:"*)
                entry_repo=$(echo "$line" | sed 's/.*repo: "\(.*\)"/\1/')
                ;;
            *"path:"*)
                entry_path=$(echo "$line" | sed 's/.*path: "\(.*\)"/\1/')
                ;;
            *"branch:"*)
                entry_branch=$(echo "$line" | sed 's/.*branch: "\(.*\)"/\1/')
                # End of entry — process it
                if [[ -n "$scope" && -n "$name" ]]; then
                    if [[ "$entry_scope" == "$scope" && "$entry_name" == "$name" ]]; then
                        log "Updating $entry_scope/$entry_name..."
                        local clone_dir
                        clone_dir=$(ensure_repo "$entry_repo" "$entry_branch")
                        if [[ -n "$entry_path" ]]; then
                            sparse_add "$clone_dir" "$entry_path"
                        fi
                        local skill_dir="${clone_dir}${entry_path:+/$entry_path}"
                        create_symlinks "$entry_scope" "$entry_name" "$skill_dir"
                        count=$((count + 1))
                    fi
                else
                    log "Updating $entry_scope/$entry_name..."
                    local clone_dir
                    clone_dir=$(ensure_repo "$entry_repo" "$entry_branch")
                    if [[ -n "$entry_path" ]]; then
                        sparse_add "$clone_dir" "$entry_path"
                    fi
                    local skill_dir="${clone_dir}${entry_path:+/$entry_path}"
                    create_symlinks "$entry_scope" "$entry_name" "$skill_dir"
                    count=$((count + 1))
                fi
                # Reset for next entry
                entry_scope="" entry_name="" entry_repo="" entry_path="" entry_branch=""
                ;;
        esac
    done < "$REGISTRY"

    echo ""
    ok "Updated $count skill(s)."
}

cmd_list() {
    ensure_dirs

    if [[ ! -f "$REGISTRY" ]]; then
        echo "No skills registered."
        return 0
    fi

    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    printf "  %-15s %-20s %-30s %s\n" "SCOPE" "NAME" "REPO" "PATH"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

    local entry_scope="" entry_name="" entry_repo="" entry_path=""

    while IFS= read -r line; do
        case "$line" in
            *"scope:"*)
                entry_scope=$(echo "$line" | sed 's/.*scope: "\(.*\)"/\1/')
                ;;
            *"name:"*)
                entry_name=$(echo "$line" | sed 's/.*name: "\(.*\)"/\1/')
                ;;
            *"repo:"*)
                entry_repo=$(echo "$line" | sed 's/.*repo: "\(.*\)"/\1/')
                ;;
            *"path:"*)
                entry_path=$(echo "$line" | sed 's/.*path: "\(.*\)"/\1/')
                ;;
            *"branch:"*)
                printf "  %-15s %-20s %-30s %s\n" "$entry_scope" "$entry_name" "$entry_repo" "${entry_path:-(root)}"
                # Check symlink health
                local slink="$CLAUDE_SKILLS/${entry_scope}-${entry_name}"
                if [[ -L "$slink" && -d "$slink" ]]; then
                    :
                else
                    warn "  ^ symlink broken or missing in .claude/skills/"
                fi
                entry_scope="" entry_name="" entry_repo="" entry_path=""
                ;;
        esac
    done < "$REGISTRY"

    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo ""
    echo "Agents dir: $AGENTS_SKILLS"
    echo "Claude dir: $CLAUDE_SKILLS"
    echo "Registry:   $REGISTRY"

    # Hint if .repos/ is missing (fresh clone)
    if [[ ! -d "$REPOS_DIR" ]] || [ -z "$(ls -A "$REPOS_DIR" 2>/dev/null)" ]; then
        echo ""
        warn "skills/.repos/ is empty or missing — symlinks are broken."
        warn "Run this to clone all repos and fix symlinks:"
        warn "  bash skills/skill-sync/scripts/skill-sync.sh update"
    fi
}

cmd_remove() {
    local scope="" name=""

    while [[ $# -gt 0 ]]; do
        case "$1" in
            --scope) scope="$2"; shift 2 ;;
            --name)  name="$2";  shift 2 ;;
            *) die "Unknown flag: $1" ;;
        esac
    done

    [[ -z "$scope" || -z "$name" ]] && die "Must provide --scope and --name"

    ensure_dirs

    # Remove symlinks
    local link_name="${scope}-${name}"
    local agents_link="$AGENTS_SKILLS/$link_name"
    local claude_link="$CLAUDE_SKILLS/$link_name"
    local scope_link="$SKILL_SYNC_HOME/$scope/$name"

    [[ -L "$agents_link" ]] && rm "$agents_link" && ok "Removed .agents/skills/$link_name"
    [[ -L "$claude_link" ]] && rm "$claude_link" && ok "Removed .claude/skills/$link_name"
    [[ -L "$scope_link" ]]  && rm "$scope_link"  && ok "Removed $scope/$name"

    # Remove from registry
    registry_remove "$scope" "$name"

    echo ""
    ok "Skill $scope/$name removed."
    echo "Note: The repo clone in .repos/ is kept for other skills that may use it."
}

cmd_resolve_refs() {
    local scope="" name=""

    while [[ $# -gt 0 ]]; do
        case "$1" in
            --scope) scope="$2"; shift 2 ;;
            --name)  name="$2";  shift 2 ;;
            *) die "Unknown flag: $1" ;;
        esac
    done

    [[ -z "$scope" || -z "$name" ]] && die "Must provide --scope and --name"

    local skill_link="$SKILL_SYNC_HOME/$scope/$name"
    if [[ ! -L "$skill_link" && ! -d "$skill_link" ]]; then
        die "Skill $scope/$name not found"
    fi

    local skill_md="$skill_link/SKILL.md"
    if [[ ! -f "$skill_md" ]]; then
        die "No SKILL.md in $scope/$name"
    fi

    log "Scanning $scope/$name for cross-references..."

    local refs_found=0

    # 1. Parse 'requires' field from YAML frontmatter
    #    e.g. requires: [start-core, router-core]
    #    or   requires:\n  - start-core\n  - router-core
    local in_frontmatter=0 in_requires=0
    while IFS= read -r line; do
        if [[ "$line" == "---" ]]; then
            if [[ $in_frontmatter -eq 1 ]]; then
                break  # End of frontmatter
            fi
            in_frontmatter=1
            continue
        fi
        if [[ $in_frontmatter -eq 1 ]]; then
            if echo "$line" | grep -qE '^requires:'; then
                # Inline list: requires: [a, b, c]
                local inline
                inline=$(echo "$line" | sed 's/requires: *\[//;s/\]//;s/,/ /g' | tr -d "'" | tr -d '"')
                if [[ -n "$inline" && "$inline" != "requires:" ]]; then
                    for ref in $inline; do
                        ref=$(echo "$ref" | xargs)
                        [[ -z "$ref" ]] && continue
                        echo "  requires: $ref"
                        refs_found=$((refs_found + 1))
                    done
                fi
                in_requires=1
                continue
            fi
            if [[ $in_requires -eq 1 ]]; then
                if echo "$line" | grep -qE '^\s+-\s+'; then
                    local ref
                    ref=$(echo "$line" | sed 's/^\s*-\s*//' | tr -d "'" | tr -d '"' | xargs)
                    echo "  requires: $ref"
                    refs_found=$((refs_found + 1))
                else
                    in_requires=0
                fi
            fi
        fi
    done < "$skill_md"

    # 2. Parse GitHub skill URLs from Markdown body
    #    Pattern: https://github.com/<owner>/<repo>/blob/<branch>/<path>/SKILL.md
    local gh_urls
    gh_urls=$(grep -oE 'https://github\.com/[^)\"'\'' ]+/SKILL\.md' "$skill_md" 2>/dev/null || true)
    if [[ -n "$gh_urls" ]]; then
        while IFS= read -r gh_url; do
            # Convert blob URL to tree URL by stripping /SKILL.md and replacing blob with tree
            local tree_url
            tree_url=$(echo "$gh_url" | sed 's|/blob/|/tree/|' | sed 's|/SKILL\.md$||')

            # Parse to get the skill name
            local ref_name
            ref_name=$(basename "$(echo "$gh_url" | sed 's|/SKILL\.md$||')")

            # Determine the repo from the URL
            local stripped="${gh_url#https://github.com/}"
            local ref_owner ref_repo_name ref_repo
            ref_owner=$(echo "$stripped" | cut -d'/' -f1)
            ref_repo_name=$(echo "$stripped" | cut -d'/' -f2)
            ref_repo="$ref_owner/$ref_repo_name"

            # Check if already installed
            local existing_link
            if existing_link=$(is_installed "$ref_name"); then
                echo "  ✔ $ref_name (installed as $existing_link)"
            else
                echo "  → $ref_name: $tree_url"
                refs_found=$((refs_found + 1))
                echo "    Install with:"
                echo "    bash scripts/skill-sync.sh add --url $tree_url --scope $scope"
            fi
        done <<< "$gh_urls"
    fi

    # 2b. Parse relative path references to SKILL.md
    #     Pattern: [name](../../some-path/SKILL.md)
    #     Resolve relative to the skill's location in the cloned repo.
    local rel_refs
    rel_refs=$(grep -oE '\([^)]*SKILL\.md\)' "$skill_md" 2>/dev/null | \
               grep -v 'https://' | \
               sed 's/^(//;s/)$//' || true)
    if [[ -n "$rel_refs" ]]; then
        # Look up the repo and path from registry for this skill
        local reg_repo="" reg_path="" reg_branch=""
        local r_scope="" r_name="" r_repo="" r_path="" r_branch=""
        while IFS= read -r rline; do
            case "$rline" in
                *"scope:"*) r_scope=$(echo "$rline" | sed 's/.*scope: "\(.*\)"/\1/') ;;
                *"name:"*)  r_name=$(echo "$rline" | sed 's/.*name: "\(.*\)"/\1/') ;;
                *"repo:"*)  r_repo=$(echo "$rline" | sed 's/.*repo: "\(.*\)"/\1/') ;;
                *"path:"*)  r_path=$(echo "$rline" | sed 's/.*path: "\(.*\)"/\1/') ;;
                *"branch:"*)
                    r_branch=$(echo "$rline" | sed 's/.*branch: "\(.*\)"/\1/')
                    if [[ "$r_scope" == "$scope" && "$r_name" == "$name" ]]; then
                        reg_repo="$r_repo"
                        reg_path="$r_path"
                        reg_branch="$r_branch"
                    fi
                    r_scope="" r_name="" r_repo="" r_path="" r_branch=""
                    ;;
            esac
        done < "$REGISTRY"

        if [[ -n "$reg_repo" ]]; then
            while IFS= read -r rel_path; do
                [[ -z "$rel_path" ]] && continue
                # Strip /SKILL.md suffix to get the skill directory path
                local rel_dir
                rel_dir=$(echo "$rel_path" | sed 's|/SKILL\.md$||')

                # Skip self-references (e.g. ./server-components is a subskill)
                if [[ "$rel_dir" == ./* || "$rel_dir" == "." ]]; then
                    continue
                fi

                # Resolve using realpath -m (does not require dirs to exist)
                local owner repo_name clone_base
                owner=$(echo "$reg_repo" | cut -d'/' -f1)
                repo_name=$(echo "$reg_repo" | cut -d'/' -f2)
                clone_base="$REPOS_DIR/$owner/$repo_name"

                local combined="$clone_base/$reg_path/$rel_dir"
                local abs_path
                abs_path=$(realpath -m "$combined" 2>/dev/null) || true

                if [[ -n "$abs_path" && "$abs_path" == "$clone_base"* ]]; then
                    local repo_rel_path="${abs_path#$clone_base/}"
                    local ref_name
                    ref_name=$(basename "$repo_rel_path")

                    local existing_link
                    if existing_link=$(is_installed "$ref_name"); then
                        echo "  ✔ $ref_name (installed as $existing_link)"
                    else
                        echo "  → $ref_name (relative ref: $rel_dir)"
                        echo "    repo path: $repo_rel_path"
                        echo "    Install with:"
                        echo "    bash scripts/skill-sync.sh add --repo $reg_repo --path $repo_rel_path --scope $scope --branch $reg_branch"
                        refs_found=$((refs_found + 1))
                    fi
                else
                    warn "Could not resolve relative ref: $rel_path"
                fi
            done <<< "$rel_refs"
        fi
    fi

    # 3. Scan for subskills (subdirectories containing SKILL.md)
    local subskills
    subskills=$(find -L "$skill_link" -mindepth 2 -name "SKILL.md" -not -path "*/scripts/*" -not -path "*/references/*" -not -path "*/assets/*" 2>/dev/null || true)
    if [[ -n "$subskills" ]]; then
        echo ""
        log "Subskills found (included automatically via directory symlink):"
        while IFS= read -r sub_md; do
            local sub_dir
            sub_dir=$(dirname "$sub_md")
            local sub_name
            sub_name=$(basename "$sub_dir")
            echo "  ◦ $sub_name (at ${sub_dir#$skill_link/})"
        done <<< "$subskills"
    fi

    echo ""
    if [[ $refs_found -eq 0 ]]; then
        ok "No unresolved cross-references found."
    else
        ok "Found $refs_found reference(s). Run the add commands above to install them."
    fi
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

main() {
    if [[ $# -eq 0 ]]; then
        echo "Usage: skill-sync.sh <command> [options]"
        echo ""
        echo "Commands:"
        echo "  add           Add a skill from GitHub"
        echo "  update        Update all or a specific skill"
        echo "  list          List registered skills"
        echo "  remove        Remove a skill"
        echo "  resolve-refs  Find and install cross-referenced skills"
        echo ""
        echo "Run with --help after any command for details."
        exit 0
    fi

    local cmd="$1"
    shift

    case "$cmd" in
        add)          cmd_add "$@" ;;
        update)       cmd_update "$@" ;;
        list)         cmd_list ;;
        remove)       cmd_remove "$@" ;;
        resolve-refs) cmd_resolve_refs "$@" ;;
        *)            die "Unknown command: $cmd" ;;
    esac
}

main "$@"
