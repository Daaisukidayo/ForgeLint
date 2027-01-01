import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { after } from "node:test"
import { Formatter, FunctionRegistry, Linter, Project, type RuleSettings, fromCustom } from "../.."

/** The repository root containing the ForgeScript installation used by tests. */
export const ROOT = join(__dirname, "..", "..", "..")

export const EXAMPLE = join(ROOT, "example")

/** ForgeScript's functions plus a custom `$greet[name]`. */
export const registry = new FunctionRegistry(new Project({}, ROOT).functions.functions)
registry.add(fromCustom({ name: "greet", params: ["name"] }, "test"))

export const lint = (code: string, rules?: RuleSettings) => new Linter(registry, rules).lint(code)

/** @returns Rule identifiers in source order. */
export const rulesIn = (code: string, rules?: RuleSettings) => lint(code, rules).map((problem) => problem.rule)

export const format = (code: string, indent?: number | "tab") => new Formatter(registry, indent).format(code)

/** Temporary test directories removed after the suite finishes. */
const made: string[] = []

after(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

/**
 * @param files Maps a path to its content.
 * @returns A temporary project inside the repository so it can resolve ForgeScript.
 */
export function folder(files: Record<string, string>) {
    const parent = join(ROOT, ".test-tmp")
    mkdirSync(parent, { recursive: true })

    const root = mkdtempSync(join(parent, "project-"))
    made.push(root)

    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true })
        writeFileSync(join(root, path), content)
    }

    return root
}
