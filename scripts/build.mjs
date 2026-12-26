import {
  access,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  readPinned,
  project,
  buildOttRuleset,
  loadStreamingHosts,
} from "./filter-build.mjs";
import { indexPlacements } from "./placements.mjs";

const execFileAsync = promisify(execFile);
const root = await realpath(fileURLToPath(new URL("../", import.meta.url)));
process.chdir(root);

const dist = path.join(root, "dist");
const previous = path.join(root, ".build-previous");
const compiled = path.join(root, ".compiled");

const ALLOWLISTED_FILES = new Set([
  "manifest.json",
  "worker.js",
  "main-world.js",
  "content.js",
  "model.js",
  "placements.js",
  "transaction.js",
  "ui.js",
  "popup.html",
  "options.html",
  "ui.css",
  "catalog.json",
  "placements.json",
  "COPYING.txt",
  "THIRD-PARTY.txt",
  "icons/16.png",
  "icons/32.png",
  "icons/48.png",
  "icons/128.png",
]);

const WAR_ALLOWED_EXTS = new Set([
  ".js",
  ".txt",
  ".json",
  ".css",
  ".gif",
  ".xml",
  ".mp4",
]);

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function owned(p) {
  if (
    path.dirname(await realpath(p)) !== root ||
    !(await exists(path.join(p, "manifest.json")))
  )
    throw Error("Unexpected output directory " + p);
  const m = JSON.parse(await readFile(path.join(p, "manifest.json"), "utf8"));
  if (m.name !== "AdBlocker" && m.name !== "Stillframe")
    throw Error("Unrelated output directory.");
}

async function cleanStaleBuildDirs() {
  for (const dir of [previous, compiled]) {
    if (await exists(dir)) {
      if (dir === previous && (await exists(path.join(dir, "manifest.json")))) {
        await owned(dir);
      }
      await rm(dir, { recursive: true, force: true });
    }
  }
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (
      entry.isDirectory() &&
      entry.name.startsWith(".build-") &&
      entry.name !== ".build-previous"
    ) {
      await rm(path.join(root, entry.name), { recursive: true, force: true });
    }
  }
}

async function walkFiles(dir, base = dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(full, base)));
    } else {
      files.push(path.relative(base, full).replace(/\\/g, "/"));
    }
  }
  return files;
}

async function validateOutputDir(dir) {
  const manifest = JSON.parse(
    await readFile(path.join(dir, "manifest.json"), "utf8"),
  );
  if (manifest.name !== "AdBlocker") {
    throw Error("Invalid manifest name in output directory.");
  }

  // Strip OS junk if accidentally copied, then strictly validate all remaining files.
  for (const junk of [".DS_Store", "Thumbs.db"]) {
    const allBefore = await walkFiles(dir);
    for (const rel of allBefore) {
      if (path.basename(rel) === junk) {
        await rm(path.join(dir, rel), { force: true });
      }
    }
  }
  if (await exists(path.join(dir, "_metadata"))) {
    await rm(path.join(dir, "_metadata"), { recursive: true, force: true });
  }

  const rulePaths = new Set(
    (manifest.declarative_net_request?.rule_resources ?? []).map((r) => r.path),
  );
  const files = await walkFiles(dir);
  const fileSet = new Set(files);

  const requiredEntries = [
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    manifest.options_ui?.page,
    ...rulePaths,
    ...ALLOWLISTED_FILES,
  ].filter(Boolean);

  for (const req of requiredEntries) {
    if (!fileSet.has(req)) {
      throw Error("Missing required production file in output: " + req);
    }
  }

  let warCount = 0;
  for (const rel of files) {
    if (
      rel.includes("_metadata") ||
      rel.startsWith("tests/") ||
      rel.startsWith("docs/") ||
      rel.endsWith(".ts") ||
      rel.endsWith(".map") ||
      rel.endsWith(".DS_Store") ||
      rel.endsWith("Thumbs.db")
    ) {
      throw Error("Forbidden non-production file in output: " + rel);
    }
    if (ALLOWLISTED_FILES.has(rel)) continue;
    if (rulePaths.has(rel)) continue;
    if (rel.startsWith("war/")) {
      const ext = path.extname(rel).toLowerCase();
      if (!WAR_ALLOWED_EXTS.has(ext)) {
        throw Error("Unexpected war/ stub extension in output: " + rel);
      }
      warCount++;
      continue;
    }
    throw Error("Unexpected file in output directory: " + rel);
  }

  if (
    (manifest.web_accessible_resources ?? []).some((w) =>
      w.resources?.includes("war/*"),
    ) &&
    warCount === 0
  ) {
    throw Error("Manifest declares war/* resources but no war/ stubs exist.");
  }
}

