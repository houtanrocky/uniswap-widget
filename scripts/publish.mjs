import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [directory, mode] = process.argv.slice(2);
if (!directory || !["--check", "--publish"].includes(mode)) {
  throw new Error("Usage: node scripts/publish.mjs <tarball-directory> --check|--publish");
}

function stableVersion(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error(`Expected a stable version, received ${version}`);
  }
  return version.split(".").map(Number);
}

function isNewer(version, latest) {
  const current = stableVersion(version);
  const published = stableVersion(latest);
  const index = current.findIndex((part, i) => part !== published[i]);
  return index !== -1 && current[index] > published[index];
}

const core = "@uniswap-widget/core";
let coreVersion;
const packages = ["core", "react", "vue"].map(binding => {
  const folder = binding === "core" ? binding : binding + "-uniswap";
  const name = "@uniswap-widget/" + binding;
  const { version } = JSON.parse(readFileSync(`packages/${folder}/package.json`, "utf8"));
  stableVersion(version);
  const file = join(directory, `uniswap-widget-${binding}-${version}.tgz`);
  const packed = JSON.parse(execFileSync("tar", ["-xOf", file, "package/package.json"], { encoding: "utf8" }));
  const files = execFileSync("tar", ["-tf", file], { encoding: "utf8" }).split(/\r?\n/);
  if (packed.name !== name || packed.version !== version) throw new Error("Package mismatch: " + file);
  for (const entry of [packed.main, packed.module, packed.types]) {
    if (!entry?.startsWith("./dist/") || !files.includes("package/" + entry.slice(2))) {
      throw new Error(`Missing built entry in ${file}: ${entry}`);
    }
  }
  if (binding === "core") coreVersion = version;
  else if (packed.dependencies?.[core] !== coreVersion) throw new Error("Incorrect core dependency: " + file);
  console.log(`Verified ${name}@${version}`);
  return { name, version, file };
});

if (mode === "--publish") {
  for (const { name, version, file } of packages) {
    const response = await fetch("https://registry.npmjs.org/" + name.replace("/", "%2f"), {
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`Registry lookup failed for ${name}: ${response.status}`);
    const metadata = await response.json();
    if (Object.hasOwn(metadata.versions, version)) {
      console.log(`Skipping published ${name}@${version}`);
      continue;
    }
    if (!isNewer(version, metadata["dist-tags"].latest)) {
      throw new Error(`Refusing to move latest backwards for ${name}@${version}`);
    }
    execFileSync("npm", ["publish", file, "--access", "public", "--provenance", "--ignore-scripts"], {
      stdio: "inherit",
    });
  }
}
