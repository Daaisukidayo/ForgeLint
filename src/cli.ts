#!/usr/bin/env node
import { existsSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { isModule, projectRoot } from "./functions/packages"
import { brief } from "./utils/text"
import { type IFileReport, Project } from "./structures/Project"
import { Reporter } from "./structures/Reporter"
import { type IForgeLintConfig, Severity } from "./types"

const CONFIG = "forgelint.config.js"

/** Search order for configuration files within a directory. */
const CONFIGS = [CONFIG, "forgelint.config.cjs", "forgelint.config.mjs"]

const HELP = `ForgeLint

Lint and format ForgeScript code.

Usage:
  forgelint [paths...] [options]
  forgelint init [--config <file>]

Commands:
  init              Create ${CONFIG} or the file specified by --config

Options:
  --fix             Format files in place and check the result
  --fix-brackets    Format files and escape misplaced closing brackets
  --check           Fail if any file requires formatting
  --json            Print linting results as JSON
  --config <file>   Use a specific configuration file
  -h, --help        Display this help message

Without paths, ForgeLint checks the configured include paths or the project directory.
ForgeLint loads configuration and function modules without starting the bot.`

const EXAMPLE_CONFIG = `/** @type {import("forge.lint").IForgeLintConfig} */
const config = {
    // Include files and directories containing commands, events and custom functions
    include: ["."],

    // Load custom functions from the same directory used by ForgeClient.
    // ForgeLint executes JavaScript modules and scans TypeScript sources in include
    // functions: "./functions",

    // Register functions whose names are generated at runtime
    // known: ["$swordPrice"],

    // Set individual rules to "error", "warning", "info" or "off"
    // rules: { "function-case": "off" },
}

`

/** Searches for configuration files up to the nearest package root. */
function findConfig(from: string) {
    const top = projectRoot(from)

    for (let dir = from; ; dir = dirname(dir)) {
        const found = CONFIGS.map((name) => join(dir, name)).find((path) => existsSync(path))
        if (found || dir === top || dirname(dir) === dir) return found
    }
}

/**
 * Runs `forgelint init`.
 * @param option The `--config` path. Defaults to `forgelint.config.js` in the working directory.
 */
function init(option?: string) {
    const path = resolve(option ?? CONFIG)
    const existing = option ? (existsSync(path) ? path : undefined) : findConfig(process.cwd())

    if (existing) {
        console.log(`Configuration file ${relative(process.cwd(), existing)} already exists`)
    } else {
        const esm = path.endsWith(".mjs") || (!path.endsWith(".cjs") && isModule(dirname(path)))
        writeFileSync(path, EXAMPLE_CONFIG + (esm ? "export default config\n" : "module.exports = config\n"), "utf8")
        console.log(`Created ${relative(process.cwd(), path)}`)
    }

    console.log("\nRun npx forgelint to check your project")
    return 0
}

/** Serializes files with linting problems or pending formatting changes. */
const toJSON = (reports: IFileReport[]) =>
    JSON.stringify(
        reports
            .filter((report) => report.problems.length || report.formatted !== undefined)
            .map(({ file, problems, formatted }) => ({
                file,
                formatted: formatted === undefined,
                problems: problems.map(brief),
            })),
        null,
        2
    )

/**
 * Returns status 1 for errors or for unformatted files when checking formatting.
 * @throws If an option is invalid or a requested file is missing.
 */
async function main(args: string[]) {
    if (args.includes("--help") || args.includes("-h")) {
        console.log(HELP)
        return 0
    }

    const positional: string[] = []
    const flags = new Set<string>()
    let option: string | undefined

    for (let i = 0; i < args.length; i++) {
        const arg = args[i]

        if (arg === "--config" || arg.startsWith("--config=")) {
            option = arg === "--config" ? args[++i] : arg.slice("--config=".length)
            if (!option || option.startsWith("--")) throw new Error("Option --config requires a file path")
        } else if (["--fix", "--fix-brackets", "--check", "--json"].includes(arg)) flags.add(arg)
        else if (arg.startsWith("--"))
            throw new Error(`Unknown option ${arg} (run forgelint --help for available options)`)
        else positional.push(arg)
    }

    if (positional[0] === "init") return init(option)

    // Resolve explicit paths before switching to the configuration directory
    const paths = positional.map((path) => resolve(path))
    const path = option ? resolve(option) : findConfig(process.cwd())
    if (path && !existsSync(path)) throw new Error(`Configuration file ${path} does not exist`)

    // Custom functions may depend on the working directory of the bot
    const root = path ? dirname(path) : process.cwd()
    process.chdir(root)

    let config: IForgeLintConfig = {}
    if (path) {
        // Handle default exports from both CommonJS and ES modules
        const imported = await import(pathToFileURL(path).href)
        const loaded = imported.default ?? imported
        config = loaded.default ?? loaded
    }

    const reporter = new Reporter()
    const project = new Project(config, root)
    const check = flags.has("--check")
    const brackets = flags.has("--fix-brackets")
    let reports = project.check(paths, brackets)
    let fixed = 0

    if (brackets || flags.has("--fix")) {
        fixed = Project.write(reports)
        // Formatting may change source positions
        if (fixed) reports = project.check(paths)
    }

    const failed =
        reports.some((report) => report.problems.some((problem) => problem.severity === Severity.error)) ||
        (check && reports.some((report) => report.formatted !== undefined))

    if (flags.has("--json")) {
        // Keep stdout available for machine-readable results
        for (const note of project.notes) console.error(note)
        console.log(toJSON(reports))
    } else reporter.print(reports, project.functions.functions.length, project.notes, check, fixed)

    return failed ? 1 : 0
}

/** Exits once stdout and stderr are flushed. A loaded file can keep the process alive, and exiting right away can cut off piped output. */
function exit(code: number) {
    process.stdout.write("", () => process.stderr.write("", () => process.exit(code)))
}

function crash(err: unknown) {
    console.error(err instanceof Error ? err.message : err)
    exit(1)
}

main(process.argv.slice(2)).then(exit, crash)
