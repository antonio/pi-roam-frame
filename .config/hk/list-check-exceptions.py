#!/usr/bin/env python3
"""Lists the check exceptions a pull request adds, for its reviewer.

Usage: scripts/list-check-exceptions.py [BASE_REF]   (default: origin/main)

Compares HEAD with its merge base with BASE_REF, as GitHub shows a PR, and prints a Markdown
report for the CI job summary with two parts:

- Exception comments added: added lines carrying a comment that switches a check off, such as
  a Go nolint directive, an oxlint or ESLint disable comment, a Python noqa or type-ignore
  comment, a Rust allow attribute, a ShellCheck disable directive or a Go mutation:equivalent
  annotation that accepts a surviving mutant (see EXCEPTION_MARKERS).
  A marker counts only inside a comment of the file's language (see FILE_SYNTAX), so prose
  that mentions one, such as a README sentence about nolint, is not listed. Comment openers are
  found without parsing string literals, so a marker that follows an opener inside a string,
  such as "//nolint" in a Go string, is still listed.
- Check configuration changed: added, changed, deleted or renamed files that configure a check,
  such as hk.pkl, mise configuration, linter and type-checker configuration, ast-grep rules and
  CI workflows (see CONFIG_FILES and CONFIG_SECTIONS), and the helper files hk steps run: files
  under .config/hk/, and files and directories named in the commands of hk.pkl at the merge base
  or at HEAD (see hk_helpers). Each is listed with its diff. Helpers reached only through
  another command, such as a mise task or a Makefile target, are not found.

A PR with neither gets a sentence saying so. The script reads only Git and needs nothing but
Python 3.9 or later and git, so it can be copied unchanged into any repository. It reports and
never judges: it exits 0 whatever it finds. When it cannot produce the list, for example
because BASE_REF does not exist, it prints the failure under the same heading, so the summary
shows it, and exits 2.

The script and files next to it whose names start with its own name followed by a dot (its
tests) are not scanned for exception comments, because they hold every marker as an example;
changes to them are listed as check configuration instead, because they change this listing.
"""

import re
import subprocess
import sys
from pathlib import Path, PurePosixPath

HEADING = "## Check exceptions"

# Comments that switch a check off, as each tool documents them. A line is listed once, under
# the first marker it matches.
EXCEPTION_MARKERS = [
    ("nolint", re.compile(r"//\s*nolint\b")),
    ("staticcheck ignore", re.compile(r"//\s*lint:(?:file-)?ignore\b")),
    ("nosec", re.compile(r"(?:#|//)\s*#?nosec\b")),
    ("oxlint/ESLint disable", re.compile(r"\b(?:oxlint|eslint)-disable\b")),
    ("TypeScript suppression", re.compile(r"@ts-(?:expect-error|ignore|nocheck)\b")),
    ("Biome ignore", re.compile(r"\bbiome-ignore\b")),
    ("Stryker disable", re.compile(r"\bStryker\s+disable\b")),
    ("Prettier ignore", re.compile(r"\bprettier-ignore\b")),
    ("noqa", re.compile(r"#\s*(?:ruff:\s*|flake8:\s*)?noqa\b", re.IGNORECASE)),
    ("type: ignore", re.compile(r"#\s*type:\s*ignore\b")),
    ("pyright ignore", re.compile(r"#\s*pyright:\s*ignore\b")),
    ("mypy ignore", re.compile(r"#\s*mypy:\s*ignore-errors\b")),
    ("pylint disable", re.compile(r"#\s*pylint:\s*disable\b")),
    ("Rust allow", re.compile(r"#!?\[\s*(?:allow|expect)\s*\(")),
    ("Rust allow", re.compile(r"#!?\[\s*cfg_attr\s*\(.*\b(?:allow|expect)\s*\(")),
    ("shellcheck disable", re.compile(r"#\s*shellcheck\s+disable\s*=")),
    ("RuboCop disable", re.compile(r"\brubocop:(?:disable|todo)\b")),
    ("rumdl/markdownlint disable", re.compile(r"\b(?:rumdl|markdownlint)-disable\b")),
    ("ast-grep ignore", re.compile(r"\bast-grep-ignore\b")),
    ("hadolint ignore", re.compile(r"#\s*hadolint\s+ignore\s*=")),
    ("yamllint disable", re.compile(r"#\s*yamllint\s+disable\b")),
    ("boolfields ignore", re.compile(r"//\s*boolfields:ignore\b")),
    ("mutation equivalent", re.compile(r"//\s*mutation:equivalent\b")),
]

