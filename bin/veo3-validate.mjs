#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_SCHEMA_PATH = path.join(REPO_ROOT, "schema", "veo3-prompt.schema.json");
const DEFAULT_PRESETS_DIR = path.join(REPO_ROOT, "presets");
const VERSION = "1.0.0";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getJsonType(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "invalid-number";
    return Number.isInteger(value) ? "integer" : "number";
  }
  return typeof value;
}

function matchesType(value, expected) {
  const actual = getJsonType(value);
  if (expected === "number") {
    return actual === "number" || actual === "integer";
  }
  return actual === expected;
}

function canonicalKey(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalKey).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalKey(value[k])}`).join(",")}}`;
}

export function loadSchema(schemaPath = DEFAULT_SCHEMA_PATH) {
  const resolved = path.resolve(schemaPath);
  const raw = fs.readFileSync(resolved, "utf8");
  return {
    schemaPath: resolved,
    schema: JSON.parse(raw),
  };
}

export function validateAgainstSchema(value, schema, options = {}, currentPath = "$", errors = []) {
  const strict = Boolean(options.strict);

  if (schema.type !== undefined) {
    const allowedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
    const ok = allowedTypes.some((t) => matchesType(value, t));
    if (!ok) {
      errors.push({
        path: currentPath,
        message: `Expected type ${allowedTypes.join(" | ")}, got ${getJsonType(value)}`,
      });
      return errors;
    }
  }

  if (schema.const !== undefined && canonicalKey(value) !== canonicalKey(schema.const)) {
    errors.push({
      path: currentPath,
      message: `Must equal ${JSON.stringify(schema.const)}`,
    });
  }

  if (Array.isArray(schema.enum)) {
    const key = canonicalKey(value);
    const found = schema.enum.some((item) => canonicalKey(item) === key);
    if (!found) {
      errors.push({
        path: currentPath,
        message: `Invalid value ${JSON.stringify(value)}; allowed values: ${schema.enum.map((v) => JSON.stringify(v)).join(", ")}`,
      });
    }
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined) {
      if (value.length < schema.minLength) {
        errors.push({
          path: currentPath,
          message: `String length ${value.length} is shorter than minimum ${schema.minLength}`,
        });
      } else if (schema.minLength > 0 && value.trim().length === 0) {
        errors.push({
          path: currentPath,
          message: "String must not be blank or whitespace-only",
        });
      }
    }
    if (strict && value.length > 0 && value.trim().length === 0) {
      errors.push({
        path: currentPath,
        message: "Strict mode rejects whitespace-only string values",
      });
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push({
        path: currentPath,
        message: `String length ${value.length} exceeds maximum ${schema.maxLength}`,
      });
    }
    if (schema.pattern !== undefined) {
      const regex = new RegExp(schema.pattern);
      if (!regex.test(value)) {
        errors.push({
          path: currentPath,
          message: `String ${JSON.stringify(value)} does not match pattern /${schema.pattern}/`,
        });
      }
    }
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push({
        path: currentPath,
        message: `Value ${value} is less than minimum ${schema.minimum}`,
      });
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push({
        path: currentPath,
        message: `Value ${value} exceeds maximum ${schema.maximum}`,
      });
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push({
        path: currentPath,
        message: `Array has ${value.length} item(s), minimum required is ${schema.minItems}`,
      });
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push({
        path: currentPath,
        message: `Array has ${value.length} item(s), maximum allowed is ${schema.maxItems}`,
      });
    }
    if (schema.uniqueItems) {
      const seen = new Set();
      value.forEach((item, index) => {
        const key = canonicalKey(item);
        if (seen.has(key)) {
          errors.push({
            path: `${currentPath}[${index}]`,
            message: `Duplicate array item ${JSON.stringify(item)} is not allowed`,
          });
        }
        seen.add(key);
      });
    }
    if (isPlainObject(schema.items)) {
      value.forEach((item, index) => {
        validateAgainstSchema(item, schema.items, options, `${currentPath}[${index}]`, errors);
      });
    }
  }

  if (isPlainObject(value)) {
    const props = isPlainObject(schema.properties) ? schema.properties : {};
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(value, reqKey)) {
          errors.push({
            path: `${currentPath}.${reqKey}`,
            message: `Missing required property "${reqKey}"`,
          });
        }
      }
    }

    for (const [key, propVal] of Object.entries(value)) {
      const childPath = `${currentPath}.${key}`;
      if (Object.prototype.hasOwnProperty.call(props, key)) {
        validateAgainstSchema(propVal, props[key], options, childPath, errors);
      } else if (strict || schema.additionalProperties === false) {
        errors.push({
          path: childPath,
          message: `Unknown property "${key}" is not allowed${strict ? " in --strict mode" : ""}`,
        });
      } else if (isPlainObject(schema.additionalProperties)) {
        validateAgainstSchema(propVal, schema.additionalProperties, options, childPath, errors);
      }
    }
  }

  return errors;
}

