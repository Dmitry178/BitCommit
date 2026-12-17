import { execFileSync, spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { failure } from "../src/errors.js";
import { renderResult } from "../src/output.js";
import { createGitRepository } from "./helpers/git.js";
import { createMockServer } from "./helpers/http.js";

describe("foundation", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterEach(async () => {
    await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
  });

  it("renders structured errors", () => {
    const result = failure("plan", "NOT_IMPLEMENTED", "Not implemented.");
    expect(JSON.parse(renderResult(result, "json"))).toEqual(result);
    expect(renderResult(result, "text")).toBe(
      "NOT_IMPLEMENTED: Not implemented.",
    );
  });

  it("creates an isolated Git repository", async () => {
    const repo = await createGitRepository();
    cleanups.push(repo.cleanup);
    expect(
      execFileSync(
        "git",
        ["-C", repo.path, "rev-parse", "--is-inside-work-tree"],
        { encoding: "utf8" },
      ).trim(),
    ).toBe("true");
  });

  it("serves mock provider responses without credentials", async () => {
    const server = await createMockServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
    });
    cleanups.push(server.close);
    expect(await (await fetch(server.url)).json()).toEqual({ ok: true });
  });

  it("does not execute unfinished commands", () => {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "src/index.ts", "apply", "--json"],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout).error.code).toBe("NOT_IMPLEMENTED");
  });
});
