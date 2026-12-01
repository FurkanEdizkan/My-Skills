#!/usr/bin/env python3
"""Terminal picker: choose skills from the library and install them into a repo.

Lists the library's own skills plus its external-skills.json catalog (fetched
from GitHub, so it is always current), asks which to install and at which scope,
then runs `npx skills add` per source. Run it from the target repository:

    python3 install.py [repo-path] [--dry-run]
    python3 <(curl -fsSL https://raw.githubusercontent.com/FurkanEdizkan/My-Skills/main/skills/install-skills/scripts/install.py)
    python3 install.py --self-test

Standard library only. The install step needs Node (npx).
"""
from __future__ import annotations

import json
import re
import shlex
import subprocess
import sys
import urllib.request

LIBRARY = "FurkanEdizkan/My-Skills"
RAW = f"https://raw.githubusercontent.com/{LIBRARY}/main/"
API = f"https://api.github.com/repos/{LIBRARY}/contents/skills"
AGENT = ["-a", "claude-code"]


def get_json(url: str):
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


def load_catalog() -> list[dict]:
    own = [{"name": d["name"], "category": "my-skills", "source": LIBRARY}
           for d in get_json(API) if d["type"] == "dir"]
    external = get_json(RAW + "external-skills.json")["skills"]
    return own + sorted(external, key=lambda e: e["category"])


def show(catalog: list[dict]) -> None:
    category = None
    for i, e in enumerate(catalog, 1):
        if e["category"] != category:
            category = e["category"]
            print(f"\n[{category}]")
        tag = " (pack)" if e.get("skills") == ["*"] else "" if e["source"] else " (link only)"
        desc = e.get("description", "")
        print(f"{i:3}. {e['name']}{tag}  {desc[:70] + '…' if len(desc) > 70 else desc}")


def parse_selection(text: str, n: int) -> list[int]:
    """'1 3,5-7' -> zero-based indices [0, 2, 4, 5, 6]."""
    picked: set[int] = set()
    for tok in re.split(r"[\s,]+", text.strip()):
        if not tok:
            continue
        lo, _, hi = tok.partition("-")
        if not (lo.isdigit() and (hi.isdigit() or not hi)):
            raise ValueError(f"not a number or range: {tok}")
        lo_i, hi_i = int(lo), int(hi or lo)
        if not 1 <= lo_i <= hi_i <= n:
            raise ValueError(f"out of range 1-{n}: {tok}")
        picked.update(range(lo_i - 1, hi_i))
    return sorted(picked)


def build_commands(chosen: list[dict], pick_packs: set[str], scope: list[str]) -> list[list[str]]:
    """One `npx skills add` per source; packs in pick_packs open the CLI's own menu."""
    named: dict[tuple, set[str]] = {}
    menus = []
    for e in chosen:
        flags = ("--full-depth",) if e.get("full_depth") else ()
        names = e.get("skills", [e["name"]])
        if names == ["*"] and e["name"] in pick_packs:
            menus.append(["npx", "skills", "add", e["source"], *flags, *AGENT, *scope])
        else:
            named.setdefault((e["source"], flags), set()).update(names)
    cmds = []
    for (source, flags), names in named.items():
        skills = [arg for n in (["*"] if "*" in names else sorted(names)) for arg in ("--skill", n)]
        cmds.append(["npx", "skills", "add", source, *flags, *skills, *AGENT, "-y", *scope])
    return cmds + menus


def ask_selection(n: int) -> list[int]:
    while True:
        try:
            return parse_selection(input("\nNumbers to install (e.g. 1 3 5-7, empty = quit): "), n)
        except ValueError as err:
            print(err)


def main(argv: list[str]) -> int:
    if "--self-test" in argv:
        return self_test()
    dry_run = "--dry-run" in argv
    paths = [a for a in argv if not a.startswith("-")]
    target = paths[0] if paths else "."

    catalog = load_catalog()
    show(catalog)
    chosen = [catalog[i] for i in ask_selection(len(catalog))]
    if not chosen:
        return 0
    scope = ["-g"] if input("Scope: [p]roject (default) or [g]lobal? ").strip().lower().startswith("g") else []
    installable = [e for e in chosen if e["source"]]
    pick_packs = {e["name"] for e in installable if e.get("skills") == ["*"]
                  and input(f"Install the whole '{e['name']}' pack? [Y/n] ").strip().lower().startswith("n")}

    failed = []
    for cmd in build_commands(installable, pick_packs, scope):
        print("\n$", shlex.join(cmd))
        if not dry_run and subprocess.run(cmd, cwd=target).returncode != 0:
            failed.append(cmd[3])
    for e in chosen:
        if not e["source"]:
            print(f"\n{e['name']} is link-only: {e['url']}\n  {e.get('notes', '')}")
        elif e.get("notes"):
            print(f"\n{e['name']} needs: {e['notes']}")
    if failed:
        print(f"\nFailed sources: {', '.join(failed)}")
    print(f"\nKeep them current with: npx skills update{' -g' if scope else ''}")
    return 1 if failed else 0


def self_test() -> int:
    assert parse_selection("1 3,5-6", 6) == [0, 2, 4, 5]
    assert parse_selection("  ", 6) == []
    for bad in ("7", "0", "3-2", "x"):
        try:
            parse_selection(bad, 6)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad!r}")
    chosen = [
        {"name": "a", "source": "o/r"},
        {"name": "set", "source": "o/r", "skills": ["c", "b"]},
        {"name": "p", "source": "x/p", "skills": ["*"], "full_depth": True},
        {"name": "q", "source": "x/q", "skills": ["*"]},
    ]
    assert build_commands(chosen, {"q"}, ["-g"]) == [
        ["npx", "skills", "add", "o/r", "--skill", "a", "--skill", "b", "--skill", "c", *AGENT, "-y", "-g"],
        ["npx", "skills", "add", "x/p", "--full-depth", "--skill", "*", *AGENT, "-y", "-g"],
        ["npx", "skills", "add", "x/q", *AGENT, "-g"],
    ]
    print("self-test ok")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        sys.exit(130)