export function collectJsonFiles(targetPath) {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Path not found: ${targetPath}`);
  }
  const stat = fs.statSync(resolved);
  if (stat.isFile()) {
    return [resolved];
  }
  if (!stat.isDirectory()) {
    throw new Error(`Unsupported path type: ${targetPath}`);
  }

  const collected = [];
  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
        collected.push(fullPath);
      }
    }
  }
  walk(resolved);
  return collected;
}

export function validateFile(filePath, schema, options = {}) {
  const displayPath = path.relative(process.cwd(), filePath).split(path.sep).join("/") || path.basename(filePath);
  let parsed;
  try {
    const content = fs.readFileSync(filePath, "utf8");
    parsed = JSON.parse(content);
  } catch (err) {
    return {
      file: displayPath,
      valid: false,
      errors: [
        {
          path: "$",
          message: `Invalid JSON syntax: ${err.message}`,
        },
      ],
    };
  }

  const errors = validateAgainstSchema(parsed, schema, options);
  return {
    file: displayPath,
    valid: errors.length === 0,
    errors,
  };
}

function formatHelp() {
  return [
    `veo3-validate v${VERSION} — Zero-dependency Veo 3.1 JSON prompt validator (rxopy.online)`,
    "",
    "Usage:",
    "  veo3-validate [options] <file-or-dir> [...more paths]",
    "  veo3-validate --list [dir]",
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
  ].join("\n");
}

function parseArgs(argv) {
  const options = {
    strict: false,
    json: false,
    list: false,
    help: false,
    version: false,
    schemaPath: DEFAULT_SCHEMA_PATH,
    targets: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--strict") {
      options.strict = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--list") {
      options.list = true;
    } else if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "-v" || arg === "--version") {
      options.version = true;
    } else if (arg === "--schema") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error("Option --schema requires a file path argument");
      }
      options.schemaPath = next;
      i += 1;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      options.targets.push(arg);
    }
  }
  return options;
}

function runList(targets, asJson) {
  const effectiveTargets = targets.length > 0 ? targets : [DEFAULT_PRESETS_DIR];
  const files = [];
  for (const target of effectiveTargets) {
    files.push(...collectJsonFiles(target));
  }

  const items = files.map((filePath) => {
    const displayPath = path.relative(process.cwd(), filePath).split(path.sep).join("/");
    try {
      const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return {
        file: displayPath,
        title: typeof data.title === "string" ? data.title : "(untitled)",
        category: typeof data.category === "string" ? data.category : "(unknown)",
        aspect_ratio: typeof data.aspect_ratio === "string" ? data.aspect_ratio : "-",
        duration_seconds: typeof data.duration_seconds === "number" ? data.duration_seconds : null,
      };
    } catch (err) {
      return {
        file: displayPath,
        title: `INVALID JSON: ${err.message}`,
        category: "(error)",
        aspect_ratio: "-",
        duration_seconds: null,
      };
    }
  });

  if (asJson) {
    console.log(JSON.stringify({ count: items.length, presets: items }, null, 2));
    return 0;
  }

  if (items.length === 0) {
    console.log("No JSON prompt files found.");
    return 0;
  }

  console.log(`Found ${items.length} JSON prompt file(s):`);
  for (const item of items) {
    const dur = item.duration_seconds !== null ? `${item.duration_seconds}s` : "-";
    console.log(`  - [${item.category}] (${item.aspect_ratio}, ${dur}) ${item.title} — ${item.file}`);
  }
  return 0;
}

function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    return 1;
  }

  if (options.help) {
    console.log(formatHelp());
    return 0;
  }

  if (options.version) {
    console.log(VERSION);
    return 0;
  }

  if (options.list) {
    try {
      return runList(options.targets, options.json);
    } catch (err) {
      if (options.json) {
        console.log(JSON.stringify({ valid: false, error: err.message }, null, 2));
      } else {
        console.error(`Error: ${err.message}`);
      }
      return 1;
    }
  }

  if (options.targets.length === 0) {
    console.error("Error: Provide at least one JSON file or directory path (or use --help).");
    return 1;
  }

  let loaded;
  try {
    loaded = loadSchema(options.schemaPath);
  } catch (err) {
    if (options.json) {
      console.log(JSON.stringify({ valid: false, error: `Failed to load schema: ${err.message}` }, null, 2));
    } else {
      console.error(`Error: Failed to load schema: ${err.message}`);
    }
    return 1;
  }

  const files = [];
  try {
    for (const target of options.targets) {
      files.push(...collectJsonFiles(target));
    }
  } catch (err) {
    if (options.json) {
      console.log(JSON.stringify({ valid: false, error: err.message }, null, 2));
    } else {
      console.error(`Error: ${err.message}`);
    }
    return 1;
  }

  if (files.length === 0) {
    const msg = "No .json files found in the specified target(s).";
    if (options.json) {
      console.log(JSON.stringify({ valid: false, error: msg }, null, 2));
    } else {
      console.error(`Error: ${msg}`);
    }
    return 1;
  }

  const results = files.map((filePath) =>
    validateFile(filePath, loaded.schema, { strict: options.strict })
  );
  const passed = results.filter((r) => r.valid).length;
  const failed = results.length - passed;
  const report = {
    valid: failed === 0,
    strict: options.strict,
    schema: loaded.schema.$id || path.basename(loaded.schemaPath),
    summary: {
      total: results.length,
      passed,
      failed,
    },
    results,
  };

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const result of results) {
      if (result.valid) {
        console.log(`PASS  ${result.file}`);
      } else {
        console.error(`FAIL  ${result.file}`);
        for (const issue of result.errors) {
          console.error(`      ${issue.path}: ${issue.message}`);
        }
      }
    }
    console.log(
      `\nSummary: ${passed}/${results.length} passed, ${failed} failed${options.strict ? " (strict mode)" : ""}.`
    );
  }

  return failed === 0 ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  process.exitCode = main(process.argv.slice(2));
}
