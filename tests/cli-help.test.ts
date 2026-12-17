import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const version = JSON.parse(readFileSync("package.json", "utf8"))
  .version as string;
function run(...args: string[]) {
  return spawnSync(
    process.execPath,
    ["--import", "tsx", "src/index.ts", ...args],
    { encoding: "utf8" },
  );
}

it("shows the version, global options and available commands when invoked without arguments", () => {
  const result = run();
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(`BitCommit ${version}\nUsage: bitcommit`);
  expect(result.stdout).toContain("Options:");
  expect(result.stdout.indexOf("--version")).toBeLessThan(
    result.stdout.indexOf("--help"),
  );
  expect(result.stdout.indexOf("--help")).toBeLessThan(
    result.stdout.indexOf("--format"),
  );
  expect(result.stdout.indexOf("--format")).toBeLessThan(
    result.stdout.indexOf("--json"),
  );
  expect(result.stdout).toContain("Commands:");
  for (const command of [
    "init",
    "check",
    "exclude",
    "plan",
    "apply",
    "run",
    "mcp",
  ]) {
    expect(result.stdout).toContain(command);
  }
});

it("reports exclude as not implemented", () => {
  const result = run("exclude", "example", "--json");
  expect(result.status).toBe(1);
  expect(JSON.parse(result.stdout).error.code).toBe("NOT_IMPLEMENTED");
});

it("uses the package version and displays command-specific help", () => {
  expect(run("-v").stdout.trim()).toBe(version);
  const help = run("init", "--help");
  expect(help.status).toBe(0);
  expect(help.stdout).toContain("--force");
});

it("treats the help command like --help without listing it", () => {
  const command = run("help");
  const option = run("--help");
  expect(command.status).toBe(0);
  expect(command.stdout).toBe(option.stdout);
  expect(command.stdout).not.toMatch(/^\s+help\s/m);
});
