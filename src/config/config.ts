import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "@iarna/toml";
import { minimatch } from "minimatch";
import { z } from "zod";

const provider = z.enum([
  "openai",
  "openrouter",
  "anthropic",
  "ollama",
  "llamacpp",
  "vllm",
  "lmstudio",
  "custom",
]);
const schema = z
  .object({
    grouping: z.enum(["atomic", "monorepo", "single"]).default("monorepo"),
    style: z
      .enum(["simple", "conventional", "bracket"])
      .default("conventional"),
    detail: z.enum(["short", "medium", "detailed"]).default("medium"),
    lang: z.string().min(1).default("en"),
    auto_push: z.boolean().default(false),
    ai: z
      .object({
        provider: provider.default("openai"),
        model: z.string().min(1).default("gpt-4o-mini"),
        base_url: z.url().optional(),
        api_key: z.string().optional(),
        api_key_env: z.string().min(1).optional(),
        temperature: z.number().min(0).max(2).default(0.2),
      })
      .prefault({}),
    discovery: z
      .object({
        max_depth: z.number().int().min(0).default(5),
        excluded_directories: z
          .array(z.string())
          .default([
            "dist",
            "build",
            "node_modules",
            "examples",
            "fixtures",
            "benchmarks",
            "vendor",
            "__mocks__",
            "testdata",
          ]),
        ignore_patterns: z.array(z.string()).default([]),
      })
      .prefault({}),
    ignore: z
      .object({
        exclude_paths: z.array(z.string()).default([]),
        omit_diff_paths: z.array(z.string()).default([]),
      })
      .prefault({}),
    diff: z
      .object({
        max_diff_chars: z.number().int().positive().default(32000),
        max_single_file_chars: z.number().int().positive().default(6000),
        enable_map_reduce: z.boolean().default(false),
        ignore_diff_patterns: z.array(z.string()).default([]),
      })
      .prefault({}),
    atomic: z
      .object({
        group_lockfiles: z.boolean().default(true),
        group_i18n: z.boolean().default(true),
        group_tests: z.boolean().default(false),
        i18n_directories: z
          .array(z.string())
          .default(["locales", "i18n", "translations", "lang", "messages"]),
      })
      .prefault({}),
    scopes: z
      .array(z.object({ path: z.string().min(1), scope: z.string().min(1) }))
      .default([]),
  })
  .superRefine((config, ctx) => {
    if (config.ai.provider === "custom" && !config.ai.base_url) {
      ctx.addIssue({
        code: "custom",
        path: ["ai", "base_url"],
        message: "Custom providers require base_url.",
      });
    }
  });

export type Config = z.infer<typeof schema>;

export type ConfigOverrides = {
  grouping?: Config["grouping"];
  style?: Config["style"];
  detail?: Config["detail"];
  lang?: string;
  auto_push?: boolean;
  ai?: Partial<Config["ai"]>;
};

const providerKeys: Partial<Record<Config["ai"]["provider"], string>> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

export function resolveConfig(
  content: string,
  env: NodeJS.ProcessEnv = process.env,
  overrides: ConfigOverrides = {},
): Config {
  const raw = parse(content) as Record<string, unknown>;
  if (
    raw.ai !== undefined &&
    (typeof raw.ai !== "object" || raw.ai === null || Array.isArray(raw.ai))
  ) {
    throw new Error("Invalid AI configuration.");
  }
  const rawAi = raw.ai && typeof raw.ai === "object" ? raw.ai : {};
  const envAi = {
    ...(env.BITCOMMIT_PROVIDER !== undefined && {
      provider: env.BITCOMMIT_PROVIDER,
    }),
    ...(env.BITCOMMIT_MODEL !== undefined && { model: env.BITCOMMIT_MODEL }),
    ...(env.BITCOMMIT_BASE_URL !== undefined && {
      base_url: env.BITCOMMIT_BASE_URL,
    }),
  };
  const resolved = {
    ...raw,
    ...(env.BITCOMMIT_GROUPING !== undefined && {
      grouping: env.BITCOMMIT_GROUPING,
    }),
    ...(env.BITCOMMIT_STYLE !== undefined && { style: env.BITCOMMIT_STYLE }),
    ...(env.BITCOMMIT_DETAIL !== undefined && { detail: env.BITCOMMIT_DETAIL }),
    ...(env.BITCOMMIT_LANG !== undefined && { lang: env.BITCOMMIT_LANG }),
    ...overrides,
    ai: { ...rawAi, ...envAi, ...overrides.ai },
  };
  const intermediate = schema.parse(resolved);
  const keyName = intermediate.ai.api_key_env;
  const providerKey = providerKeys[intermediate.ai.provider];
  const apiKey =
    overrides.ai?.api_key ??
    env.BITCOMMIT_API_KEY ??
    (keyName ? env[keyName] : undefined) ??
    (providerKey ? env[providerKey] : undefined) ??
    intermediate.ai.api_key;
  return schema.parse({
    ...resolved,
    ai: {
      ...rawAi,
      ...envAi,
      ...overrides.ai,
      ...(apiKey !== undefined && { api_key: apiKey }),
    },
  });
}

