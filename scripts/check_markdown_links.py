#!/usr/bin/env python3
"""Check local Markdown links and image references without third-party packages."""

import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
LINK_PATTERN = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
IGNORED_DIRECTORIES = {".git", "node_modules", ".build", "dist", "coverage"}


def main() -> int:
    errors = []
    markdown_files = sorted(
        path
        for path in ROOT.rglob("*.md")
        if not any(part in IGNORED_DIRECTORIES for part in path.relative_to(ROOT).parts)
    )

    for markdown_file in markdown_files:
        inside_fence = False
        for line_number, line in enumerate(
            markdown_file.read_text(encoding="utf-8").splitlines(), start=1
        ):
            if line.lstrip().startswith("```"):
                inside_fence = not inside_fence
                continue
            if inside_fence:
                continue

            for match in LINK_PATTERN.finditer(line):
                target = match.group(1).strip()
                if target.startswith("<") and target.endswith(">"):
                    target = target[1:-1]
                else:
                    target = target.split(maxsplit=1)[0]

                parsed = urlsplit(target)
                if parsed.scheme or parsed.netloc or not parsed.path:
                    continue

                local_path = markdown_file.parent / unquote(parsed.path)
                if not local_path.exists():
                    relative_file = markdown_file.relative_to(ROOT)
                    errors.append(
                        f"{relative_file}:{line_number}: missing link target {parsed.path}"
                    )

    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1

    print(f"Validated local Markdown links in {len(markdown_files)} files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
