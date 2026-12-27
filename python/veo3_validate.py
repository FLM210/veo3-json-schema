#!/usr/bin/env python3
"""Zero-dependency Python 3 validator for Veo 3.1 structured JSON prompts.

Maintained by rxopy.online (MIT License).
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path
from typing import Any

VERSION = "1.0.0"
REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SCHEMA_PATH = REPO_ROOT / "schema" / "veo3-prompt.schema.json"
DEFAULT_PRESETS_DIR = REPO_ROOT / "presets"


def get_json_type(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        if not math.isfinite(value):
            return "invalid-number"
        return "integer" if value.is_integer() else "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    return type(value).__name__


def matches_type(value: Any, expected: str) -> bool:
    actual = get_json_type(value)
    if expected == "number":
        return actual in ("number", "integer")
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    return actual == expected


def canonical_key(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def load_schema(schema_path: Path | str = DEFAULT_SCHEMA_PATH) -> tuple[Path, dict[str, Any]]:
    resolved = Path(schema_path).resolve()
    with resolved.open("r", encoding="utf-8") as fh:
        return resolved, json.load(fh)


def validate_against_schema(
    value: Any,
    schema: dict[str, Any],
    *,
    strict: bool = False,
    current_path: str = "$",
    errors: list[dict[str, str]] | None = None,
) -> list[dict[str, str]]:
    if errors is None:
        errors = []

    if "type" in schema:
        expected_types = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not any(matches_type(value, t) for t in expected_types):
            errors.append(
                {
                    "path": current_path,
                    "message": f"Expected type {' | '.join(expected_types)}, got {get_json_type(value)}",
                }
            )
            return errors

    if "const" in schema and canonical_key(value) != canonical_key(schema["const"]):
        errors.append(
            {
                "path": current_path,
                "message": f"Must equal {json.dumps(schema['const'])}",
            }
        )

    if "enum" in schema and isinstance(schema["enum"], list):
        key = canonical_key(value)
        if not any(canonical_key(item) == key for item in schema["enum"]):
            allowed = ", ".join(json.dumps(v) for v in schema["enum"])
            errors.append(
                {
                    "path": current_path,
                    "message": f"Invalid value {json.dumps(value)}; allowed values: {allowed}",
                }
            )

    if isinstance(value, str):
        if "minLength" in schema:
            min_len = schema["minLength"]
            if len(value) < min_len:
                errors.append(
                    {
                        "path": current_path,
                        "message": f"String length {len(value)} is shorter than minimum {min_len}",
                    }
                )
            elif min_len > 0 and len(value.strip()) == 0:
                errors.append(
                    {
                        "path": current_path,
                        "message": "String must not be blank or whitespace-only",
                    }
                )
        if strict and len(value) > 0 and len(value.strip()) == 0:
            errors.append(
                {
                    "path": current_path,
                    "message": "Strict mode rejects whitespace-only string values",
                }
            )
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            errors.append(
                {
                    "path": current_path,
                    "message": f"String length {len(value)} exceeds maximum {schema['maxLength']}",
                }
            )
        if "pattern" in schema:
            if re.search(schema["pattern"], value) is None:
                errors.append(
                    {
                        "path": current_path,
                        "message": f"String {json.dumps(value)} does not match pattern /{schema['pattern']}/",
                    }
                )

    if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
        if "minimum" in schema and value < schema["minimum"]:
            errors.append(
                {
                    "path": current_path,
                    "message": f"Value {value} is less than minimum {schema['minimum']}",
                }
            )
        if "maximum" in schema and value > schema["maximum"]:
            errors.append(
                {
                    "path": current_path,
                    "message": f"Value {value} exceeds maximum {schema['maximum']}",
                }
            )

    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            errors.append(
                {
                    "path": current_path,
                    "message": f"Array has {len(value)} item(s), minimum required is {schema['minItems']}",
                }
            )
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            errors.append(
                {
                    "path": current_path,
                    "message": f"Array has {len(value)} item(s), maximum allowed is {schema['maxItems']}",
                }
            )
        if schema.get("uniqueItems"):
            seen: set[str] = set()
            for idx, item in enumerate(value):
                key = canonical_key(item)
                if key in seen:
                    errors.append(
                        {
                            "path": f"{current_path}[{idx}]",
                            "message": f"Duplicate array item {json.dumps(item)} is not allowed",
                        }
                    )
                seen.add(key)
        if isinstance(schema.get("items"), dict):
            for idx, item in enumerate(value):
                validate_against_schema(
                    item,
                    schema["items"],
                    strict=strict,
                    current_path=f"{current_path}[{idx}]",
                    errors=errors,
                )

    if isinstance(value, dict):
        props = schema.get("properties") if isinstance(schema.get("properties"), dict) else {}
        required = schema.get("required") if isinstance(schema.get("required"), list) else []
        for req_key in required:
            if req_key not in value:
                errors.append(
                    {
                        "path": f"{current_path}.{req_key}",
                        "message": f'Missing required property "{req_key}"',
                    }
                )

        additional = schema.get("additionalProperties", True)
        for key, prop_val in value.items():
            child_path = f"{current_path}.{key}"
            if key in props:
                validate_against_schema(
                    prop_val,
                    props[key],
                    strict=strict,
                    current_path=child_path,
                    errors=errors,
                )
            elif strict or additional is False:
                suffix = " in --strict mode" if strict else ""
                errors.append(
                    {
                        "path": child_path,
                        "message": f'Unknown property "{key}" is not allowed{suffix}',
                    }
                )
            elif isinstance(additional, dict):
                validate_against_schema(
                    prop_val,
                    additional,
                    strict=strict,
                    current_path=child_path,
                    errors=errors,
                )

    return errors


def collect_json_files(target_path: Path | str) -> list[Path]:
    resolved = Path(target_path).resolve()
    if not resolved.exists():
        raise FileNotFoundError(f"Path not found: {target_path}")
    if resolved.is_file():
        return [resolved]
    if not resolved.is_dir():
        raise ValueError(f"Unsupported path type: {target_path}")

    collected: list[Path] = []

    def walk(directory: Path) -> None:
        entries = sorted(directory.iterdir(), key=lambda p: p.name)
        for entry in entries:
            if entry.is_dir():
                walk(entry)
            elif entry.is_file() and entry.suffix.lower() == ".json":
                collected.append(entry)

    walk(resolved)
    return collected


def display_relpath(file_path: Path) -> str:
    try:
        return file_path.relative_to(Path.cwd()).as_posix()
    except ValueError:
        return file_path.as_posix()


def validate_file(
    file_path: Path,
    schema: dict[str, Any],
    *,
    strict: bool = False,
) -> dict[str, Any]:
    rel = display_relpath(file_path)
    try:
        with file_path.open("r", encoding="utf-8") as fh:
            parsed = json.load(fh)
    except Exception as exc:
        return {
            "file": rel,
            "valid": False,
            "errors": [{"path": "$", "message": f"Invalid JSON syntax: {exc}"}],
        }

    errors = validate_against_schema(parsed, schema, strict=strict)
    return {
        "file": rel,
        "valid": len(errors) == 0,
        "errors": errors,
    }


def format_help() -> str:
    return "\n".join(
        [
            f"veo3_validate.py v{VERSION} — Zero-dependency Veo 3.1 JSON prompt validator (rxopy.online)",
            "",
            "Usage:",
            "  python python/veo3_validate.py [options] <file-or-dir> [...more paths]",
            "  python python/veo3_validate.py --list [dir]",
            "",
            "Options:",
            "  --strict          Reject unknown properties at every object level and whitespace-only strings",
            "  --json            Output machine-readable JSON report",
            "  --list            List discovered JSON prompt files with summary metadata",
            "  --schema <path>   Path to a custom JSON Schema Draft-07 file",
            "  -v, --version     Show CLI version",
            "  -h, --help        Show this help message",
            "",
            "Exit Codes:",
            "  0  All validated prompt files passed (or --list/--help succeeded)",
            "  1  One or more validation errors, invalid JSON, or missing paths",
        ]
    )


def parse_args(argv: list[str]) -> dict[str, Any]:
    opts: dict[str, Any] = {
        "strict": False,
        "json": False,
        "list": False,
        "help": False,
        "version": False,
        "schema_path": DEFAULT_SCHEMA_PATH,
        "targets": [],
    }
    i = 0
    while i < len(argv):
        arg = argv[i]
        if arg == "--strict":
            opts["strict"] = True
        elif arg == "--json":
            opts["json"] = True
        elif arg == "--list":
            opts["list"] = True
        elif arg in ("-h", "--help"):
            opts["help"] = True
        elif arg in ("-v", "--version"):
            opts["version"] = True
        elif arg == "--schema":
            if i + 1 >= len(argv):
                raise ValueError("Option --schema requires a file path argument")
            opts["schema_path"] = Path(argv[i + 1])
            i += 1
        elif arg.startswith("-"):
            raise ValueError(f"Unknown option: {arg}")
        else:
            opts["targets"].append(arg)
        i += 1
    return opts


def run_list(targets: list[str], as_json: bool) -> int:
    effective = targets if targets else [str(DEFAULT_PRESETS_DIR)]
    files: list[Path] = []
    for target in effective:
        files.extend(collect_json_files(target))

    items: list[dict[str, Any]] = []
    for file_path in files:
        rel = display_relpath(file_path)
        try:
            with file_path.open("r", encoding="utf-8") as fh:
                data = json.load(fh)
            items.append(
                {
                    "file": rel,
                    "title": data.get("title") if isinstance(data.get("title"), str) else "(untitled)",
                    "category": data.get("category") if isinstance(data.get("category"), str) else "(unknown)",
                    "aspect_ratio": data.get("aspect_ratio") if isinstance(data.get("aspect_ratio"), str) else "-",
                    "duration_seconds": (
                        data.get("duration_seconds")
                        if isinstance(data.get("duration_seconds"), int)
                        and not isinstance(data.get("duration_seconds"), bool)
                        else None
                    ),
                }
            )
        except Exception as exc:
            items.append(
                {
                    "file": rel,
                    "title": f"INVALID JSON: {exc}",
                    "category": "(error)",
                    "aspect_ratio": "-",
                    "duration_seconds": None,
                }
            )

    if as_json:
        print(json.dumps({"count": len(items), "presets": items}, indent=2))
        return 0

    if not items:
        print("No JSON prompt files found.")
        return 0

    print(f"Found {len(items)} JSON prompt file(s):")
    for item in items:
        dur = f"{item['duration_seconds']}s" if item["duration_seconds"] is not None else "-"
        print(
            f"  - [{item['category']}] ({item['aspect_ratio']}, {dur}) {item['title']} — {item['file']}"
        )
    return 0


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    try:
        opts = parse_args(args)
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    if opts["help"]:
        print(format_help())
        return 0

    if opts["version"]:
        print(VERSION)
        return 0

    if opts["list"]:
        try:
            return run_list(opts["targets"], opts["json"])
        except Exception as exc:
            if opts["json"]:
                print(json.dumps({"valid": False, "error": str(exc)}, indent=2))
            else:
                print(f"Error: {exc}", file=sys.stderr)
            return 1

    if not opts["targets"]:
        print("Error: Provide at least one JSON file or directory path (or use --help).", file=sys.stderr)
        return 1

    try:
        schema_path, schema = load_schema(opts["schema_path"])
    except Exception as exc:
        msg = f"Failed to load schema: {exc}"
        if opts["json"]:
            print(json.dumps({"valid": False, "error": msg}, indent=2))
        else:
            print(f"Error: {msg}", file=sys.stderr)
        return 1

    files: list[Path] = []
    try:
        for target in opts["targets"]:
            files.extend(collect_json_files(target))
    except Exception as exc:
        if opts["json"]:
            print(json.dumps({"valid": False, "error": str(exc)}, indent=2))
        else:
            print(f"Error: {exc}", file=sys.stderr)
        return 1

    if not files:
        msg = "No .json files found in the specified target(s)."
        if opts["json"]:
            print(json.dumps({"valid": False, "error": msg}, indent=2))
        else:
            print(f"Error: {msg}", file=sys.stderr)
        return 1

    results = [validate_file(fp, schema, strict=opts["strict"]) for fp in files]
    passed = sum(1 for r in results if r["valid"])
    failed = len(results) - passed
    report = {
        "valid": failed == 0,
        "strict": opts["strict"],
        "schema": schema.get("$id") or schema_path.name,
        "summary": {
            "total": len(results),
            "passed": passed,
            "failed": failed,
        },
        "results": results,
    }

    if opts["json"]:
        print(json.dumps(report, indent=2))
    else:
        for result in results:
            if result["valid"]:
                print(f"PASS  {result['file']}")
            else:
                print(f"FAIL  {result['file']}", file=sys.stderr)
                for issue in result["errors"]:
                    print(f"      {issue['path']}: {issue['message']}", file=sys.stderr)
        suffix = " (strict mode)" if opts["strict"] else ""
        print(f"\nSummary: {passed}/{len(results)} passed, {failed} failed{suffix}.")

    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
