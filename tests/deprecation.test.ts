import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

it("fails on deprecated API usage and accepts the replacement", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bitcommit-deprecation-"));
  try {
    await writeFile(
      join(dir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { strict: true },
        files: ["example.ts"],
      }),
    );
    const file = join(dir, "example.ts");
    const declarations = `declare class Command {\n/** @deprecated Use helpCommand. */\naddHelpCommand(value: boolean): void;\nhelpCommand(value: boolean): void;\n}\n`;
    await writeFile(
      file,
      `${declarations}new Command().addHelpCommand(false);\n`,
    );
    const run = () =>
      spawnSync(
        process.execPath,
        [resolve("scripts/check-deprecated.mjs"), join(dir, "tsconfig.json")],
        { encoding: "utf8" },
      );
    const deprecated = run();
    expect(deprecated.status).toBe(1);
    expect(deprecated.stderr).toContain("deprecated");
    await writeFile(file, `${declarations}new Command().helpCommand(false);\n`);
    expect(run().status).toBe(0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
