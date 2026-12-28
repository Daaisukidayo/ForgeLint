# Configuration

Run `npx forgelint init` in the bot directory to create a configuration file. ForgeLint keeps an existing file intact.

1. [File Discovery](#file-discovery)
2. [Project Options](#project-options)
3. [Function Discovery](#function-discovery)
4. [Rule Settings](#rule-settings)

## File Discovery

To use a different file, pass the same `--config` path to both `init` and the check.

```bash
npx forgelint init --config ./lint.config.js
npx forgelint --config ./lint.config.js
```

ForgeLint searches the working directory and its parents up to the nearest directory containing `package.json`. In each directory it checks `forgelint.config.js` first, then its CommonJS and ES module variants. The generated file uses the module syntax of the project or the explicitly selected file.

Relative paths in the configuration resolve from its directory. Explicit CLI paths resolve from the directory where you run the command and replace `include` for that run. Without a configuration file, the working directory is the project root.

When scanning a directory, ForgeLint skips `node_modules`, hidden entries and TypeScript declaration files. It also skips `dist`, `build`, `docs` and `coverage` at the top level of each search. A nested directory such as `commands/docs` is still scanned.

## Project Options

Omit any setting to use its default. Each list accepts a single string or an array of strings.

| Option | Type | Default | Description |
|---|---|---|---|
| `include` | String or list | `"."` | Files and directories to check. |
| `exclude` | String or list | `[]` | Additional names or relative paths to skip during directory searches. |
| `properties` | String or list | `["code"]` | Properties containing ForgeScript strings. |
| `functions` | String or list | `[]` | Directories containing custom functions. |
| `natives` | String or list | `[]` | Directories containing native functions. |
| `extensions` | String or list | Automatic | Extension packages that provide functions and events. |
| `known` | String or list | `[]` | Function names to recognize without a signature. |
| `rules` | `RuleSettings` | `{}` | Overrides for the [default rule severities](rules.md). |
| `indent` | Positive integer or `"tab"` | Automatic | Indentation per level. See [formatting](formatting.md). |
| `alignToKey` | `boolean` | `true` | Indent code relative to its property. |

```js
const { defineConfig } = require("forge.lint")

module.exports = defineConfig({
    include: ["commands", "functions", "natives"],
    exclude: ["tests", "commands/legacy"],
    properties: ["code", "onError"],
    functions: "./functions",
    natives: "./natives",
    known: ["$dailyReward"],
    rules: {
        "function-case": "info",
        "unused-variable": "warning",
        "glued-name": "error"
    },
    indent: 4
})
```

An exclusion such as `tests` matches that name anywhere. A path such as `commands/legacy` matches that directory and its descendants. Use forward slashes in these paths. If your compiler writes to a directory such as `out`, exclude it to avoid checking the generated files alongside their sources.

## Function Discovery

ForgeLint discovers installed dependencies that declare ForgeScript and reads their native functions and event handlers. Use `extensions` to select specific packages. Set it to `[]` to disable automatic extension discovery.

```js
module.exports = {
    extensions: ["@tryforge/forge.db", "forge.timers"]
}
```

ForgeLint loads `.js` modules in configured function directories. It can also extract declarations from source files in `include` without executing those files. Include your TypeScript sources so their declarations are available to the linter.

Use `known` for functions generated at runtime. The leading dollar sign is optional. ForgeLint recognizes these names without validating their arguments.

> [!WARNING]
> Loading a configuration file, an extension module or a JavaScript function can run its top-level code. Use the [editor API](integration.md) with supplied metadata to inspect source text without loading project modules.

## Rule Settings

Set a rule to `"error"`, `"warning"`, `"info"` or `"off"`. A setting changes the severity for that rule throughout the project. Use [inline directives](rules.md#inline-directives) for individual exceptions.

To apply the same rules to a ForgeScript client, pass the overrides to `new ForgeLint({ rules })` when registering the extension.
