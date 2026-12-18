import { Command, CommanderError, Help, Option } from "commander";
import packageInfo from "../package.json" with { type: "json" };
import { checkCommand } from "./cli/commands/check.js";
import { excludeCommand } from "./cli/commands/exclude.js";
import { includeCommand } from "./cli/commands/include.js";
import { initCommand } from "./cli/commands/init.js";
import { failure } from "./errors.js";
import { renderResult } from "./output.js";
import type { Operation } from "./types.js";

const operations: Operation[] = [
  "init",
  "check",
  "exclude",
  "include",
  "plan",
  "apply",
  "run",
];

function formatFromArgs(args: string[]): "text" | "json" {
  return args.some(
    (arg, index) =>
      arg === "--json" ||
      arg === "--format=json" ||
      (arg === "--format" && args[index + 1] === "json"),
  )
    ? "json"
    : "text";
}

export async function runCli(args: string[]): Promise<number> {
  const program = new Command();
  const format = formatFromArgs(args);
  const operation = args.find((arg): arg is Operation =>
    operations.includes(arg as Operation),
  );
  const isMcp = args.includes("mcp");
  let exitCode = 0;

  program
    .name("bitcommit")
    .version(packageInfo.version, "-v, --version")
    .helpCommand(false)
    .option("--json", "Output a JSON result")
    .addOption(
      new Option("--format <format>", "Output format").choices([
        "text",
        "json",
      ]),
    )
    .configureHelp({
      visibleOptions(command) {
        const options = Help.prototype.visibleOptions.call(this, command);
        if (command !== program) return options;
        const order = ["--version", "--help", "--format", "--json"];
        return options.sort(
          (a, b) => order.indexOf(a.long ?? "") - order.indexOf(b.long ?? ""),
        );
      },
    })
    .exitOverride()
    .configureOutput({ writeErr: () => {} });

  const unavailable = (name: Operation) => () => {
    const result = failure(
      name,
      "NOT_IMPLEMENTED",
      `The ${name} command is not implemented yet.`,
    );
    const stream = format === "json" ? process.stdout : process.stderr;
    stream.write(`${renderResult(result, format)}\n`);
    exitCode = result.exitCode;
  };

  program
    .command("init")
    .description("Initialize repository configuration")
    .option("--force")
    .action(async (options: { force?: boolean }) => {
      const result = await initCommand(process.cwd(), options);
      const stream =
        format === "json" || result.ok ? process.stdout : process.stderr;
      stream.write(`${renderResult(result, format)}\n`);
      exitCode = result.exitCode;
    });
  program
    .command("check")
    .argument("[path]")
    .description("Discover projects")
    .action(async (path?: string) => {
      const result = await checkCommand(process.cwd(), path);
      const stream =
        format === "json" || result.ok ? process.stdout : process.stderr;
      stream.write(
        `${renderResult(result, format, { bold: Boolean(stream.isTTY) && !process.env.NO_COLOR })}\n`,
      );
      exitCode = result.exitCode;
    });
  program
    .command("exclude")
    .argument("<path...>")
    .description("Exclude local paths from Git without changing .gitignore")
    .action(async (paths: string[]) => {
      const result = await excludeCommand(process.cwd(), paths);
      const stream =
        format === "json" || result.ok ? process.stdout : process.stderr;
      stream.write(`${renderResult(result, format)}\n`);
      exitCode = result.exitCode;
    });
  program
    .command("include")
    .argument("<path...>")
    .description("Remove local exclusions and stage ignored files")
    .action(async (paths: string[]) => {
      const result = await includeCommand(process.cwd(), paths);
      const stream =
        format === "json" || result.ok ? process.stdout : process.stderr;
      stream.write(`${renderResult(result, format)}\n`);
      exitCode = result.exitCode;
    });
  program
    .command("plan")
    .description("Generate or revise a commit plan (not implemented)")
    .option("-a, --all")
    .addOption(
      new Option("--mode <mode>").choices(["atomic", "monorepo", "single"]),
    )
    .addOption(
      new Option("--style <style>").choices([
        "simple",
        "conventional",
        "bracket",
      ]),
    )
    .addOption(
      new Option("--detail <detail>").choices(["short", "medium", "detailed"]),
    )
    .option("--lang <language>")
    .action(unavailable("plan"));
  program
    .command("apply")
    .description("Apply approved commits (not implemented)")
    .option("--dry-run")
    .option("--push")
    .action(unavailable("apply"));
  program
    .command("run")
    .description("Run the non-interactive pipeline (not implemented)")
    .option("-a, --all")
    .option("--push")
    .action(unavailable("run"));
  program
    .command("mcp")
    .description("Start the MCP server (not implemented)")
    .action(() => {
      process.stderr.write(
        "NOT_IMPLEMENTED: The MCP server is not implemented yet.\n",
      );
      exitCode = 1;
    });

  program.command("help", { hidden: true }).action(() => {
    program.outputHelp();
  });

  try {
    if (args.length === 0) {
      process.stdout.write(`BitCommit ${packageInfo.version}\n`);
      program.outputHelp();
      return 0;
    }
    await program.parseAsync(args, { from: "user" });
  } catch (error) {
    if (error instanceof CommanderError) {
      if (error.exitCode === 0) return 0;
      if (format === "json" && operation && !isMcp) {
        process.stdout.write(
          `${renderResult(failure(operation, "INVALID_ARGUMENTS", error.message), "json")}\n`,
        );
      } else {
        process.stderr.write(`INVALID_ARGUMENTS: ${error.message}\n`);
      }
      return 1;
    }
    process.stderr.write("INTERNAL_ERROR: An unexpected error occurred.\n");
    return 1;
  }
  return exitCode;
}
