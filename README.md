# My-Skills

A small library of [Claude Code](https://docs.claude.com/en/docs/claude-code)
**skills** — reusable, **generalized** capabilities that can be pulled into any
of our codebases.

Each skill is a self-contained directory containing a `SKILL.md` (YAML
frontmatter + instructions). Skills here are written to be **project-agnostic**:
they describe a general practice and defer to a repository's own conventions
(`CONTRIBUTING.md`, lint config, existing style) when those exist. Keep them that
way — put repo-specific detail in the consuming project, not here.

The repo doubles as a **Claude Code plugin marketplace**, so the whole library
installs with one command (see [Install](#install)).

## Available skills

| Skill | What it does | Use it when |
| ----- | ------------ | ----------- |
| [modular-services](skills/modular-services/SKILL.md) | Structure code as small, single-responsibility units — each with one typed input, one typed output, and exactly one public entrypoint — so failures localize and the data flow reads as a graph. Language-agnostic. | Writing a new feature, adding a module/function of any real size, or refactoring tangled code; or when asked for "microservice-style", modular, or contract-first code. |
| [conventional-commits](skills/conventional-commits/SKILL.md) | Write commit messages that follow the [Conventional Commits 1.0.0](https://www.conventionalcommits.org/) spec, in any repository. | About to commit, choosing a type/scope, or fixing a commit message a commit-lint check rejected. |
| [conventional-branches](skills/conventional-branches/SKILL.md) | Name git branches per the [Conventional Branch](https://conventionalbranch.org/) spec — `<type>/<short-description>`, lowercase, hyphen-separated, optionally issue-numbered. | Creating a branch, cutting a branch for an issue, or renaming a branch that doesn't match the convention. |
| [create-github-issue](skills/create-github-issue/SKILL.md) | Turn a plan into tracked GitHub work — one issue per task (templated, labelled, assigned), a branch cut from the integration branch, a running comment log, pre-PR checks, and a PR back into the integration branch. | Creating issues for a set of tasks, tracking a plan as issues, or running the plan→issue→branch→PR workflow with a detailed work log. |
| [three-tier-git-flow](skills/three-tier-git-flow/SKILL.md) | Set up a three-trunk, promote-upward workflow — `dev → test → main` — with protected `test`/`main` that only accept the tier below, per-tier CI/CD (essential → full coverage + test release → release + deploy), and an auto-opened `test → main` promotion PR. | Designing or adopting a dev/test/main (staging/production) branching model, locking main/test, configuring three-trunk branch protection, or wiring release-tag automation. |
| [version-tracking](skills/version-tracking/SKILL.md) | Keep the version in a repo-root `VERSION` file (starts at `0.0.1`), bump the patch on every commit, suggest minor/major releases when a change or the project's maturity warrants it (`0.0.x → 0.1.0`, `0.x → 1.0.0`, breaking → next major), respect hand edits, and cut each release with a templated `CHANGELOG.md` entry and a detailed annotated tag. Ships a stdlib-Python helper and changelog/tag templates. | Committing in a repo with a `VERSION` file, setting up versioning, deciding a bump or 1.0.0 readiness, cutting/tagging a release, or writing release notes. |
| [install-skills](skills/install-skills/SKILL.md) | Interactive installer: asks which of these skills and the [external skills](#external-skills) to install and at which scope (project or user), then installs them from source with the [`skills` CLI](https://github.com/vercel-labs/skills) so they stay updatable. | Setting up a repo (or your user config) with a chosen subset of these skills and external skills — `/install-skills`. |

## External skills

Skills by other authors that we like are listed in
[`external-skills.json`](external-skills.json). They are **linked, not copied**: each one
installs straight from its upstream repo, so you always get the latest version,
and `npx skills update` refreshes it. `install-skills` offers them alongside the
skills above.

```json
{ "name": "impeccable", "category": "design", "source": "pbakaus/impeccable",
  "url": "https://impeccable.style/", "description": "...", "notes": "optional" }
```

`source` is what you pass to `npx skills add`. Set it to `null` for a skill that
can't be installed that way (link only), and put its install steps in `notes`.
For a repo of many skills, add `"skills": ["*"]` to list it as one pack. The
installer then asks whether you want the whole pack or only some of its skills.
`skills` can also name specific skills; it defaults to `[name]`. Set
`"full_depth": true` when the repo keeps its skills in nested folders, so the
installer passes `--full-depth`.

## Install

### Option A — plugin marketplace (recommended)

Installs all skills at once and keeps them updatable. In Claude Code:

```text
# 1. Register this repo as a marketplace (one-time)
/plugin marketplace add FurkanEdizkan/My-Skills

# 2. Install the bundle
/plugin install skills@furkanedizkan-skills
```

The skills then auto-activate by description, or you can invoke one explicitly as
`/skills:<skill-name>` (e.g. `/skills:conventional-commits`).

To update later: `/plugin marketplace update furkanedizkan-skills`.

### Option B — copy a single skill folder

For a quick, plugin-free install of just one skill, copy its folder into a
project's or your user-level `skills/` directory:

```bash
# project-scoped — available in one repo (run from that repo's root)
cp -r /path/to/My-Skills/skills/<skill-name> .claude/skills/

# user-scoped — available in every project on this machine
cp -r /path/to/My-Skills/skills/<skill-name> ~/.claude/skills/
```

Or pull straight from a clone of this repo:

```bash
git clone https://github.com/FurkanEdizkan/My-Skills ~/src/My-Skills
cp -r ~/src/My-Skills/skills/conventional-commits /path/to/project/.claude/skills/
```

Copied this way the skill is invoked by its bare name (e.g.
`/conventional-commits`). Reload Claude Code so it picks up the new skill.

### Option C — pick skills with the `skills` CLI

The [`skills` CLI](https://github.com/vercel-labs/skills) (Node.js) shows an
interactive picker, installs from source, and keeps track of where each skill
came from so updates are one command:

```bash
npx skills add FurkanEdizkan/My-Skills          # pick skills (add -g for user-level)
npx skills add pbakaus/impeccable               # an external skill, straight from upstream
npx skills update                               # refresh everything from upstream
```

For a guided flow that covers both these skills and the
[external skills](#external-skills), install the installer once at user
level, then run `/install-skills` in any repo:

```bash
npx skills add FurkanEdizkan/My-Skills --skill install-skills -g -a claude-code -y
```

### Option D — terminal picker (no agent needed)

A dependency-free Node picker (Node is already required by `npx skills`)
lists these skills and the external skills (catalog fetched live from GitHub),
lets you pick one, several, ranges or `all`, asks the scope, and runs
`npx skills add` for you. `/install-skills` uses the same script, so the list
and selection format are identical. Run it from the repository you want to
install into:

```bash
node -e "$(curl -fsSL https://raw.githubusercontent.com/FurkanEdizkan/My-Skills/main/skills/install-skills/scripts/install.cjs)" --                      # interactive
node -e "$(curl -fsSL https://raw.githubusercontent.com/FurkanEdizkan/My-Skills/main/skills/install-skills/scripts/install.cjs)" -- --list               # just the numbered list
node -e "$(curl -fsSL https://raw.githubusercontent.com/FurkanEdizkan/My-Skills/main/skills/install-skills/scripts/install.cjs)" -- --pick "1 3 5-7 superpowers" --global
node -e "$(curl -fsSL https://raw.githubusercontent.com/FurkanEdizkan/My-Skills/main/skills/install-skills/scripts/install.cjs)" -- --pick all --dry-run # show the commands only
```

The `--` is required. As a shell function in `~/.zshrc` / `~/.bashrc`:

```bash
myskills() { node -e "$(curl -fsSL https://raw.githubusercontent.com/FurkanEdizkan/My-Skills/main/skills/install-skills/scripts/install.cjs)" -- "$@"; }
```

Then `cd` into any repo and run `myskills` (or `myskills --pick all path/to/repo`).

## Layout

```text
.claude-plugin/
  marketplace.json   # marketplace "furkanedizkan-skills" → lists the bundle plugin
  plugin.json        # plugin "skills" → the bundle (source: repo root)
skills/
  <skill-name>/
    SKILL.md         # frontmatter (name, description) + instructions
external-skills.json       # linked third-party skills (installed from upstream)
README.md
LICENSE
```

The whole repo is one plugin (`source: "./"`) bundling every skill under
`skills/`. Each `skills/<name>/` folder is also self-contained, so a single skill
can be copied out as in [Option B](#option-b--copy-a-single-skill-folder).

## Adding a new skill

1. Create `skills/<skill-name>/SKILL.md` with `name` + `description` frontmatter.
   The skill's invocation name comes from the **directory name**, and the
   `description` is what Claude uses to decide when to auto-activate it — write it
   to cover the trigger situations.
2. Keep it **generalized** — describe the general practice and defer to the
   consuming repo's conventions for specifics.
3. Add a row to the [Available skills](#available-skills) table above.
4. Bump `version` in `.claude-plugin/plugin.json` (and the matching entry in
   `marketplace.json`) so installs pick up the change.
5. Commit it on its own: `feat: add <skill-name> skill`.

### Adding an external skill

Add an entry to [`external-skills.json`](external-skills.json). Check its `source` with
`npx skills add <source> --list`. If it can't be installed that way, use
`"source": null` and put the install steps in `notes`. Nothing in the plugin
changes, so no version bump is needed. Commit as
`chore: add <name> to external skills`.

## License

[Apache-2.0](LICENSE).
