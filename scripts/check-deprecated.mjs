import { resolve } from "node:path";
import ts from "typescript-deprecation";

const configPath = resolve(process.argv[2] ?? "tsconfig.json");
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
if (configFile.error) {
  process.stderr.write(
    `${ts.flattenDiagnosticMessageText(configFile.error.messageText, "\n")}\n`,
  );
  process.exitCode = 1;
} else {
  const config = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    resolve(configPath, ".."),
    undefined,
    configPath,
  );
  if (config.errors.length > 0) {
    process.stderr.write(
      ts.formatDiagnosticsWithColorAndContext(config.errors, {
        getCurrentDirectory: ts.sys.getCurrentDirectory,
        getCanonicalFileName: (file) => file,
        getNewLine: () => ts.sys.newLine,
      }),
    );
    process.exitCode = 1;
  } else {
    const host = {
      getScriptFileNames: () => config.fileNames,
      getScriptVersion: () => "0",
      getScriptSnapshot: (file) => {
        const content = ts.sys.readFile(file);
        return content === undefined
          ? undefined
          : ts.ScriptSnapshot.fromString(content);
      },
      getCurrentDirectory: ts.sys.getCurrentDirectory,
      getCompilationSettings: () => config.options,
      getDefaultLibFileName: ts.getDefaultLibFilePath,
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
      readDirectory: ts.sys.readDirectory,
      directoryExists: ts.sys.directoryExists,
      getDirectories: ts.sys.getDirectories,
    };
    const service = ts.createLanguageService(host);
    try {
      const diagnostics = config.fileNames.flatMap((file) =>
        service
          .getSuggestionDiagnostics(file)
          .filter(
            (diagnostic) =>
              diagnostic.reportsDeprecated === true ||
              diagnostic.code === 6385 ||
              diagnostic.code === 6387,
          ),
      );
      if (diagnostics.length > 0) {
        process.stderr.write(
          ts.formatDiagnosticsWithColorAndContext(diagnostics, {
            getCurrentDirectory: ts.sys.getCurrentDirectory,
            getCanonicalFileName: (file) => file,
            getNewLine: () => ts.sys.newLine,
          }),
        );
        process.exitCode = 1;
      }
    } finally {
      service.dispose();
    }
  }
}
