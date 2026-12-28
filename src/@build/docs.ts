import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import prompt from "./prompt"

async function main() {
    const branch =
        process.env.DOCS_BRANCH ??
        (process.stdin.isTTY ? await prompt("Write the branch name to use for docs (defaults to dev): ") : "")
    const typedoc = join(dirname(require.resolve("typedoc/package.json")), "bin", "typedoc")
    const revision = branch.trim() || "dev"
    execFileSync(process.execPath, [typedoc, "--gitRevision", revision], { stdio: "inherit" })
    writeFileSync("docs/revision.txt", revision + "\n")
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
})