# Where comments start in a kind of file: (line-comment openers, (block opener, closer) pairs).
# Rust lists its attribute openers too, because its exception syntax is an attribute. Prose
# kinds have no comments a check reads, so markers in them are never listed.
SLASHES = (("//",), (("/*", "*/"),))
HASHES = (("#",), ())
PROSE = ((), ())
ANY_SYNTAX = (("//", "#", "--", ";"), (("/*", "*/"), ("<!--", "-->")))

# The comment syntax of a file, matched against its name in this order; the first match wins.
FILE_SYNTAX = [
    (
        re.compile(
            r"^(?:Dockerfile|Containerfile|(?:GNU)?[Mm]akefile|Gemfile|Rakefile|Brewfile"
            r"|[Jj]ustfile|Vagrantfile)(?:\.[^/]*)?$"
        ),
        HASHES,
    ),
    (
        re.compile(
            r"\.(?:go|[cm]?jsx?|[cm]?tsx?|java|kts?|scala|swift|c|h|cc|cpp|cxx|hpp|cs|pkl"
            r"|jsonc|json5|dart|groovy|gradle|proto|zig|css|scss|less)$",
            re.IGNORECASE,
        ),
        SLASHES,
    ),
    (re.compile(r"\.rs$"), (("//", "#[", "#!["), (("/*", "*/"),))),
    (
        re.compile(
            r"\.(?:pyi?|sh|bash|zsh|fish|rb|rake|gemspec|ya?ml|toml|pl|pm|r|ps1|nix|cmake|mk"
            r"|cfg|conf|env|properties|dockerfile)$",
            re.IGNORECASE,
        ),
        HASHES,
    ),
    (re.compile(r"\.(?:tf|hcl)$"), (("#", "//"), (("/*", "*/"),))),
    (
        re.compile(r"\.(?:md|markdown|xml|svg)$", re.IGNORECASE),
        ((), (("<!--", "-->"),)),
    ),
    (
        re.compile(r"\.(?:html?|vue|svelte|astro|mdx)$", re.IGNORECASE),
        (("//",), (("/*", "*/"), ("<!--", "-->"))),
    ),
    (re.compile(r"\.(?:sql|lua|hs|elm)$", re.IGNORECASE), (("--",), (("/*", "*/"),))),
    (re.compile(r"\.ini$", re.IGNORECASE), ((";", "#"), ())),
    (re.compile(r"\.(?:txt|text|rst|adoc|json|csv|tsv|log)$", re.IGNORECASE), PROSE),
]
# The comment syntax of a file without a known name, by the program on its shebang line.
SHEBANG_SYNTAX = [
    (re.compile(r"^(?:sh|bash|zsh|dash|ksh|fish|python[\d.]*|ruby|perl)$"), HASHES),
    (re.compile(r"^(?:node|deno|bun|tsx|ts-node)$"), SLASHES),
]

