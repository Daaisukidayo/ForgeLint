# ForgeLint

A linter and formatter for [ForgeScript](https://github.com/tryforge/ForgeScript) that finds errors in your code before your bot logs in.

<a href="https://github.com/Daaisukidayo/ForgeLint/"><img src="https://img.shields.io/github/package-json/v/Daaisukidayo/ForgeLint/main?label=forge.lint&color=5c16d4" alt="forge.lint"></a>
<a href="https://github.com/tryforge/ForgeScript/"><img src="https://img.shields.io/github/package-json/v/tryforge/ForgeScript/main?label=@tryforge/forgescript&color=5c16d4" alt="@tryforge/forgescript"></a>
<a href="https://discord.gg/yFW5Ju6JP8"><img src="https://img.shields.io/discord/997899472610795580?logo=discord" alt="Discord"></a>

---

## Features

- Detect unknown functions, invalid arguments and misplaced brackets.
- Check command events and variable usage before your bot logs in.
- Format nested calls and restore the declared casing of function names.
- Configure rules for a project or disable individual checks inline.
- Check unsaved editor buffers with `forge.lint/core`.

---

## Contents

1. [Installation](#installation)
2. [Setup](#setup)
   1. [Command Line](#command-line)
   2. [ForgeScript Extension](#forgescript-extension)
3. [Usage](#usage)
   1. [Linting](#linting)
   2. [Formatting](#formatting)
   3. [Disabling Rules](#disabling-rules)
4. [Configuration](#configuration)
5. [Functions](#functions)
6. [Editor Integration](#editor-integration)
7. [Limitations](#limitations)
8. [License](#license)

---

## Installation

The CLI and the extension require **Node.js 22.12** or later and **ForgeScript 2.0.0** or later. Install ForgeLint in your bot's project.

| Release | CLI only | Bot extension |
|---|---|---|
| Stable | `npm i -D forge.lint` | `npm i forge.lint` |
| Development | `npm i -D github:Daaisukidayo/ForgeLint#dev` | `npm i github:Daaisukidayo/ForgeLint#dev` |

Development builds may include breaking changes. If you only need the [editor API](#editor-integration), you can use it without installing ForgeScript.

## Setup

### Command Line

Run ForgeLint from your project directory. A configuration file is optional.

```bash
npx forgelint
```

For example, the following typo in a command produces a suggestion with the file, line and column.

```js
module.exports = {
    name: "ping",
    type: "messageCreate",
    code: `$sendMesage[$channelID;Pong!]`
}
```

```text
commands/ping.js
  4:12  error    Unknown function with name $sendMesage (did you mean $sendMessage?)  unknown-function
```

Change `$sendMesage` to `$sendMessage` and run the check again. To check the project before starting your bot, add a start script to `package.json`.

```json
{
    "scripts": {
        "start": "forgelint && node index.js"
    }
}
```

### ForgeScript Extension

Register ForgeLint in the client's `extensions` array. It checks commands, slash commands and custom functions immediately before login.

```js
const { ForgeClient } = require("@tryforge/forgescript")
const { ForgeLint } = require("forge.lint")
process.loadEnvFile()

const client = new ForgeClient({
    intents: ["Guilds", "GuildMessages", "MessageContent"],
    events: ["messageCreate"],
    prefixes: ["!"],
    extensions: [new ForgeLint({ stopOnError: true })]
})

client.commands.add({
    name: "ping",
    type: "messageCreate",
    code: `Pong! $ping ms`
})

client.login(process.env.DISCORD_TOKEN)
```

Create a `.env` file with `DISCORD_TOKEN=your bot token` and enable the Message Content intent to try `!ping`.

| Option | Type | Default | Description |
|---|---|---|---|
| `check` | `boolean` | `true` | Run automatic checks before login. |
| `stopOnError` | `boolean` | `false` | Reject login when an automatic check fails or reports errors. Warnings allow login. |
| `rules` | `RuleSettings` | `{}` | Override individual rule severities. |

The extension uses the options passed to `new ForgeLint()`. The CLI reads its own configuration file.

## Usage

### Linting

```bash
npx forgelint commands
npx forgelint --config ./bot/forgelint.config.js
npx forgelint --json
npx forgelint --help
```

The CLI exits with status `1` if it finds an error or cannot complete the check. Warnings and informational messages alone produce status `0`. Use `--json` to read results from stdout. ForgeLint sends module loading warnings to stderr.

### Formatting

| Command | Behavior |
|---|---|
| `npx forgelint --check` | Also fail if any file needs formatting. |
| `npx forgelint --fix` | Format files in place and check the updated code. |
| `npx forgelint --fix-brackets` | Format files and escape misplaced closing brackets. |

Review bracket fixes before committing. Escaping a bracket changes how ForgeScript parses the surrounding text. The [formatting guide](guides/formatting.md) shows examples.

### Disabling Rules

Use a `$c` directive to disable a check for one line.

```text
$c[forgelint-disable-next-line unknown-function -- Registered at runtime]
$dailyReward
```

See the [rules guide](guides/rules.md) for all rule names, default severities and directive scopes.

## Configuration

ForgeLint supports all standard JavaScript and TypeScript file extensions for CommonJS and ES modules. By default, it checks strings assigned to the `code` property.

Run `npx forgelint init` to create `forgelint.config.js`. Paths are relative to the configuration directory.

```js
module.exports = {
    include: ["commands", "functions"],
    functions: "./functions",
    rules: { "function-case": "off", "glued-name": "error" }
}
```

> [!NOTE]
> The CLI checks code without starting the bot. Loading configuration, extension and function modules can execute JavaScript. Run ForgeLint in projects you trust.

The [configuration guide](guides/configuration.md) covers file discovery, exclusions, custom functions and every available option.

## Functions

Register the extension to use these functions, even when automatic checks are disabled.

| Function | Alias | Description |
|---|---|---|
| `$lintCode[code;output?]` | — | Returns problems as JSON by default. Use `text` for one line per problem. |
| `$formatCode[code;indent?]` | — | Returns formatted code. An explicit indentation level must be a positive integer. |
| `$isCodeValid[code]` | `$isValidCode` | Returns `true` when the code contains no linting errors. |

> [!WARNING]
> ForgeScript evaluates nested functions before passing their results to ForgeLint. Wrap inline code in `$escapeCode` to check or format it without executing it.

```text
$lintCode[$escapeCode[$let[coins;5]];text]
```

If the code is already stored as text, pass it directly with `$message` or `$get[code]`.

## Editor Integration

Use `forge.lint/core` to check text without a running client, filesystem access or a ForgeScript installation. Supply function metadata for the packages your editor supports. The [integration guide](guides/integration.md) includes a working example and describes the result format.

## Limitations

- The CLI checks individual string literals. It skips interpolated templates, concatenations and generated values such as `makeCode()`.
- The extension checks the actual code registered on the client, including generated values.
- Variable checks may skip code that accesses variables dynamically. The [rules guide](guides/rules.md) explains when this happens.

## License

ForgeLint is licensed under [LGPL-3.0-or-later](https://github.com/Daaisukidayo/ForgeLint/blob/dev/LICENSE).
