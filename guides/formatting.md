# Formatting

Use `npx forgelint --check` to check formatting without writing to disk. Use `npx forgelint --fix` to apply formatting and check the updated files. Errors that require a manual correction still cause the command to fail.

1. [Indentation and Function Names](#indentation-and-function-names)
2. [Closing Brackets](#closing-brackets)

## Indentation and Function Names

The formatter restores the spelling of registered function names and aliases. It aligns argument separators and closing brackets with the call that owns them.

Given the following code with `indent` set to `4`,

```text
$LET[roll;$randomNumber[1;7]]
$if[$get[roll]==6;
$title[Six!]
  $COLOR[Gold]
;
        $title[You rolled $get[roll]]
      ]
```

the formatter produces this result.

```text
$let[roll;$randomNumber[1;7]]
$if[$get[roll]==6;
    $title[Six!]
    $color[Gold]
;
    $title[You rolled $get[roll]]
]
```

By default, ForgeLint infers the indentation step from nested calls and the containing property. It falls back to four spaces. Set `indent` to a positive integer or `"tab"` to override detection.

With `alignToKey` enabled, the top-level calls start one level below the property and the closing delimiter aligns with the property. Set it to `false` to use the indentation of the first code line as the base.

ForgeLint trims whitespace between code lines but preserves whitespace next to literal text and the contents of `$escapeCode`. When malformed brackets make the nesting ambiguous, normal formatting only corrects function name casing.

## Closing Brackets

A literal `]` inside an argument can end a function call too early. Escape it as `\]` in ForgeScript. A regular JavaScript string needs a second backslash because JavaScript decodes the first escape.

```js
const regular = "$description[[Docs\\](https://docs.botforge.org)]"
const raw = String.raw`$description[[Docs\](https://docs.botforge.org)]`
```

Both values pass the same text to ForgeScript.

```bash
npx forgelint --fix-brackets
```

This command also applies normal formatting.

> [!WARNING]
> Review the changes before committing. Escaping a bracket can change the text or arguments that the bot receives. Missing brackets and incorrect argument counts still require manual fixes.