# Files that configure a check, matched against the path from the repository root.
CONFIG_FILES = [
    ("hk", re.compile(r"(?:^|/)hk(?:\.local)?\.pkl$")),
    ("mise", re.compile(r"(?:^|/)\.?mise(?:\.[^/]+)?\.(?:toml|lock)$")),
    ("mise", re.compile(r"(?:^|/)\.?(?:config/)?mise/config(?:\.[^/]+)?\.toml$")),
    ("golangci-lint", re.compile(r"(?:^|/)\.golangci\.(?:ya?ml|toml|json)$")),
    (
        "oxlint",
        re.compile(r"(?:^|/)\.?oxlintrc(?:\.json)?$|(?:^|/)oxlint\.config\.[^/]+$"),
    ),
    (
        "ESLint",
        re.compile(r"(?:^|/)\.eslintrc(?:\.[^/]+)?$|(?:^|/)eslint\.config\.[^/]+$"),
    ),
    ("ESLint", re.compile(r"(?:^|/)\.eslintignore$")),
    (
        "Prettier",
        re.compile(r"(?:^|/)\.prettierrc(?:\.[^/]+)?$|(?:^|/)prettier\.config\.[^/]+$"),
    ),
    ("Prettier", re.compile(r"(?:^|/)\.prettierignore$")),
    ("EditorConfig", re.compile(r"(?:^|/)\.editorconfig$")),
    ("Biome", re.compile(r"(?:^|/)biome\.jsonc?$")),
    ("TypeScript", re.compile(r"(?:^|/)tsconfig[^/]*\.json$")),
    ("Ruff", re.compile(r"(?:^|/)\.?ruff\.toml$")),
    ("mypy", re.compile(r"(?:^|/)\.?mypy\.ini$")),
    ("Pyright", re.compile(r"(?:^|/)pyrightconfig\.json$")),
    ("Pylint", re.compile(r"(?:^|/)\.?pylintrc$")),
    ("Flake8", re.compile(r"(?:^|/)\.flake8$")),
    ("rumdl", re.compile(r"(?:^|/)\.?rumdl\.toml$")),
    ("markdownlint", re.compile(r"(?:^|/)\.markdownlint[^/]*$")),
    ("ast-grep", re.compile(r"(?:^|/)sgconfig\.ya?ml$|(?:^|/)ast-grep/")),
    ("ShellCheck", re.compile(r"(?:^|/)\.?shellcheckrc$")),
    ("Clippy", re.compile(r"(?:^|/)\.?clippy\.toml$")),
    ("rustfmt", re.compile(r"(?:^|/)\.?rustfmt\.toml$")),
    ("RuboCop", re.compile(r"(?:^|/)\.rubocop[^/]*\.ya?ml$")),
    ("hadolint", re.compile(r"(?:^|/)\.hadolint\.ya?ml$")),
    ("yamllint", re.compile(r"(?:^|/)\.yamllint(?:\.ya?ml)?$")),
    ("Taplo", re.compile(r"(?:^|/)\.?taplo\.toml$")),
    ("actionlint", re.compile(r"(?:^|/)\.github/actionlint\.ya?ml$")),
    ("Stryker", re.compile(r"(?:^|/)stryker\.conf(?:ig)?\.[^/]+$")),
    ("Gremlins", re.compile(r"(?:^|/)\.gremlins\.ya?ml$")),
    ("Vally", re.compile(r"(?:^|/)\.vally\.ya?ml$")),
    ("pre-commit", re.compile(r"(?:^|/)\.pre-commit-config\.ya?ml$")),
    ("Lefthook", re.compile(r"(?:^|/)\.?lefthook\.ya?ml$")),
    ("CI workflow", re.compile(r"^\.github/workflows/[^/]+\.ya?ml$")),
    ("hk step helper", re.compile(r"^\.config/hk/")),
]
HK_CONFIG = CONFIG_FILES[0][1]

# A command in hk configuration: the value of a Step, CommandSpec, Command or Script property
# that hk runs, as hk's Config.pkl names them, written as a string, a multi-line string or a
# List of arguments. Values built elsewhere, such as from a local variable, are not read.
HK_COMMAND = re.compile(
    r"\b(?:check|check_list_files|check_diff|fix|report|shell|command|argv|linux|macos"
    r'|windows|other)\s*=\s*(#*"""[\s\S]*?"""#*|#*"(?:[^"\\\n]|\\.)*"#*|List\([^)]*\))'
)
# A relative path in a command, such as script/check or ./tools/lint; only words with a slash
# count, so a mise task or make target with the name of a directory does not.
COMMAND_PATH = re.compile(r"(?<![\w./$-])(?:\./)?[\w.@+][\w.@+-]*(?:/[\w.@+-]+)*")

