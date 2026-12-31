# Editor and Programmatic Integration

1. [Editor API](#editor-api)
2. [Result Format](#result-format)
3. [Node.js Projects](#nodejs-projects)
4. [Registered Clients](#registered-clients)

## Editor API

Install `forge.lint` and import `forge.lint/core` to work directly with source text. This entry point has no runtime dependency on ForgeScript, Discord or the filesystem.

Create a `FunctionRegistry` from the `metadata/functions.json` files supplied by ForgeScript and each extension. Use the exact source name `"ForgeScript"` for built-in functions. When a package overrides a built-in function, register the override first or call `registry.add(entry, true)`.

The following example uses a small inline metadata sample so you can run it without a network connection.

```js
const { Formatter, FunctionRegistry, Linter, checkScript, fromMetadata } = require("forge.lint/core")

const metadata = [
    { name: "$authorID" },
    { name: "$ping" }
]

const registry = new FunctionRegistry(metadata.map((fn) => fromMetadata(fn, "ForgeScript")))
const linter = new Linter(registry)
const formatter = new Formatter(registry, 4)
const text = 'module.exports = { code: "$AUTHORID $pign" }'

const { problems, edits, formatted } = checkScript(text, linter, formatter)
console.log(problems)
console.log(formatted ?? text)
```

The formatter changes `$AUTHORID` to `$authorID`. The linter suggests `$ping` for `$pign` and leaves the unknown name unchanged.

Sharing a registry allows the linter and formatter to reuse the same parse result. Supply a set of valid events and a ForgeScript version to enable event and version-specific checks.

```js
const events = new Set(["messageCreate", "guildMemberAdd"])
const configured = new Linter(registry, { "function-case": "off" }, events, "2.8.0")
const result = checkScript(text, configured, formatter, { properties: ["code", "onError"] })
```

## Result Format

| Field | Description |
|---|---|
| `problems` | Problems in source order. Each includes a rule, severity, message and position. |
| `edits` | Formatting replacements with `start`, `end` and `text`. |
| `formatted` | Complete updated text, or `undefined` if no formatting changes are needed. |

Offsets count UTF-16 code units from zero. The end offset is exclusive. Lines and columns start at one. File checks use positions in the original JavaScript or TypeScript source, including escape sequences. A bracket diagnostic can include a separate `fix` edit.

Use `linter.lint(code)` and `formatter.format(code)` for a standalone ForgeScript block. Both operate on the supplied string.

## Node.js Projects

The main `forge.lint` entry point uses the project's installed ForgeScript package. Use `Project` to discover files and load function definitions.

```js
const { Project, Reporter } = require("forge.lint")

const reporter = new Reporter()
const project = new Project({ include: ["commands"] })
const reports = project.check()
const errors = reporter.print(reports, project.functions.functions.length, project.notes)
process.exitCode = errors ? 1 : 0
```

`Project.check()` computes changes in memory. Call `Project.write(reports)` to write the formatted files. Run the check again after writing to refresh problem positions.

## Registered Clients

Use `ForgeLint.of(client).check(client)` to inspect the code registered on a client with the extension installed. This also works when `check: false` disables automatic linting.

For code generated at runtime, the extension reports positions relative to the registered block. If the block matches a literal in its source file, the extension reports file positions instead.
