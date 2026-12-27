import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const CLI_PATH = path.join(REPO_ROOT, "bin", "veo3-validate.mjs");
const PRESETS_DIR = path.join(REPO_ROOT, "presets");

function runCli(args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });
}

function loadSamplePreset() {
  const samplePath = path.join(
    PRESETS_DIR,
    "saas-product-demo",
    "01-analytics-dashboard-reveal.json"
  );
  return JSON.parse(fs.readFileSync(samplePath, "utf8"));
}

function withTempJson(content, fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "veo3-schema-test-"));
  const tmpFile = path.join(tmpDir, "fixture.json");
  try {
    const raw = typeof content === "string" ? content : JSON.stringify(content, null, 2);
    fs.writeFileSync(tmpFile, raw, "utf8");
    return fn(tmpFile, tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test("validates all 25 presets cleanly in --strict --json mode", () => {
  const res = runCli(["--strict", "--json", "presets"]);
  assert.equal(res.status, 0, `Expected exit 0, stderr: ${res.stderr}\nstdout: ${res.stdout}`);

  const report = JSON.parse(res.stdout);
  assert.equal(report.valid, true);
  assert.equal(report.strict, true);
  assert.equal(report.summary.total, 25);
  assert.equal(report.summary.passed, 25);
  assert.equal(report.summary.failed, 0);
  assert.equal(report.results.length, 25);
});

test("lists all 25 presets across 5 balanced categories with --list --json", () => {
  const res = runCli(["--list", "--json", "presets"]);
  assert.equal(res.status, 0, res.stderr);

  const payload = JSON.parse(res.stdout);
  assert.equal(payload.count, 25);

  const countsByCategory = new Map();
  for (const item of payload.presets) {
    countsByCategory.set(item.category, (countsByCategory.get(item.category) || 0) + 1);
    const parentDir = item.file.split("/")[1];
    assert.equal(item.category, parentDir, `Category mismatch in ${item.file}`);
    if (item.category === "social-vertical-9x16") {
      assert.equal(item.aspect_ratio, "9:16", `Vertical preset must be 9:16: ${item.file}`);
    }
  }

  assert.equal(countsByCategory.size, 5);
  for (const [cat, count] of countsByCategory.entries()) {
    assert.equal(count, 5, `Expected 5 presets in category ${cat}, got ${count}`);
  }
});

test("negative #1: rejects missing top-level required field (subject)", () => {
  const data = loadSamplePreset();
  delete data.subject;
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    assert.equal(report.valid, false);
    assert.ok(
      report.results[0].errors.some((e) => e.path === "$.subject" && e.message.includes("Missing required")),
      `Unexpected errors: ${JSON.stringify(report.results[0].errors)}`
    );
  });
});

test("negative #2: rejects missing nested required field (camera.lens_mm)", () => {
  const data = loadSamplePreset();
  delete data.camera.lens_mm;
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    assert.ok(
      report.results[0].errors.some((e) => e.path === "$.camera.lens_mm"),
      `Unexpected errors: ${JSON.stringify(report.results[0].errors)}`
    );
  });
});

test("negative #3: rejects invalid aspect_ratio enum value", () => {
  const data = loadSamplePreset();
  data.aspect_ratio = "4:3";
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    assert.ok(
      report.results[0].errors.some((e) => e.path === "$.aspect_ratio" && e.message.includes("allowed values")),
      `Unexpected errors: ${JSON.stringify(report.results[0].errors)}`
    );
  });
});

test("negative #4: rejects invalid duration_seconds enum value and non-integer type", () => {
  const data = loadSamplePreset();
  data.duration_seconds = 10;
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    assert.ok(
      report.results[0].errors.some((e) => e.path === "$.duration_seconds"),
      `Unexpected errors: ${JSON.stringify(report.results[0].errors)}`
    );
  });

  const dataWrongType = loadSamplePreset();
  dataWrongType.duration_seconds = "6";
  withTempJson(dataWrongType, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    assert.ok(
      report.results[0].errors.some((e) => e.path === "$.duration_seconds" && e.message.includes("Expected type integer")),
      `Unexpected errors: ${JSON.stringify(report.results[0].errors)}`
    );
  });
});

test("negative #5: rejects invalid JSON syntax cleanly with exit code 1", () => {
  withTempJson('{ "version": "1.0", "title": "broken json" ', (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    assert.equal(report.valid, false);
    assert.ok(
      report.results[0].errors.some((e) => e.path === "$" && e.message.includes("Invalid JSON syntax")),
      `Unexpected errors: ${JSON.stringify(report.results[0].errors)}`
    );
  });
});

test("negative #6: allows unknown properties in standard mode, rejects them in --strict mode", () => {
  const data = loadSamplePreset();
  data.custom_extension = "allowed-in-default";
  data.camera.custom_rig_note = "custom-nested";
  withTempJson(data, (file) => {
    const loose = runCli(["--json", file]);
    assert.equal(loose.status, 0, `Expected default mode to allow extension keys, got: ${loose.stdout}`);

    const strict = runCli(["--strict", "--json", file]);
    assert.equal(strict.status, 1);
    const report = JSON.parse(strict.stdout);
    const paths = report.results[0].errors.map((e) => e.path);
    assert.ok(paths.includes("$.custom_extension"), `Expected $.custom_extension error, got ${paths}`);
    assert.ok(paths.includes("$.camera.custom_rig_note"), `Expected $.camera.custom_rig_note error, got ${paths}`);
  });
});

test("negative #7: rejects empty required arrays (negative_constraints and color_palette)", () => {
  const data = loadSamplePreset();
  data.negative_constraints = [];
  data.color_palette = [];
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    const paths = report.results[0].errors.map((e) => e.path);
    assert.ok(paths.includes("$.negative_constraints"));
    assert.ok(paths.includes("$.color_palette"));
  });
});

test("negative #8: rejects too-short strings and whitespace-only strings", () => {
  const data = loadSamplePreset();
  data.title = "Hi";
  data.subject = "short";
  data.lighting = "                ";
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    const paths = report.results[0].errors.map((e) => e.path);
    assert.ok(paths.includes("$.title"));
    assert.ok(paths.includes("$.subject"));
    assert.ok(paths.includes("$.lighting"));
  });
});

test("negative #9: rejects out-of-range camera.lens_mm and invalid camera.movement", () => {
  const data = loadSamplePreset();
  data.camera.lens_mm = 8;
  data.camera.movement = "teleport-zoom";
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    const paths = report.results[0].errors.map((e) => e.path);
    assert.ok(paths.includes("$.camera.lens_mm"));
    assert.ok(paths.includes("$.camera.movement"));
  });
});

test("negative #10: rejects duplicate entries in uniqueItems arrays and missing paths", () => {
  const data = loadSamplePreset();
  data.negative_constraints = ["watermarks", "watermarks"];
  withTempJson(data, (file) => {
    const res = runCli(["--json", file]);
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout);
    assert.ok(
      report.results[0].errors.some((e) => e.path === "$.negative_constraints[1]" && e.message.includes("Duplicate"))
    );
  });

  const missing = runCli(["nonexistent-dir-does-not-exist"]);
  assert.equal(missing.status, 1);
});