# TOML files that hold check configuration in some of their tables. A change counts when a
# changed line lies in, or is the header of, a table whose name matches.
CONFIG_SECTIONS = [
    (
        "Python checks",
        re.compile(r"(?:^|/)pyproject\.toml$"),
        re.compile(r"tool\.(?:ruff|mypy|pyright|basedpyright|pylint|bandit)(?:\.|$)"),
    ),
    (
        "Rust lints",
        re.compile(r"(?:^|/)Cargo\.toml$"),
        re.compile(r"(?:workspace\.)?lints(?:\.|$)"),
    ),
]

MAX_DIFF_LINES = 200
MAX_LINE_LENGTH = 300
STATUS_WORDS = {"A": "added", "D": "deleted", "M": "modified", "T": "type changed"}
HUNK_HEADER = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")
TOML_HEADER = re.compile(r"^\s*\[\[?\s*([^\]]+?)\s*\]\]?")


# A failed git command, carrying git's own error message.
class GitError(Exception):
    pass


# Runs git with the given arguments in the current directory and returns its standard output.
# Raises GitError when git fails.
def git(*args):
    process = subprocess.run(
        ["git", "-c", "core.quotePath=false", *args],
        check=False,
        capture_output=True,
        text=True,
        errors="replace",
    )
    if process.returncode != 0:
        raise GitError(f"git {' '.join(args)}: {process.stderr.strip()}")
    return process.stdout


# Runs `git diff` from `merge_base` to HEAD with `options`, limited to `paths` when given, with
# output settings that do not depend on the user's Git configuration.
def git_diff(merge_base, *options, paths=()):
    pathspecs = [f":(literal){path}" for path in paths]
    flags = ["--no-color", "--no-ext-diff", "--no-textconv", "-M", *options]
    return git("diff", *flags, merge_base, "HEAD", "--", *pathspecs)


# The changed files between `merge_base` and HEAD as (status letter, path, old path) tuples;
# old path is None unless the file was renamed or copied.
def changed_files(merge_base):
    fields = git_diff(merge_base, "--name-status", "-z").split("\0")
    changes = []
    index = 0
    while index < len(fields) and fields[index]:
        status = fields[index][0]
        if status in "RC":
            changes.append((status, fields[index + 2], fields[index + 1]))
            index += 3
        else:
            changes.append((status, fields[index + 1], None))
            index += 2
    return changes


# The zero-context diff of one file as (removed line numbers in the old file, added lines as
# (line number in the new file, text)) for the change from `merge_base` to HEAD.
def line_changes(merge_base, path, old_path):
    paths = [old_path, path] if old_path else [path]
    patch = git_diff(merge_base, "--unified=0", paths=paths)
    removed, added = [], []
    old_line = new_line = 0
    in_hunk = False
    for line in patch.splitlines():
        header = HUNK_HEADER.match(line)
        if header:
            old_line, new_line = int(header.group(1)), int(header.group(3))
            in_hunk = True
        elif in_hunk and line.startswith("-"):
            removed.append(old_line)
            old_line += 1
        elif in_hunk and line.startswith("+"):
            added.append((new_line, line[1:]))
            new_line += 1
    return removed, added


# The content of `path` at `revision`, or "" when it does not exist there.
def file_at(revision, path):
    try:
        return git("show", f"{revision}:{path}")
    except GitError:
        return ""


# The name of the TOML table each line of `text` belongs to (index 0 is line 1), with a
# header line belonging to the table it opens; "" before the first header.
def toml_tables(text):
    tables, current = [], ""
    for line in text.splitlines():
        header = TOML_HEADER.match(line)
        if header:
            current = header.group(1).replace('"', "").replace(" ", "")
        tables.append(current)
    return tables


