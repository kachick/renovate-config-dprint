// Test with Renovate's local extract dry-run and Node.js built-in test runner.
// Avoids npm dependencies such as node-re2 (which pulls node-gyp) while running Renovate's real regex engine and templates.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import renovateDefault from "./default.json" with { type: "json" };

interface ExtractedDep {
  depName?: string;
  currentValue?: string;
  datasource?: string;
  depType?: string;
  replaceString?: string;
}

interface PackageFileEntry {
  packageFile: string;
  deps: ExtractedDep[];
}

interface RenovateReport {
  repositories?: {
    local?: {
      packageFiles?: {
        regex?: PackageFileEntry[];
      };
    };
  };
}

interface ExtractionCase {
  plugin: string;
  depName: string;
  currentValue: string;
  datasource: "github-releases" | "npm";
}

const urlCases: readonly ExtractionCase[] = [
  {
    plugin: "https://plugins.dprint.dev/typescript-0.91.6.wasm",
    depName: "dprint/dprint-plugin-typescript",
    currentValue: "0.91.6",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/json-0.19.3.wasm",
    depName: "dprint/dprint-plugin-json",
    currentValue: "0.19.3",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/markdown-0.17.8.wasm",
    depName: "dprint/dprint-plugin-markdown",
    currentValue: "0.17.8",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/toml-0.6.2.wasm",
    depName: "dprint/dprint-plugin-toml",
    currentValue: "0.6.2",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/dockerfile-0.3.2.wasm",
    depName: "dprint/dprint-plugin-dockerfile",
    currentValue: "0.3.2",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/sql-0.2.0.wasm",
    depName: "dprint/dprint-plugin-sql",
    currentValue: "0.2.0",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/g-plane/malva-v0.10.1.wasm",
    depName: "g-plane/malva",
    currentValue: "v0.10.1",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/g-plane/markup_fmt-v0.12.0.wasm",
    depName: "g-plane/markup_fmt",
    currentValue: "v0.12.0",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/g-plane/pretty_yaml-v0.5.0.wasm",
    depName: "g-plane/pretty_yaml",
    currentValue: "v0.5.0",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/g-plane/pretty_graphql-v0.2.0.wasm",
    depName: "g-plane/pretty_graphql",
    currentValue: "v0.2.0",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/kdl-0.4.3.wasm",
    depName: "dprint/dprint-plugin-kdl",
    currentValue: "0.4.3",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/typstyle-0.5.3.wasm",
    depName: "dprint/dprint-plugin-typstyle",
    currentValue: "0.5.3",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/nix-0.1.2.wasm",
    depName: "dprint/dprint-plugin-nix",
    currentValue: "0.1.2",
    datasource: "github-releases",
  },
  {
    plugin: "https://plugins.dprint.dev/sh-0.1.4.wasm",
    depName: "dprint/dprint-plugin-sh",
    currentValue: "0.1.4",
    datasource: "github-releases",
  },
];

const npmCases: readonly ExtractionCase[] = [
  {
    plugin: "npm:@dprint/typescript@0.96.1",
    depName: "@dprint/typescript",
    currentValue: "0.96.1",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/json@0.24.0",
    depName: "@dprint/json",
    currentValue: "0.24.0",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/markdown@0.24.0",
    depName: "@dprint/markdown",
    currentValue: "0.24.0",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/toml@0.8.0",
    depName: "@dprint/toml",
    currentValue: "0.8.0",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/dockerfile@0.6.0",
    depName: "@dprint/dockerfile",
    currentValue: "0.6.0",
    datasource: "npm",
  },
  {
    plugin: "npm:dprint-plugin-malva@0.16.0",
    depName: "dprint-plugin-malva",
    currentValue: "0.16.0",
    datasource: "npm",
  },
  {
    plugin: "npm:dprint-plugin-markup@0.27.5",
    depName: "dprint-plugin-markup",
    currentValue: "0.27.5",
    datasource: "npm",
  },
  {
    plugin: "npm:dprint-plugin-yaml@0.6.0",
    depName: "dprint-plugin-yaml",
    currentValue: "0.6.0",
    datasource: "npm",
  },
  {
    plugin: "npm:dprint-plugin-graphql@0.2.3",
    depName: "dprint-plugin-graphql",
    currentValue: "0.2.3",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/kdl@0.4.3",
    depName: "@dprint/kdl",
    currentValue: "0.4.3",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/typstyle@0.5.3",
    depName: "@dprint/typstyle",
    currentValue: "0.5.3",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/nix@0.1.2",
    depName: "@dprint/nix",
    currentValue: "0.1.2",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/sh@0.1.4",
    depName: "@dprint/sh",
    currentValue: "0.1.4",
    datasource: "npm",
  },
  {
    plugin: "npm:@dprint/shuck@0.2.2",
    depName: "@dprint/shuck",
    currentValue: "0.2.2",
    datasource: "npm",
  },
  {
    plugin: "npm:@jakebailey/dprint-plugin-gofumpt@0.0.18",
    depName: "@jakebailey/dprint-plugin-gofumpt",
    currentValue: "0.0.18",
    datasource: "npm",
  },
];

const patternFilenames = ["dprint.json", "dprint.jsonc", ".dprint.json", ".dprint.jsonc"] as const;

