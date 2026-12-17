import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function createGitRepository(): Promise<{
  path: string;
  cleanup: () => Promise<void>;
}> {
  const path = await mkdtemp(join(tmpdir(), "bitcommit-test-"));
  execFileSync("git", ["init", "-q", path], {
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
    },
  });
  execFileSync("git", ["-C", path, "config", "user.name", "BitCommit Test"]);
  execFileSync("git", [
    "-C",
    path,
    "config",
    "user.email",
    "test@example.invalid",
  ]);
  return { path, cleanup: () => rm(path, { recursive: true, force: true }) };
}