# Whether a change to a TOML file touches a table matching `table_pattern`.
def touches_tables(merge_base, path, old_path, table_pattern):
    removed, added = line_changes(merge_base, path, old_path)
    old_tables = toml_tables(file_at(merge_base, old_path or path))
    new_tables = toml_tables(file_at("HEAD", path))
    names = [old_tables[n - 1] for n in removed if 0 < n <= len(old_tables)]
    names += [new_tables[n - 1] for n, _ in added if 0 < n <= len(new_tables)]
    return any(table_pattern.match(name) for name in names)


# Whether `path` is this script or one of its companion files, such as its tests:
# `own_files` holds the script's path and its path without the .py suffix.
def is_own_file(path, own_files):
    return path in own_files or any(path.startswith(f + ".") for f in own_files)


# The repository paths named in the commands of the hk configuration files at `merge_base`
# and at HEAD. hk runs the commands of a project's configuration in the project's directory,
# which for a .config/hk.pkl is the parent of .config. A changed file at one of these paths, or
# inside one of these directories, is a helper an hk step runs.
def hk_helpers(merge_base):
    helpers = set()
    for revision in (merge_base, "HEAD"):
        for config in git("ls-tree", "-r", "--name-only", "-z", revision).split("\0"):
            if not HK_CONFIG.search(config):
                continue
            project = PurePosixPath(config).parent
            if project.name == ".config":
                project = project.parent
            for command in HK_COMMAND.finditer(file_at(revision, config)):
                for word in COMMAND_PATH.findall(command.group(1)):
                    word = word.removeprefix("./").rstrip("/")
                    if "/" in word:
                        helpers.add((project / word).as_posix())
    return helpers


# Whether `path` is one of `helpers` or lies inside one of them.
def is_helper(path, helpers):
    return any(path == helper or path.startswith(helper + "/") for helper in helpers)


# The check a changed file configures, or None when it configures none.
def config_kind(merge_base, path, old_path, own_files, helpers):
    for candidate in filter(None, (path, old_path)):
        if is_own_file(candidate, own_files):
            return "this listing"
        for kind, pattern in CONFIG_FILES:
            if pattern.search(candidate):
                return kind
        if is_helper(candidate, helpers):
            return "hk step helper"
    for kind, file_pattern, table_pattern in CONFIG_SECTIONS:
        if file_pattern.search(path) and touches_tables(
            merge_base, path, old_path, table_pattern
        ):
            return kind
    return None


# The comment syntax of `path`, whose content at HEAD is `text`: by file name (FILE_SYNTAX),
# then by the program on a shebang line (SHEBANG_SYNTAX); ANY_SYNTAX when neither is known.
def comment_syntax(path, text):
    name = Path(path).name
    for pattern, syntax in FILE_SYNTAX:
        if pattern.search(name):
            return syntax
    shebang = re.match(r"#!\s*(\S+)(?:\s+(?:-\S+\s+)*(\S+))?", text)
    if shebang:
        program = Path(shebang.group(1)).name
        if program == "env" and shebang.group(2):
            program = Path(shebang.group(2)).name
        for pattern, syntax in SHEBANG_SYNTAX:
            if pattern.match(program):
                return syntax
    return ANY_SYNTAX


# For each line of `text` (index 0 is line 1), the column where its first comment starts, 0 for
# a line that starts inside a block comment, or None for a line with no comment.
def comment_starts(text, syntax):
    line_openers, blocks = syntax
    openers = list(line_openers) + [opener for opener, _ in blocks]
    closers = dict(blocks)
    starts, closer = [], None
    for line in text.splitlines():
        first = 0 if closer else None
        position = 0
        while True:
            if closer:
                end = line.find(closer, position)
                if end == -1:
                    break
                position, closer = end + len(closer), None
                continue
            found = [(line.find(o, position), o) for o in openers]
            found = [(index, o) for index, o in found if index != -1]
            if not found:
                break
            index, opener = min(found)
            if first is None:
                first = index
            if opener not in closers:
                break
            position, closer = index + len(opener), closers[opener]
        starts.append(first)
    return starts


