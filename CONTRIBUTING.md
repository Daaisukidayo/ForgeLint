# Contributing to ForgeLint

Thanks for helping out. Bug reports, ideas and pull requests are all welcome.

## Bugs

Open an issue with:

- your ForgeScript, ForgeLint and Node.js versions,
- the smallest piece of code that reproduces the bug,
- what ForgeLint reported, and what ForgeScript actually does with that code.

## Setup

You need **Node.js 22** or newer.

```bash
git clone https://github.com/Daaisukidayo/ForgeLint.git
cd ForgeLint
npm i
```

| Script | |
|---|---|
| `npm test` | Builds the project and runs every test. |
| `npm run example` | Runs the CLI on the example bot. The bot has one mistake for each rule, which makes the command exit with code 1. |
| `npm run lint` | Checks the code with ESLint and Prettier. |
| `npm run tidy` | Fixes everything ESLint and Prettier can fix. |
| `npm run build` | Builds `dist` without the tests. |
| `npm run commit` | Regenerates `dist`, `docs` and `metadata`, adds the commit message to the changelog, then commits and pushes. |

CI runs the tests on ForgeScript 1.4.0, 2.0.0, 2.3.0 and latest. A test must not use functions, events or fields that older versions lack. To run them on one version:

```bash
npx tsc
npm i @tryforge/forgescript@2.0.0 --no-save
node --test "dist/__tests__/*.test.js"
npm i --no-save   # back to the version in package-lock.json
```

## Layout

| Folder | |
|---|---|
| `src/structures` | `Parser` (reads code and doesn't stop at the first problem), `Linter` (the rules), `Formatter`, `FunctionRegistry`, `Project` (files and config), `Reporter`. |
| `src/functions` | Finding ForgeScript code in JavaScript and TypeScript files (`script`, `embedded`), checking a file's text (`check`), reading `functions.json` (`metadata`) and loading functions and events from packages. |
| `src/core.ts` | `forge.lint/core`: everything that works without ForgeScript and without reading files. It must not import `Project`, `convert`, `packages` or anything from `node:`. `exports` in `package.json` lets in only `forge.lint` and `forge.lint/core`. |
| `src/native` | `$lintCode`, `$formatCode`, `$isCodeValid`. |
| `src/__tests__` | Tests and their helpers. |
| `example` | A bot with one mistake for each rule. The CLI tests run on it. |

## Adding a rule

1. Add it to `Rule` in `src/types.ts` and to `DefaultSeverities` in `src/structures/Linter.ts`.
2. Syntax problems belong in `Parser`, everything else in `Linter.check`.
3. First check what ForgeScript really does with the code: report what the bot will do, not what merely looks odd.
4. If ForgeScript versions behave differently, pass the `Linter`'s `version` to the rule and check it with `since(version, "x.y.z")`. Without a version, the newest behavior counts.
5. Add tests to `src/__tests__/linter.test.ts` and a row to the rule table in the README: one example and what the bot does with it.
6. Add a mistake for the rule to `example` and update the summary line in `src/__tests__/cli.test.ts`, e.g. `15 errors, 8 warnings, 2 info`.
