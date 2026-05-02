<#
.SYNOPSIS
    skill-sync.ps1 — Clone, symlink, and update Agent Skills from GitHub.

.DESCRIPTION
    Windows PowerShell port of skill-sync.sh. Requires git on PATH and
    Developer Mode enabled (Settings > Privacy & security > For developers)
    for symlink creation without admin elevation.

.EXAMPLE
    .\skill-sync.ps1 add -Url https://github.com/TanStack/router/tree/main/packages/react-start/skills/react-start -Scope tanstack
    .\skill-sync.ps1 add -Repo anthropics/skills -Path skills/docx -Scope anthropic
    .\skill-sync.ps1 update
    .\skill-sync.ps1 list
    .\skill-sync.ps1 remove -Scope tanstack -Name react-start
    .\skill-sync.ps1 resolve-refs -Scope tanstack -Name react-start
#>

[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('add', 'update', 'list', 'remove', 'resolve-refs', 'help')]
    [string]$Command = 'help',

    [string]$Url,
    [string]$Repo,
    [string]$Path,
    [string]$Scope,
    [string]$Name,
    [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

function Get-ProjectRoot {
    try {
        $root = git rev-parse --show-toplevel 2>$null
        if ($LASTEXITCODE -eq 0 -and $root) { return $root.Trim() }
    } catch {}
    return (Get-Location).Path
}

$ProjectRoot  = Get-ProjectRoot
$SkillSyncHome = if ($env:SKILL_SYNC_HOME) { $env:SKILL_SYNC_HOME } else { Join-Path $ProjectRoot 'skills' }
$SkillSyncTarget = if ($env:SKILL_SYNC_TARGET) { $env:SKILL_SYNC_TARGET } else { $ProjectRoot }
$ReposDir     = Join-Path $SkillSyncHome '.repos'
$Registry     = Join-Path $SkillSyncHome 'registry.yaml'
$AgentsSkills = Join-Path $SkillSyncTarget '.agents' 'skills'
$ClaudeSkills = Join-Path $SkillSyncTarget '.claude' 'skills'

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

function Write-Log   { param([string]$Msg) Write-Host "▸ $Msg" -ForegroundColor Cyan }
function Write-Warn  { param([string]$Msg) Write-Host "⚠ $Msg" -ForegroundColor Yellow }
function Write-Ok    { param([string]$Msg) Write-Host "✔ $Msg" -ForegroundColor Green }
function Write-Fail  { param([string]$Msg) Write-Host "✖ $Msg" -ForegroundColor Red; exit 1 }

function Ensure-Dirs {
    @($SkillSyncHome, $ReposDir, $AgentsSkills, $ClaudeSkills) | ForEach-Object {
        if (-not (Test-Path $_)) { New-Item -ItemType Directory -Path $_ -Force | Out-Null }
    }
    if (-not (Test-Path $Registry)) {
        @('# skill-sync registry — managed by skill-sync.ps1', 'skills: []') |
            Set-Content -Path $Registry -Encoding UTF8
    }
}

function Test-RegistryHas {
    param([string]$EntryScope, [string]$EntryName)
    if (-not (Test-Path $Registry)) { return $false }
    $content = Get-Content $Registry -Raw
    return $content -match "scope: `"$EntryScope`"" -and $content -match "name: `"$EntryName`""
}

function Add-RegistryEntry {
    param([string]$EntryScope, [string]$EntryName, [string]$EntryRepo, [string]$EntryPath, [string]$EntryBranch)
    if (Test-RegistryHas $EntryScope $EntryName) {
        Write-Warn "Already registered: $EntryScope/$EntryName"
        return
    }
    # Replace empty array marker
    $content = Get-Content $Registry -Raw
    if ($content -match '^\s*skills:\s*\[\]') {
        $content = $content -replace 'skills:\s*\[\]', 'skills:'
        Set-Content -Path $Registry -Value $content -Encoding UTF8 -NoNewline
    }
    $entry = @"
  - scope: "$EntryScope"
    name: "$EntryName"
    repo: "$EntryRepo"
    path: "$EntryPath"
    branch: "$EntryBranch"
"@
    Add-Content -Path $Registry -Value $entry -Encoding UTF8
    Write-Ok "Registered $EntryScope/$EntryName"
}

function Remove-RegistryEntry {
    param([string]$EntryScope, [string]$EntryName)
    if (-not (Test-RegistryHas $EntryScope $EntryName)) {
        Write-Warn "Not registered: $EntryScope/$EntryName"
        return $false
    }
    $lines = Get-Content $Registry
    $output = [System.Collections.ArrayList]::new()
    $skip = $false
    foreach ($line in $lines) {
        if ($line -match '^\s+-\s+scope:\s+"(.+)"') {
            if ($skip) { $skip = $false }
            $matchedScope = $Matches[1]
            if ($matchedScope -eq $EntryScope) {
                # Peek: check if next context is the right name (we'll handle in name line)
                $skip = $true
                continue
            }
        }
        if ($skip -and $line -match '^\s+name:\s+"(.+)"') {
            if ($Matches[1] -eq $EntryName) {
                $skip = $true
                continue
            } else {
                # Wrong name, un-skip and write the scope line we skipped
                $skip = $false
                [void]$output.Add("  - scope: `"$matchedScope`"")
            }
        }
        if ($skip -and $line -match '^\s{4}\w') { continue }
        if ($skip -and $line -match '^\s+-\s') { $skip = $false }
        if (-not $skip) { [void]$output.Add($line) }
    }
    Set-Content -Path $Registry -Value ($output -join "`n") -Encoding UTF8
    Write-Ok "Unregistered $EntryScope/$EntryName"
    return $true
}

function ConvertFrom-GitHubUrl {
    param([string]$GitUrl)
    $stripped = $GitUrl -replace '^https://github\.com/', ''
    $stripped = $stripped.TrimEnd('/')
    $parts = $stripped -split '/'
    $result = @{
        Owner  = $parts[0]
        Repo   = "$($parts[0])/$($parts[1])"
        Branch = $parts[3]
        Path   = ($parts[4..($parts.Length - 1)]) -join '/'
        Name   = $parts[-1]
    }
    return $result
}

function Get-DefaultScope {
    param([string]$Owner)
    return ($Owner.ToLower() -replace '[^a-z0-9-]', '-')
}

function Ensure-Repo {
    param([string]$RepoId, [string]$RepoBranch)
    $owner, $repoName = $RepoId -split '/'
    $cloneDir = Join-Path $ReposDir $owner $repoName

    if (Test-Path (Join-Path $cloneDir '.git')) {
        Write-Log "Repo $RepoId already cloned, pulling latest..."
        git -C $cloneDir fetch origin $RepoBranch --quiet 2>$null
        git -C $cloneDir checkout $RepoBranch --quiet 2>$null
        git -C $cloneDir reset --hard "origin/$RepoBranch" --quiet 2>$null
    } else {
        Write-Log "Cloning $RepoId (sparse)..."
        $parentDir = Split-Path $cloneDir -Parent
        if (-not (Test-Path $parentDir)) { New-Item -ItemType Directory -Path $parentDir -Force | Out-Null }
        git clone --filter=blob:none --sparse `
            "https://github.com/$RepoId.git" `
            $cloneDir --branch $RepoBranch --quiet
    }
    return $cloneDir
}

function Add-SparsePath {
    param([string]$CloneDir, [string]$SubPath)
    Write-Log "Adding sparse path: $SubPath"
    git -C $CloneDir sparse-checkout add $SubPath 2>$null
    if ($LASTEXITCODE -ne 0) {
        git -C $CloneDir sparse-checkout set --no-cone $SubPath 2>$null
    }
}

function New-Symlink {
    param([string]$LinkPath, [string]$TargetPath)
    if (Test-Path $LinkPath) {
        $item = Get-Item $LinkPath -Force
        if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
            $item.Delete()
        } else {
            Write-Warn "$LinkPath exists and is not a symlink, skipping"
            return
        }
    }
    New-Item -ItemType SymbolicLink -Path $LinkPath -Target $TargetPath -Force | Out-Null
}

function Get-RelativePath {
    param([string]$Target, [string]$Base)
    # Resolve both to absolute, then compute relative using .NET
    $absTarget = [System.IO.Path]::GetFullPath($Target)
    $absBase   = [System.IO.Path]::GetFullPath($Base)
    # Ensure base ends with separator for URI relative computation
    if (-not $absBase.EndsWith([System.IO.Path]::DirectorySeparatorChar)) {
        $absBase += [System.IO.Path]::DirectorySeparatorChar
    }
    $uriBase   = [Uri]::new($absBase)
    $uriTarget = [Uri]::new($absTarget)
    $rel = $uriBase.MakeRelativeUri($uriTarget).ToString()
    # Convert URI-style forward slashes to OS path separators, then unescape
    return [Uri]::UnescapeDataString($rel)
}

function New-SkillSymlinks {
    param([string]$SymScope, [string]$SymName, [string]$TargetDir)
    $linkName = "$SymScope-$SymName"

    if (-not (Test-Path $TargetDir)) {
        Write-Fail "Skill directory not found: $TargetDir"
    }

    $skillMd = Join-Path $TargetDir 'SKILL.md'
    if (-not (Test-Path $skillMd)) {
        Write-Warn "No SKILL.md found in $TargetDir — subskill parent? Continuing."
    }

    # skills/<scope>/<name> -> .repos/<owner>/<repo>/<subpath>  (relative)
    $scopeDir = Join-Path $SkillSyncHome $SymScope
    if (-not (Test-Path $scopeDir)) { New-Item -ItemType Directory -Path $scopeDir -Force | Out-Null }
    $scopeLink = Join-Path $scopeDir $SymName
    $relToClone = Get-RelativePath -Target $TargetDir -Base $scopeDir
    New-Symlink -LinkPath $scopeLink -TargetPath $relToClone
    Write-Ok "Linked $SymScope/$SymName -> $relToClone"

    # .agents/skills/<scope>-<name> -> ../../skills/<scope>/<name>  (relative)
    $agentsLink = Join-Path $AgentsSkills $linkName
    $relToScope = Get-RelativePath -Target $scopeLink -Base $AgentsSkills
    New-Symlink -LinkPath $agentsLink -TargetPath $relToScope
    Write-Ok "Linked .agents/skills/$linkName -> $relToScope"

    # .claude/skills/<scope>-<name> -> ../../skills/<scope>/<name>  (relative)
    $claudeLink = Join-Path $ClaudeSkills $linkName
    $relToScopeC = Get-RelativePath -Target $scopeLink -Base $ClaudeSkills
    New-Symlink -LinkPath $claudeLink -TargetPath $relToScopeC
    Write-Ok "Linked .claude/skills/$linkName -> $relToScopeC"
}

function Test-IsInstalled {
    param([string]$SkillName)
    if (-not (Test-Path $ClaudeSkills)) { return $null }
    $match = Get-ChildItem -Path $ClaudeSkills -Filter "*-$SkillName" -ErrorAction SilentlyContinue |
        Where-Object { $_.Attributes -band [System.IO.FileAttributes]::ReparsePoint } |
        Select-Object -First 1
    if ($match) { return $match.Name }
    return $null
}

function Read-RegistryEntries {
    if (-not (Test-Path $Registry)) { return @() }
    $entries = [System.Collections.ArrayList]::new()
    $current = @{}
    foreach ($line in (Get-Content $Registry)) {
        if ($line -match 'scope:\s+"(.+)"')  { $current['scope']  = $Matches[1] }
        if ($line -match 'name:\s+"(.+)"')   { $current['name']   = $Matches[1] }
        if ($line -match 'repo:\s+"(.+)"')   { $current['repo']   = $Matches[1] }
        if ($line -match 'path:\s+"(.+)"')   { $current['path']   = $Matches[1] }
        if ($line -match 'branch:\s+"(.+)"') {
            $current['branch'] = $Matches[1]
            [void]$entries.Add([PSCustomObject]$current)
            $current = @{}
        }
    }
    return $entries
}

# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------

function Invoke-Add {
    $addRepo   = $Repo
    $addPath   = $Path
    $addScope  = $Scope
    $addName   = $Name
    $addBranch = $Branch

    # Parse URL if provided
    if ($Url) {
        $parsed = ConvertFrom-GitHubUrl $Url
        if (-not $addRepo)   { $addRepo   = $parsed.Repo }
        if (-not $addPath)   { $addPath   = $parsed.Path }
        if (-not $addBranch -or $addBranch -eq 'main') { $addBranch = $parsed.Branch }
        if (-not $addName)   { $addName   = $parsed.Name }
    }

    if (-not $addRepo) { Write-Fail 'Must provide -Repo or -Url' }
    if (-not $addScope) { $addScope = Get-DefaultScope ($addRepo -split '/')[0] }
    if (-not $addName) {
        if ($addPath) { $addName = Split-Path $addPath -Leaf }
        else          { $addName = ($addRepo -split '/')[1] }
    }

    # Normalise name: lowercase, hyphens only
    $addName = ($addName.ToLower() -replace '[^a-z0-9-]', '-').Trim('-')

    Write-Log "Adding skill: $addScope/$addName"
    Write-Log "  repo:   $addRepo"
    Write-Log "  path:   $(if ($addPath) { $addPath } else { '(root)' })"
    Write-Log "  branch: $addBranch"

    if (Test-RegistryHas $addScope $addName) {
        Write-Warn "Skill $addScope/$addName already registered. Run 'update' to refresh it."
    }

    Ensure-Dirs
    $cloneDir = Ensure-Repo -RepoId $addRepo -RepoBranch $addBranch

    if ($addPath) { Add-SparsePath -CloneDir $cloneDir -SubPath $addPath }

    $skillDir = if ($addPath) { Join-Path $cloneDir $addPath } else { $cloneDir }

    if (-not (Test-Path $skillDir)) {
        Write-Fail "Skill directory does not exist after checkout: $skillDir"
    }

    New-SkillSymlinks -SymScope $addScope -SymName $addName -TargetDir $skillDir
    Add-RegistryEntry -EntryScope $addScope -EntryName $addName -EntryRepo $addRepo -EntryPath $addPath -EntryBranch $addBranch

    Write-Host ''
    Write-Ok "Skill $addScope/$addName installed successfully."
    Write-Host "  Source: $skillDir"
    Write-Host "  Agents: $(Join-Path $AgentsSkills "$addScope-$addName")"
    Write-Host "  Claude: $(Join-Path $ClaudeSkills "$addScope-$addName")"
}

function Invoke-Update {
    Ensure-Dirs
    if (-not (Test-Path $Registry)) { Write-Fail "No registry found at $Registry" }

    $entries = Read-RegistryEntries
    $count = 0

    foreach ($entry in $entries) {
        if ($Scope -and $Name) {
            if ($entry.scope -ne $Scope -or $entry.name -ne $Name) { continue }
        }

        Write-Log "Updating $($entry.scope)/$($entry.name)..."
        $cloneDir = Ensure-Repo -RepoId $entry.repo -RepoBranch $entry.branch
        if ($entry.path) { Add-SparsePath -CloneDir $cloneDir -SubPath $entry.path }
        $skillDir = if ($entry.path) { Join-Path $cloneDir $entry.path } else { $cloneDir }
        New-SkillSymlinks -SymScope $entry.scope -SymName $entry.name -TargetDir $skillDir
        $count++
    }

    Write-Host ''
    Write-Ok "Updated $count skill(s)."
}

function Invoke-List {
    Ensure-Dirs
    if (-not (Test-Path $Registry)) {
        Write-Host 'No skills registered.'
        return
    }

    $entries = Read-RegistryEntries
    if ($entries.Count -eq 0) {
        Write-Host 'No skills registered.'
        return
    }

    $sep = [string]::new([char]0x2501, 72)
    Write-Host $sep
    Write-Host ('  {0,-15} {1,-20} {2,-30} {3}' -f 'SCOPE', 'NAME', 'REPO', 'PATH')
    Write-Host $sep

    foreach ($entry in $entries) {
        $displayPath = if ($entry.path) { $entry.path } else { '(root)' }
        Write-Host ('  {0,-15} {1,-20} {2,-30} {3}' -f $entry.scope, $entry.name, $entry.repo, $displayPath)

        $slink = Join-Path $ClaudeSkills "$($entry.scope)-$($entry.name)"
        if (-not (Test-Path $slink)) {
            Write-Warn '  ^ symlink broken or missing in .claude/skills/'
        }
    }

    Write-Host $sep
    Write-Host ''
    Write-Host "Agents dir: $AgentsSkills"
    Write-Host "Claude dir: $ClaudeSkills"
    Write-Host "Registry:   $Registry"

    # Hint if .repos/ is missing (fresh clone)
    $reposContent = Get-ChildItem -Path $ReposDir -ErrorAction SilentlyContinue
    if (-not (Test-Path $ReposDir) -or -not $reposContent) {
        Write-Host ''
        Write-Warn 'skills/.repos/ is empty or missing — symlinks are broken.'
        Write-Warn 'Run this to clone all repos and fix symlinks:'
        Write-Warn '  .\skills\skill-sync\scripts\skill-sync.ps1 update'
    }
}

function Invoke-Remove {
    if (-not $Scope -or -not $Name) { Write-Fail 'Must provide -Scope and -Name' }

    Ensure-Dirs

    $linkName   = "$Scope-$Name"
    $agentsLink = Join-Path $AgentsSkills $linkName
    $claudeLink = Join-Path $ClaudeSkills $linkName
    $scopeLink  = Join-Path $SkillSyncHome $Scope $Name

    foreach ($link in @($agentsLink, $claudeLink, $scopeLink)) {
        if (Test-Path $link) {
            $item = Get-Item $link -Force
            if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
                $item.Delete()
                $rel = $link -replace [regex]::Escape($SkillSyncTarget), '.'
                Write-Ok "Removed $rel"
            }
        }
    }

    Remove-RegistryEntry -EntryScope $Scope -EntryName $Name
    Write-Host ''
    Write-Ok "Skill $Scope/$Name removed."
    Write-Host 'Note: The repo clone in .repos/ is kept for other skills that may use it.'
}

function Invoke-ResolveRefs {
    if (-not $Scope -or -not $Name) { Write-Fail 'Must provide -Scope and -Name' }

    $skillLink = Join-Path $SkillSyncHome $Scope $Name
    if (-not (Test-Path $skillLink)) { Write-Fail "Skill $Scope/$Name not found" }

    $skillMd = Join-Path $skillLink 'SKILL.md'
    if (-not (Test-Path $skillMd)) { Write-Fail "No SKILL.md in $Scope/$Name" }

    Write-Log "Scanning $Scope/$Name for cross-references..."

    $refsFound = 0
    $content = Get-Content $skillMd
    $inFrontmatter = $false
    $inRequires = $false

    # 1. Parse 'requires' from YAML frontmatter
    foreach ($line in $content) {
        if ($line -eq '---') {
            if ($inFrontmatter) { break }
            $inFrontmatter = $true
            continue
        }
        if ($inFrontmatter) {
            if ($line -match '^requires:') {
                # Inline: requires: [a, b, c]
                if ($line -match '\[(.+)\]') {
                    $refs = $Matches[1] -split ',' | ForEach-Object { $_.Trim().Trim("'`"") }
                    foreach ($ref in $refs) {
                        if ($ref) { Write-Host "  requires: $ref"; $refsFound++ }
                    }
                }
                $inRequires = $true
                continue
            }
            if ($inRequires) {
                if ($line -match '^\s+-\s+(.+)') {
                    $ref = $Matches[1].Trim().Trim("'`"")
                    Write-Host "  requires: $ref"
                    $refsFound++
                } else { $inRequires = $false }
            }
        }
    }

    # 2. Parse GitHub skill URLs
    $ghPattern = 'https://github\.com/[^\)"'' ]+/SKILL\.md'
    $ghMatches = [regex]::Matches(($content -join "`n"), $ghPattern)
    foreach ($m in $ghMatches) {
        $ghUrl = $m.Value
        $treeUrl = ($ghUrl -replace '/blob/', '/tree/') -replace '/SKILL\.md$', ''
        $refName = Split-Path ($ghUrl -replace '/SKILL\.md$', '') -Leaf

        $existing = Test-IsInstalled $refName
        if ($existing) {
            Write-Host "  ✔ $refName (installed as $existing)"
        } else {
            Write-Host "  → ${refName}: $treeUrl"
            $refsFound++
            Write-Host "    Install with:"
            Write-Host "    .\skill-sync.ps1 add -Url $treeUrl -Scope $Scope"
        }
    }

    # 2b. Parse relative path references
    $relPattern = '\(([^)]*SKILL\.md)\)'
    $relMatches = [regex]::Matches(($content -join "`n"), $relPattern)
    if ($relMatches.Count -gt 0) {
        $entries = Read-RegistryEntries
        $regEntry = $entries | Where-Object { $_.scope -eq $Scope -and $_.name -eq $Name } | Select-Object -First 1

        if ($regEntry) {
            foreach ($m in $relMatches) {
                $relPath = $m.Groups[1].Value
                if ($relPath -match 'https://') { continue }

                $relDir = $relPath -replace '/SKILL\.md$', ''
                if ($relDir -match '^\./') { continue }

                # Resolve relative path
                $owner, $repoName = $regEntry.repo -split '/'
                $cloneBase = Join-Path $ReposDir $owner $repoName
                $combined = Join-Path $cloneBase $regEntry.path $relDir
                try {
                    $absPath = [System.IO.Path]::GetFullPath($combined)
                } catch { continue }

                if ($absPath.StartsWith($cloneBase)) {
                    $repoRelPath = $absPath.Substring($cloneBase.Length + 1) -replace '\\', '/'
                    $refName = Split-Path $repoRelPath -Leaf

                    $existing = Test-IsInstalled $refName
                    if ($existing) {
                        Write-Host "  ✔ $refName (installed as $existing)"
                    } else {
                        Write-Host "  → $refName (relative ref: $relDir)"
                        Write-Host "    repo path: $repoRelPath"
                        Write-Host "    Install with:"
                        Write-Host "    .\skill-sync.ps1 add -Repo $($regEntry.repo) -Path $repoRelPath -Scope $Scope -Branch $($regEntry.branch)"
                        $refsFound++
                    }
                } else {
                    Write-Warn "Could not resolve relative ref: $relPath"
                }
            }
        }
    }

    # 3. Scan for subskills
    $subSkills = Get-ChildItem -Path $skillLink -Recurse -Filter 'SKILL.md' -ErrorAction SilentlyContinue |
        Where-Object { $_.DirectoryName -ne $skillLink -and
                       $_.FullName -notmatch '[\\/](scripts|references|assets)[\\/]' }
    if ($subSkills) {
        Write-Host ''
        Write-Log 'Subskills found (included automatically via directory symlink):'
        foreach ($sub in $subSkills) {
            $subName = Split-Path $sub.DirectoryName -Leaf
            $subRel = $sub.DirectoryName.Substring($skillLink.Length + 1) -replace '\\', '/'
            Write-Host "  ◦ $subName (at $subRel)"
        }
    }

    Write-Host ''
    if ($refsFound -eq 0) {
        Write-Ok 'No unresolved cross-references found.'
    } else {
        Write-Ok "Found $refsFound reference(s). Run the add commands above to install them."
    }
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

switch ($Command) {
    'add'          { Invoke-Add }
    'update'       { Invoke-Update }
    'list'         { Invoke-List }
    'remove'       { Invoke-Remove }
    'resolve-refs' { Invoke-ResolveRefs }
    default {
        Write-Host 'Usage: skill-sync.ps1 <command> [options]'
        Write-Host ''
        Write-Host 'Commands:'
        Write-Host '  add           Add a skill from GitHub'
        Write-Host '  update        Update all or a specific skill'
        Write-Host '  list          List registered skills'
        Write-Host '  remove        Remove a skill'
        Write-Host '  resolve-refs  Find and install cross-referenced skills'
        Write-Host ''
        Write-Host 'Parameters: -Url, -Repo, -Path, -Scope, -Name, -Branch'
    }
}