function runRenovateExtract(): Map<string, ExtractedDep[]> {
  const workDir = mkdtempSync(join(tmpdir(), "renovate-config-dprint-"));
  const repoDir = join(workDir, "repo");
  const baseDir = join(workDir, "base");
  const reportPath = join(workDir, "report.json");

  try {
    mkdirSync(repoDir);
    mkdirSync(baseDir);
    copyFileSync(new URL("./default.json", import.meta.url), join(repoDir, "renovate.json"));

    const allPlugins = [...urlCases, ...npmCases].map((c) => c.plugin);
    writeFileSync(join(repoDir, "dprint.json"), JSON.stringify({ plugins: allPlugins }, null, 2));

    for (const filename of patternFilenames.slice(1)) {
      writeFileSync(
        join(repoDir, filename),
        JSON.stringify({ plugins: ["npm:@dprint/json@0.24.0"] }, null, 2),
      );
    }

    const result = spawnSync(
      "renovate",
      [
        "--platform=local",
        "--dry-run=extract",
        "--require-config=required",
        "--config-validation-error=true",
        "--onboarding=false",
        `--base-dir=${baseDir}`,
        "--report-type=file",
        `--report-path=${reportPath}`,
      ],
      {
        cwd: repoDir,
        encoding: "utf8",
      },
    );

    assert.strictEqual(
      result.status,
      0,
      `renovate extract failed (status=${result.status}, error=${
        result.error?.message ?? "none"
      }):\n${result.stdout}\n${result.stderr}`,
    );

    const report = JSON.parse(readFileSync(reportPath, "utf8")) as RenovateReport;
    const entries = report.repositories?.local?.packageFiles?.regex ?? [];

    const byFile = new Map<string, ExtractedDep[]>();
    for (const entry of entries) {
      const existing = byFile.get(entry.packageFile) ?? [];
      existing.push(...entry.deps);
      byFile.set(entry.packageFile, existing);
    }
    return byFile;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

const extractedByFile = runRenovateExtract();

test("Given URL extracts expected depName, currentValue, datasource, and depType", async (t) => {
  const deps = extractedByFile.get("dprint.json") ?? [];
  for (const expected of urlCases) {
    await t.test(expected.plugin, () => {
      const matches = deps.filter((d) => d.replaceString === `"${expected.plugin}"`);
      assert.strictEqual(matches.length, 1);
      const [dep] = matches;
      assert.strictEqual(dep.depName, expected.depName);
      assert.strictEqual(dep.currentValue, expected.currentValue);
      assert.strictEqual(dep.datasource, expected.datasource);
      assert.strictEqual(dep.depType, "dprint-plugin");
    });
  }
});

test("Given npm specifier extracts expected depName, currentValue, datasource, and depType", async (t) => {
  const deps = extractedByFile.get("dprint.json") ?? [];
  for (const expected of npmCases) {
    await t.test(expected.plugin, () => {
      const matches = deps.filter((d) => d.replaceString === `"${expected.plugin}"`);
      assert.strictEqual(matches.length, 1);
      const [dep] = matches;
      assert.strictEqual(dep.depName, expected.depName);
      assert.strictEqual(dep.currentValue, expected.currentValue);
      assert.strictEqual(dep.datasource, expected.datasource);
      assert.strictEqual(dep.depType, "dprint-plugin");
    });
  }
});

test("No duplicate or unexpected extractions occur in dprint.json", () => {
  const deps = extractedByFile.get("dprint.json") ?? [];
  assert.strictEqual(deps.length, urlCases.length + npmCases.length);
});

test("All configured dprint config filenames are matched", async (t) => {
  for (const filename of patternFilenames) {
    await t.test(filename, () => {
      const deps = extractedByFile.get(filename) ?? [];
      assert.ok(deps.length > 0, `Expected dependencies extracted from ${filename}`);
    });
  }
});

test("Package rules provide replacement mappings for transferred plugins", () => {
  const expectedReplacements = [
    {
      oldName: "@kachick/dprint-plugin-kdl",
      newName: "@dprint/kdl",
      version: "0.4.3",
    },
    {
      oldName: "@kachick/dprint-plugin-typstyle",
      newName: "@dprint/typstyle",
      version: "0.5.3",
    },
    {
      oldName: "@kachick/dprint-plugin-nix",
      newName: "@dprint/nix",
      version: "0.1.2",
    },
    {
      oldName: "@kachick/dprint-plugin-sh",
      newName: "@dprint/shuck",
      version: "0.2.2",
    },
    {
      oldName: "@dprint/sh",
      newName: "@dprint/shuck",
      version: "0.2.2",
    },
  ];

  for (const expected of expectedReplacements) {
    const rule = renovateDefault.packageRules?.find((r: { matchPackageNames?: string[] }) =>
      r.matchPackageNames?.includes(expected.oldName)
    );
    assert.ok(rule, `Rule for ${expected.oldName} should exist`);
    assert.deepStrictEqual(rule.matchDatasources, ["npm"]);
    assert.strictEqual(rule.replacementName, expected.newName);
    assert.strictEqual(rule.replacementVersion, expected.version);
  }
});

test("Package rules disable minimumReleaseAge for dprint plugin replacements", () => {
  const rule = renovateDefault.packageRules?.find((r: { matchUpdateTypes?: string[] }) =>
    r.matchUpdateTypes?.includes("replacement")
  );
  assert.ok(rule, "Rule disabling minimumReleaseAge for replacements should exist");
  assert.deepStrictEqual(rule.matchManagers, ["custom.regex"]);
  assert.deepStrictEqual(rule.matchDepTypes, ["dprint-plugin"]);
  assert.strictEqual(rule.minimumReleaseAge, null);
});

test("All custom managers set depTypeTemplate to dprint-plugin", () => {
  for (const manager of renovateDefault.customManagers) {
    assert.strictEqual(manager.depTypeTemplate, "dprint-plugin");
  }
});