if (process.argv.includes("--clean")) {
  await cleanStaleBuildDirs();
  if (await exists(dist)) {
    if (await exists(path.join(dist, "manifest.json"))) await owned(dist);
    await rm(dist, { recursive: true, force: true });
  }
  console.log("Cleaned Stillframe build artifacts.");
  process.exit(0);
}

const stage = await mkdtemp(path.join(root, ".build-"));
try {
  // 1. Compile TypeScript directly into staging directory so no .compiled/ remains.
  const tscBin = path.join(root, "node_modules", "typescript", "bin", "tsc");
  try {
    await execFileAsync(process.execPath, [
      tscBin,
      "-p",
      "tsconfig.json",
      "--outDir",
      stage,
    ]);
  } catch (e) {
    if (e.stdout) process.stdout.write(e.stdout);
    if (e.stderr) process.stderr.write(e.stderr);
    throw e;
  }

  // 2. Copy static extension assets (manifest, HTML, CSS, icons, war/*).
  await cp("public", stage, { recursive: true });

  // 3. Build DNR rulesets (easylist, easyprivacy, ott-video) strictly scoped to OTT + YouTube hosts.
  const streamingHosts = loadStreamingHosts();
  const modelSource = await readFile("src/model.ts", "utf8");
  const modelMatch = /export const STREAMING_HOSTS = (\[[\s\S]*?\]);/.exec(modelSource);
  if (!modelMatch) throw Error("Could not locate STREAMING_HOSTS in src/model.ts.");
  const modelHosts = JSON.parse(
    modelMatch[1].replace(/,\s*]/g, "]"),
  )
    .map((h) => h.toLowerCase())
    .sort();
  if (JSON.stringify(modelHosts) !== JSON.stringify(streamingHosts)) {
    throw Error("src/model.ts STREAMING_HOSTS is out of sync with filters/streaming-hosts.json.");
  }
  const contentSource = await readFile("src/content.ts", "utf8");
  const contentMatch = /const STREAMING_HOSTS = (\[[\s\S]*?\]);/.exec(contentSource);
  if (!contentMatch) throw Error("Could not locate STREAMING_HOSTS in src/content.ts.");
  const contentHosts = JSON.parse(contentMatch[1].replace(/,\s*]/g, "]"))
    .map((h) => h.toLowerCase())
    .sort();
  if (JSON.stringify(contentHosts) !== JSON.stringify(streamingHosts)) {
    throw Error("src/content.ts STREAMING_HOSTS is out of sync with filters/streaming-hosts.json.");
  }

  const sources = JSON.parse(await readFile("vendor/sources.json", "utf8"));
  const counts = {};
  const projection = {};
  await mkdir(path.join(stage, "rules"), { recursive: true });

  for (const group of ["easylist", "easyprivacy"]) {
    const load = (kind) => {
      const name = group + "-" + kind + ".json";
      return readPinned("vendor/" + name, sources.hashes[name]);
    };
    const { rules, report } = project(
      await load("main"),
      await load("regex"),
      group,
      streamingHosts,
    );
    const regexCount = rules.filter((r) => r.condition?.regexFilter).length;
    if (regexCount > 1000) {
      throw Error(`${group} exceeds 1000 regex rules (${regexCount}).`);
    }
    await writeFile(
      path.join(stage, "rules", group + ".json"),
      JSON.stringify(rules),
    );
    counts[group] = rules.length;
    projection[group] = report;
  }

  const ottResult = await buildOttRuleset(undefined, streamingHosts);
  const ottRules = Array.isArray(ottResult) ? ottResult : ottResult?.rules;
  if (!Array.isArray(ottRules) || !ottRules.length) {
    throw Error("buildOttRuleset() returned an empty or invalid ruleset.");
  }
  const ottRegexCount = ottRules.filter((r) => r.condition?.regexFilter).length;
  if (ottRegexCount > 1000) {
    throw Error(`ott-video exceeds 1000 regex rules (${ottRegexCount}).`);
  }
  await writeFile(
    path.join(stage, "rules", "ott-video.json"),
    JSON.stringify(ottRules),
  );
  counts["ott-video"] = ottRules.length;
  if (!Array.isArray(ottResult) && ottResult?.report) {
    projection["ott-video"] = ottResult.report;
  }

  const defaultStaticCount = (counts.easylist ?? 0) + (counts["ott-video"] ?? 0);
  if (defaultStaticCount > 30000) {
    throw Error(
      `Default enabled static rules (${defaultStaticCount}) exceed MV3 30,000 guarantee.`,
    );
  }

  // 4. Build cosmetic placement index.
  const placements = {};
  for (const line of (await readFile("filters/placements.txt", "utf8")).split(
    /\r?\n/,
  )) {
    if (!line || line.startsWith("!")) continue;
    const [domain, selector, ...extra] = line.split("##");
    if (
      !/^[a-z0-9.-]+$/.test(domain) ||
      !selector ||
      extra.length ||
      /[{};]/.test(selector)
    )
      throw Error("Invalid placement " + line);
    (placements[domain] ??= []).push(selector);
  }
  const specific = await readPinned(
    "vendor/easylist-specific.json",
    sources.hashes["easylist-specific.json"],
  );
  const { index } = indexPlacements(specific, placements);
  const streamingIndex = Object.create(null);
  let sites = 0;
  let assignmentCount = 0;
  for (const [domain, entry] of Object.entries(index)) {
    if (!streamingHosts.some((h) => domain === h || domain.endsWith("." + h))) {
      continue;
    }
    streamingIndex[domain] = entry;
    if (entry.hide.length) {
      sites++;
      assignmentCount += entry.hide.length;
    }
  }
  const generic = await readPinned(
    "vendor/easylist-slots.json",
    sources.hashes["easylist-slots.json"],
  );
  await writeFile(
    path.join(stage, "placements.json"),
    JSON.stringify({ specific: streamingIndex, generic }),
  );
  await writeFile(
    path.join(stage, "catalog.json"),
    JSON.stringify(
      {
        ...sources,
        counts,
        projection,
        placementSites: sites,
        placementAssignments: assignmentCount,
      },
      null,
      2,
    ),
  );
  await cp("vendor/COPYING", path.join(stage, "COPYING.txt"));
  await cp("THIRD-PARTY.md", path.join(stage, "THIRD-PARTY.txt"));

  // 5. Strict allowlist validation on staged output before swapping into dist/.
  await validateOutputDir(stage);

  // 6. Atomic swap into dist/ and remove all temporary/stale build folders.
  if (await exists(previous)) {
    await owned(previous);
    await rm(previous, { recursive: true, force: true });
  }
  if (await exists(dist)) {
    await owned(dist);
    await rename(dist, previous);
  }
  try {
    await rename(stage, dist);
  } catch (e) {
    if (await exists(previous)) await rename(previous, dist);
    throw e;
  }
  await cleanStaleBuildDirs();
  await validateOutputDir(dist);
  console.log("Built AdBlocker", counts);
} finally {
  if (await exists(stage)) {
    await rm(stage, { recursive: true, force: true });
  }
}
