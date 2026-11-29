<div align="center">

# ForgeLint

Lints and formats ForgeScript code. Catches unknown functions, wrong argument counts and unbalanced brackets before your bot runs them.

<a href="https://github.com/Daaisukidayo/ForgeLint/"><img src="https://img.shields.io/github/package-json/v/Daaisukidayo/ForgeLint/main?label=forge.lint&color=5c16d4" alt="forge.lint"></a>
<a href="https://github.com/tryforge/ForgeScript/"><img src="https://img.shields.io/github/package-json/v/tryforge/ForgeScript/main?label=@tryforge/forgescript&color=5c16d4" alt="@tryforge/forgescript"></a>
<a href="https://discord.gg/yFW5Ju6JP8"><img src="https://img.shields.io/discord/997899472610795580?logo=discord" alt="Discord"></a>

</div>

---

## Contents

1. [Installation](#installation)
2. [Rules](#rules)
3. [Turning rules off](#turning-rules-off)
4. [Formatting](#formatting)
5. [Config](#config)
6. [As an extension](#as-an-extension)
7. [In an editor](#in-an-editor)
8. [Caveats](#caveats)

<h3 align="center">Installation</h3><hr>

```bash
npm i -D forge.lint
```

It needs **ForgeScript** and **Node.js 22** or newer. Run it in your bot's folder:

```bash
npx forgelint          # checks the code
npx forgelint init     # creates a config file
npx forgelint --help   # lists the options
```

```
commands/daily.js
  5:40  error    Function $let takes at most 2 arguments, got 3 (usage: $let[key;value])  too-many-arguments
  6:9   error    Unknown function with name $sendMesage (did you mean $sendMessage?)  unknown-function

✗ 2 errors (0.75 s)
```

On an error it exits with code 1. This keeps a broken bot from starting (in the package.json file):

```json
"scripts": { "start": "forgelint && node index.js" }
```

<h3 align="center">Rules</h3><hr>

| Rule | Default | |
|---|---|---|
| **`unknown-function`** | error | `$sendMesage`, or `$getUserVar` without ForgeDB. |
| **`unknown-event`** | error | `type: "messageCreat"`: the command never runs. |
| **`duplicate-command`** | warning | Two `messageCreate` commands answer to `ping` by name or alias: a message runs both. |
| **`glued-name`** | warning | `$pingms` runs `$ping` and prints `ms`. |
| **`too-many-arguments`** | error | `$get[a;b]`. The code won't compile. |
| **`too-few-arguments`** | error | `$addField[Coins]`. |
| **`missing-brackets`** | error | `$get` without brackets. The code won't compile. |
| **`unexpected-brackets`** | warning | `$ping[x]`: `[x]` is printed as text. |
| **`unclosed-bracket`** | error | `$footer[text` without a `]`. The code won't compile. |
| **`unescaped-bracket`** | error | `$description[[Docs](url)]`: the first `]` closes `$description`. |
| **`stray-bracket`** | warning | A `]` that closes nothing. |
| **`modifier-order`** | error | `$#!fn` instead of `$!#fn`. The bot prints it as text. |
| **`ignored-modifier`** | warning | `$!if[...]`: `$if` ignores `$!` and `$@[...]`. `$!@[,]fn`: `$!` drops what `$@[...]` would count. |
| **`invalid-argument`** | error | `$round[abc]`, `$sendMessage[;hi]`, a time, e.g. `1 hour`. |
| **`invalid-condition`** | error | `1=1` or `a==b&&c==d`: never true or never false. |
| **`condition-spaces`** | warning | `$if[$get[x] == 1;...]`: `==` compares the spaces too. |
| **`misplaced-else`** | error | `$if[...;a]$else[b]`: outside `$ifx`, `$else` always runs. |
| **`unreachable-code`** | warning | Code after `$stop`. |
| **`interpolated-code`** | warning | `$get${x}`: problems touching a `${...}` become this one warning on it. |
| **`misplaced-statement`** | error | `$break` outside a loop, `$return` outside a function. The bot stops the command with an error. |
| **`unused-variable`** | warning | `$let[coins;5]` that nothing reads. |
| **`undefined-variable`** | warning | `$get[coins]` without `$let[coins;...]`. |
| **`deprecated`** | warning | A deprecated function. |
| **`function-case`** | info | `$authorid` instead of `$authorID`. |

<h3 align="center">Turning rules off</h3><hr>

For every file, in the config:

```js
rules: { "function-case": "off", "glued-name": "error" }
```

In code, with `$c`:

```
$c[forgelint-disable-next-line unknown-function]
$runtimeFunction

$c[forgelint-disable]
...all rules off until...
$c[forgelint-enable]

$pingms $c[forgelint-disable-line glued-name]
```

Without rule names, a directive applies to every rule.

<h3 align="center">Formatting</h3><hr>

```bash
npx forgelint --fix            # formats files in place, then checks them
npx forgelint --fix-brackets   # also escapes each ] that closes a function too early or closes nothing
npx forgelint --check          # also fails on unformatted files
```

The formatter fixes the case of function names, indents lines that start with a function, `;` or `]`, and removes trailing whitespace. Lines that start with text stay as written.

```
$LET[roll;$randomNumber[1;7]]         $let[roll;$randomNumber[1;7]]
$if[$get[roll]==6;                    $if[$get[roll]==6;
$title[Six!]                    →         $title[Six!]
    $COLOR[Gold]                          $color[Gold]
  ;                                   ;
        $title[You rolled]                $title[You rolled]
      ]                               ]
```

<h3 align="center">Config</h3><hr>

ForgeLint checks the `code:` strings in `.js` and `.ts` files. It reads the functions of ForgeScript, of the extensions in your `package.json` and of your files.

The config is `forgelint.config.js` (or `.cjs`, `.mjs`) in the current folder or a folder above it, up to the folder with `package.json`. Paths in it are relative to its folder. Every option is optional.

| Option | |
|---|---|
| **`include`** | Files and folders to check. Defaults to the config's folder. |
| **`exclude`** | Names or paths to skip, e.g. `["tests", "src/legacy"]`. Add compiled output outside `dist` and `build`, e.g. `out`: its commands would count twice. |
| **`properties`** | Keys that hold ForgeScript code. Defaults to `["code"]`. |
| **`functions`** | Folders with custom functions. ForgeLint runs their `.js` files and reads the `.ts` ones in `include`. |
| **`natives`** | Folders with your `NativeFunction`s. ForgeLint runs their `.js` files and reads the `.ts` ones in `include`. |
| **`extensions`** | Extensions to read functions and events from. Defaults to every dependency that depends on ForgeScript. |
| **`known`** | Functions ForgeLint can't find, e.g. `["$swordPrice"]`. They are never reported as unknown. |
| **`rules`** | `"error"`, `"warning"`, `"info"` or `"off"` for each rule. |
| **`indent`** | Spaces per indent level, or `"tab"`. Defaults to the indent the code uses. |
| **`alignToKey`** | Indents code one level under `code:`. Defaults to `true`. |

<h3 align="center">As an extension</h3><hr>

Checks every command, slash command and custom function right before the bot logs in.

```js
const { ForgeClient } = require("@tryforge/forgescript")
const { ForgeLint } = require("forge.lint")

const client = new ForgeClient({
    extensions: [
      new ForgeLint({ rules: { "function-case": "off" } }),
      // ...
    ],
    // ...
})
```

| Option | |
|---|---|
| **`check`** | Checks the code before logging in. Defaults to `true`. |
| **`stopOnError`** | On errors, `client.login()` rejects. Warnings don't count. Defaults to `false`. |
| **`rules`** | Same as in the config. |

| Function | |
|---|---|
| **`$lintCode[code;output?]`** | Returns the problems as JSON, or as text when `output` is `text`. |
| **`$formatCode[code;indent?]`** | Returns the formatted code. |
| **`$isCodeValid[code]`** | Returns `true` if the code has no errors. |

ForgeScript runs the code in these arguments before the function gets it. Pass the code through a variable or `$message`, or wrap it in `$escapeCode`: `$lintCode[$escapeCode[$let[a;1]]]`.

<h3 align="center">In an editor</h3><hr>

`forge.lint/core` works without ForgeScript and without files, e.g. in an editor extension or a browser. Give it the functions from `metadata/functions.json` of ForgeScript and of each extension. The second argument of `fromMetadata` is the package, `"ForgeScript"` for ForgeScript itself:

```js
const { Formatter, FunctionRegistry, Linter, checkScript, fromMetadata } = require("forge.lint/core")

// metadata/functions.json of a repository
async function metadata(repo) {
    const res = await fetch(`https://raw.githubusercontent.com/tryforge/${repo}/main/metadata/functions.json`)
    if (!res.ok) throw new Error(`Could not load the functions of ${repo} (HTTP ${res.status})`)
    return res.json()
}

async function main() {
    const functions = new FunctionRegistry([
        ...(await metadata("ForgeScript")).map((data) => fromMetadata(data, "ForgeScript")),
        ...(await metadata("ForgeDB")).map((data) => fromMetadata(data, "@tryforge/forge.db")),
    ])

    // a file's content
    const text = "module.exports = { name: 'ping', type: 'messageCreate', code: `$sendMesage[Pong]` }"
    const { problems, edits } = checkScript(text, new Linter(functions), new Formatter(functions))
}

// no network, or no such repository
main().catch(console.error)
```

<h3 align="center">Caveats</h3><hr>

- **`]` closes a function.** In text, escape it as `\]`, which is `\\]` in a JavaScript string.
- **Only code written as a string is checked.** `code: makeCode()` is skipped. The CLI also skips the `${...}` parts of template strings.
