# Rules and Directives

Each diagnostic includes a rule name, severity, message and position. Errors cause the CLI to exit with status `1`. Warnings and informational messages allow the check to succeed. The `--check` flag also fails when a file needs formatting.

1. [Functions and Events](#functions-and-events)
2. [Arguments and Brackets](#arguments-and-brackets)
3. [Conditions and Control Flow](#conditions-and-control-flow)
4. [Variables and Modifiers](#variables-and-modifiers)
5. [Inline Directives](#inline-directives)

## Functions and Events

| Rule | Default | Example | Behavior |
|---|---|---|---|
| `unknown-function` | error | `$sendMesage` | The name is unknown. Check the spelling or install the extension that provides it. |
| `unknown-event` | error | `type: "messageCreat"` | The command cannot run for an event the manager does not recognize. |
| `glued-name` | warning | `$pingms` | ForgeScript runs `$ping` and prints `ms`. |
| `deprecated` | warning | A call to a function marked `deprecated` | Check the provider's documentation for a replacement. |
| `function-case` | info | `$authorid` | The registered name is `$authorID`. Use `--fix` to correct it. |

## Arguments and Brackets

| Rule | Default | Example | Behavior |
|---|---|---|---|
| `too-many-arguments` | error | `$get[a;b]` | The function accepts one argument. |
| `too-few-arguments` | error | `$addField[Coins]` | The required field value is missing. |
| `invalid-argument` | error | `$round[abc]` | The literal value cannot be resolved as a number. |
| `missing-brackets` | error | `$get` | The function requires square brackets. |
| `unexpected-brackets` | warning | `$ping[x]` | ForgeScript prints `[x]` after the result. |
| `unclosed-bracket` | error | `$footer[text` | The function call has no closing bracket. |
| `unescaped-bracket` | error | `$description[[Docs](url)]` | The first `]` ends the call before the link target. |
| `stray-bracket` | warning | `Hello]` | An unmatched closing bracket appears in the output. |

The [formatting guide](formatting.md#closing-brackets) explains how to escape brackets.

## Conditions and Control Flow

| Rule | Default | Example | Behavior |
|---|---|---|---|
| `invalid-condition` | error | `1=1` | The operator is invalid or the condition always gives the same result. Combine comparisons with `$and` or `$or`. |
| `text-condition` | warning | `$if[$message;yes]` | The condition passes only if the text is exactly `true`. Compare it with `==`. |
| `condition-spaces` | warning | `$if[$get[x] == 1;yes]` | Equality comparisons include the surrounding spaces. |
| `misplaced-else` | error | `$if[true;a]$else[b]` | The separate `$else` runs independently. Use the third argument of `$if` or a branch inside `$ifx`. |
| `misplaced-statement` | error | `$break` outside a loop | The statement has no enclosing scope that can handle it. Use `$stop` to end a command. |
| `unreachable-code` | warning | `$stop$message` | Code after `$stop` in the same scope never runs. |

ForgeLint infers the possible values from literals, `$let` assignments, the results of custom functions and the output types declared by ForgeScript and extensions. The following conditions never pass.

```text
$let[name;Alex]
$if[$get[name];yes]
$if[$isBot==yes;yes]
$if[$isBot>0;yes]
$if[$isBot&&$isNumber[5];yes]
```

ForgeLint skips values that it cannot determine, such as `$env[name]`.

The allowed scopes of `$break`, `$continue` and `$return` depend on the enclosing function and argument. ForgeLint also considers the installed version of ForgeScript. For example, `$loop` handles `$return` starting with ForgeScript 2.2.0.

## Variables and Modifiers

| Rule | Default | Example | Behavior |
|---|---|---|---|
| `unused-variable` | warning | `$let[coins;5]` | No call reads `coins` in this block or its known custom functions. |
| `undefined-variable` | warning | `$get[coins]` | No assignment to `coins` was found. Variable names are case-sensitive. |
| `modifier-order` | error | `$#!sendMessage` | ForgeScript expects the modifiers in the order `!`, `#`, `@[...]`. |
| `ignored-modifier` | warning | `$!if[true;yes]` | The function ignores the output modifier. |
| `invalid-directive` | warning | `$c[forgelint-disable-nextline]` | An unknown directive or rule name cannot disable the intended check. |

Variable checks are conservative. A dynamically constructed variable name, an evaluated string or an extension that accesses the caller's context can hide a read or assignment. Custom functions can also inherit variables from their caller.

## Inline Directives

Use a `$c` comment to suppress one or more rules. Omit the names to apply the directive to every rule. Add a reason after ` -- `.

```text
$c[forgelint-disable-next-line unknown-function -- Registered at runtime]
$dailyReward

$pingms $c[forgelint-disable-line glued-name -- Intentional suffix]

$c[forgelint-disable function-case, unused-variable]
$LET[reward;5]
$c[forgelint-enable function-case, unused-variable]
```

A `forgelint-disable` directive stays active until the matching `forgelint-enable` or the end of the block. Disabling `unknown-event` through the end of a block also suppresses the event check for that command. Line-specific directives affect only the body.

ForgeLint ignores directives inside another `$c` comment or inside `$escapeCode` and its alias `$esc`.
