# Contributing to ForgeLint

Use the `dev` branch for development and target `dev` when opening a pull request.

## Reporting Bugs

Include the following information in your issue.

- Your ForgeLint, ForgeScript and Node.js versions.
- The command, extension options or editor API call that reproduces the problem.
- The smallest relevant code sample, including the surrounding JavaScript string when escapes or positions matter.
- Expected behavior, actual output and the behavior of the same code in ForgeScript.

Remove bot tokens and other credentials before sharing code or logs.

## Development Setup

ForgeLint supports Node.js 22.12 and later. Use a recent Node.js 22 or 24 release for development.

```bash
git clone --branch dev https://github.com/Daaisukidayo/ForgeLint.git
cd ForgeLint
npm ci
```

| Command | Description |
|---|---|
| `npm run check` | Check TypeScript without writing files. |
| `npm run lint` | Check the source with ESLint and Prettier. |
| `npm run tidy` | Apply ESLint fixes and format the TypeScript source. |
| `npm run build` | Build the distribution without tests, build tools or the metadata generator. |
| `npm run compile` | Rebuild the complete distribution, including development tools and tests. |
| `npm test` | Compile and run the test suites. |
| `npm run example` | Check the example project. Its intentional errors produce exit status 1. |
| `npm run generate` | Generate the documentation and metadata from a complete build and recompile the source. |
| `npm run docgen` | Format the source, compile and run the generators. |
| `npm pack --dry-run` | Inspect the contents of the npm package. |

## Project Structure

| Path | Purpose |
|---|---|
| `src/index.ts` | Public extension and Node.js API. |
| `src/core.ts` | Editor API without Node.js, Discord or ForgeScript runtime imports. |
| `src/cli.ts` | Arguments, configuration discovery, output and exit status. |
| `src/structures` | The extension, registry, parser, linter, formatter, project and reporter. |
| `src/structures/@internal` | JavaScript and TypeScript tokenization and whitespace layout. |
| `src/rules` | Argument, condition, directive, control flow and variable checks. |
| `src/functions` | Source scanning, position mapping, function discovery and configuration validation. |
| `src/native/lint` | Native functions registered on the client. |
| `src/properties` | Enumerated options for native functions. |
| `src/utils` | Text utilities and terminal colors. |
| `src/__tests__` | Test suites and shared helpers. |
| `src/@build` and `src/docgen.ts` | Documentation, metadata and commit tools. |
| `example` | A sample project with valid commands and intentional mistakes used by CLI tests. |
| `guides` | User guides included in the generated documentation. |

## Adding Linting Rules

1. Reproduce the behavior in ForgeScript. Check which versions and extension overrides affect it.
2. Add the identifier to `Rule` in [types.ts](src/types.ts) and its default severity to `DefaultSeverities` in [Linter.ts](src/structures/Linter.ts).
3. Handle syntax errors in [Parser.ts](src/structures/Parser.ts). Put related semantic checks together in [src/rules](src/rules). Return findings with zero-based offsets so the linter can apply severities and directives.
4. Test valid and invalid input, the diagnostic range and any version-specific behavior. Include cases with nested calls or escaped characters when relevant.
5. Update the [rules guide](guides/rules.md) and the README. If a change affects the example project, check its output and update the CLI assertions.

## Adding Native Functions

1. Add a default `NativeFunction` export under `src/native/lint`. Use [lintCode.ts](src/native/lint/lintCode.ts) as an example.
2. Start the name with `$`. Describe the result, arguments and supported output types. Preserve the original version of existing functions.
3. Check behavior with a registered client in [extension.test.ts](src/__tests__/extension.test.ts). Document the function and its aliases in the README.
4. Run `npm run docgen` and review the generated signature and English descriptions.

## Compatibility

Keep the extension and CLI compatible with ForgeScript 2.0.0 and later. CI compiles against the lockfile and runs the compiled tests with ForgeScript 2.0.0, 2.3.0 and the latest release.

The public entry points are `forge.lint`, `forge.lint/core` and `forge.lint/package.json`. Import specific browser-compatible modules from `src/core.ts`. Importing the complete structures index would load the extension and its Node.js dependencies.

## Testing

Run `npm test` for the complete suite. Run one compiled suite with:

```bash
npm run compile
node --test dist/__tests__/conditions.test.js
```

To test an older runtime locally, compile before switching versions. Restore the locked dependencies afterwards.

```bash
npm run compile
npm i @tryforge/forgescript@2.0.0 --no-save
node --test "dist/__tests__/*.test.js"
npm ci
```

## Documentation

Edit JSDoc, native definitions, the README and the guides at their source. Run `npm run docgen` to regenerate `dist`, `docs` and `metadata`. The documentation prompt selects the branch for source links. Set `DOCS_BRANCH` to choose it in advance. Source links lead to `main` if you enter `main`, otherwise to `dev`. Non-interactive runs default to `dev`. CI reads the branch from the links in the committed `docs`.

## Pull Requests

Run the type check, lint checks and tests. Review generated changes and describe any changes to diagnostics, configuration or compatibility. CI runs `npm run docgen` to check that generated files are up to date and inspects the npm package with `npm pack --dry-run`.

> [!WARNING]
> `npm run commit` formats and compiles the source, switches to the selected branch if needed and regenerates the documentation. Source links lead to `main` if you commit to `main`, otherwise to `dev`. It stages all changes, commits and pushes to `origin`. The `--hide` flag in the commit message skips the changelog entry only.

If generation or the commit fails, the script attempts to restore the changelog and the Git index before switching back. Generated files and versions added to native definitions stay in the working tree, and the next run generates them again. They can prevent Git from switching back to the original branch. Check any reported recovery failures. If only the push fails, the commit is already made. Run `git push -u origin <branch>` to retry the push.