export function parseConfig(content: string): Config {
  return schema.parse(parse(content));
}

export async function loadConfig(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
  overrides: ConfigOverrides = {},
): Promise<Config> {
  const file = await open(
    join(root, ".bitcommit", "config.toml"),
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );
  try {
    if (!(await file.stat()).isFile())
      throw new Error("Configuration must be a regular file.");
    return resolveConfig(await file.readFile("utf8"), env, overrides);
  } finally {
    await file.close();
  }
}

export function maskConfig(config: Config): Config {
  return {
    ...config,
    ai: {
      ...config.ai,
      ...(config.ai.api_key !== undefined && { api_key: "[REDACTED]" }),
    },
  };
}

export function excludedFromPlanning(
  path: string,
  patterns: string[],
): boolean {
  const parts = path.split("/");
  return patterns.some((rawPattern) => {
    const pattern = rawPattern.replace(/\/+$/, "");
    if (!pattern) return false;
    const options = { dot: true, nonegate: true, nocomment: true };
    if (!pattern.includes("/")) {
      return parts.some((part) => minimatch(part, pattern, options));
    }
    return parts.some((_, index) =>
      minimatch(parts.slice(0, index + 1).join("/"), pattern, options),
    );
  });
}

export function excludedProject(
  path: string,
  config: Config["discovery"],
): boolean {
  const parts = path === "." ? [] : path.split("/");
  return (
    parts.length > config.max_depth ||
    config.excluded_directories.some((entry) =>
      entry.includes("/")
        ? path === entry || path.startsWith(`${entry}/`)
        : parts.includes(entry),
    ) ||
    config.ignore_patterns.some(
      (pattern) =>
        minimatch(path, pattern, { dot: true }) ||
        minimatch(`${path}/`, pattern, { dot: true }),
    )
  );
}

export const configSections: Record<string, string> = {
  general: `# BitCommit configuration examples v1\n# grouping = "monorepo" # atomic | monorepo | single\n# style = "conventional" # simple | conventional | bracket\n# detail = "medium" # short | medium | detailed\n# lang = "en"\n# auto_push = false`,
  ai: `# AI provider settings\n# [ai]\n# provider = "openai"\n# model = "gpt-4o-mini"\n# base_url = "https://api.openai.com/v1"\n# api_key_env = "OPENAI_API_KEY"\n# api_key = ""\n# temperature = 0.2`,
  discovery: `# Project discovery settings\n# [discovery]\n# max_depth = 5\n# excluded_directories = ["dist", "build", "node_modules", "examples", "fixtures", "benchmarks", "vendor", "__mocks__", "testdata"]\n# ignore_patterns = ["examples/**", "vendor/**"]`,
  ignore: `# Planning and diff exclusions\n# [ignore]\n# exclude_paths = []\n# omit_diff_paths = []`,
  diff: `# Diff budget settings\n# [diff]\n# max_diff_chars = 32000\n# max_single_file_chars = 6000\n# enable_map_reduce = false\n# ignore_diff_patterns = []`,
  atomic: `# Atomic grouping settings\n# [atomic]\n# group_lockfiles = true\n# group_i18n = true\n# group_tests = false\n# i18n_directories = ["locales", "i18n", "translations", "lang", "messages"]`,
  scopes: `# Project scope overrides\n# [[scopes]]\n# path = "services/auth-worker"\n# scope = "auth"`,
};

export const configTemplate = `${Object.values(configSections).join("\n\n")}\n`;