# The first exception marker on `text` that starts at or after column `comment_start`, or None.
def exception_kind(text, comment_start):
    for kind, pattern in EXCEPTION_MARKERS:
        if any(m.start() >= comment_start for m in pattern.finditer(text)):
            return kind
    return None


# `text` as a Markdown code span that survives any backticks inside it.
def code(text):
    if len(text) > MAX_LINE_LENGTH:
        text = text[:MAX_LINE_LENGTH] + "…"
    longest = max((len(run) for run in re.findall(r"`+", text)), default=0)
    fence = "`" * (longest + 1)
    if longest:
        return f"{fence} {text} {fence}"
    return f"{fence}{text}{fence}"


# `diff` as a collapsed Markdown diff block, cut to MAX_DIFF_LINES lines.
def diff_block(diff):
    lines = diff.rstrip("\n").splitlines()
    note = ""
    if len(lines) > MAX_DIFF_LINES:
        note = f"\n\n({len(lines) - MAX_DIFF_LINES} more lines not shown)"
        lines = lines[:MAX_DIFF_LINES]
    body = "\n".join(lines)
    longest = max((len(run) for run in re.findall(r"`+", body)), default=0)
    fence = "`" * max(3, longest + 1)
    return f"<details><summary>Diff</summary>\n\n{fence}diff\n{body}\n{fence}{note}\n\n</details>"


# The Markdown report for the change from the merge base of `base` and HEAD to HEAD.
def report(base):
    merge_base = git("merge-base", base, "HEAD").strip()
    root = Path(git("rev-parse", "--show-toplevel").strip()).resolve()
    script = Path(__file__).resolve()
    own_files = set()
    if root in script.parents:
        relative = script.relative_to(root).as_posix()
        own_files = {relative, relative.removesuffix(".py")}

    helpers = hk_helpers(merge_base)
    exceptions, configs = [], []
    for status, path, old_path in changed_files(merge_base):
        kind = config_kind(merge_base, path, old_path, own_files, helpers)
        if kind:
            if status in "RC":
                verb = "renamed" if status == "R" else "copied"
                change = f"{verb} from {code(old_path)}"
            else:
                change = STATUS_WORDS.get(status, "changed")
            paths = [old_path, path] if old_path else [path]
            diff = git_diff(merge_base, paths=paths)
            configs.append(f"- {code(path)} ({kind}): {change}\n\n{diff_block(diff)}")
        if status == "D" or is_own_file(path, own_files):
            continue
        added = line_changes(merge_base, path, old_path)[1]
        if not any(exception_kind(text, 0) for _, text in added):
            continue
        content = file_at("HEAD", path)
        starts = comment_starts(content, comment_syntax(path, content))
        for number, text in added:
            start = starts[number - 1] if number <= len(starts) else None
            marker = None if start is None else exception_kind(text, start)
            if marker:
                exceptions.append(
                    f"- {code(f'{path}:{number}')} ({marker}): {code(text.strip())}"
                )

    compared = f"Compared with {code(base)} at {code(merge_base[:12])}."
    if not exceptions and not configs:
        return (
            f"{HEADING}\n\nThis PR adds no check-exception comments and changes no check "
            f"configuration. {compared}\n"
        )
    parts = [
        HEADING,
        (
            "Review each entry: an exception needs a reason that holds, and a configuration "
            f"change must not weaken a check without one. {compared}"
        ),
        "### Exception comments added",
        "\n".join(exceptions) if exceptions else "No exception comments added.",
        "### Check configuration changed",
        "\n\n".join(configs) if configs else "No check configuration changed.",
    ]
    return "\n\n".join(parts) + "\n"


# Prints the report for the base ref given on the command line; on failure prints the error
# under the report's heading and returns 2.
def main(argv):
    base = argv[1] if len(argv) > 1 else "origin/main"
    try:
        print(report(base), end="")
    except (GitError, OSError) as error:
        print(
            f"{HEADING}\n\nThe script could not list check exceptions against {code(base)}:\n"
        )
        print(f"```text\n{error}\n```")
        print(error, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
