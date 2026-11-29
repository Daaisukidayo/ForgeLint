import { execFileSync, spawnSync } from "child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs"
import { join } from "path"
import { stdin, stdout } from "process"
import { createInterface } from "readline/promises"

const path = "./metadata"
const fileName = join(path, "changelogs.json")

async function prompt(question: string) {
    const rl = createInterface({ input: stdin, output: stdout })
    const answer = await rl.question(question)
    rl.close()
    return answer
}

function git(...args: string[]) {
    const run = spawnSync("git", args, { encoding: "utf8" })
    return run.status === 0 ? run.stdout.trim() : null
}

const shown = (...args: string[]) => execFileSync("git", args, { stdio: "inherit" })

export function parseMessage(input: string) {
    let hide = false
    const message = input
        .trim()
        .split(/\s+/)
        .filter((word) => {
            if (!/^--\w/.test(word)) return true
            if (word.toLowerCase() !== "--hide")
                throw new Error(`Unknown flag with name ${word} (only --hide is allowed)`)
            hide = true
            return false
        })
        .join(" ")

    if (!message) throw new Error("Commit message is empty")
    return { message, hide }
}

async function main() {
    const { message, hide } = parseMessage(await prompt("Please write the commit message: "))
    const input = (await prompt("Write the branch name to push to (defaults to dev): ")).trim() || "dev"

    const branch = git("check-ref-format", "--branch", input)
    if (!branch) throw new Error(`Branch name ${input} is not valid`)

    const author = git("config", "user.name")
    if (!author) throw new Error("Git option user.name is not set")

    const status = git("status", "--porcelain")
    if (status === null) throw new Error("Command git status failed")
    if (!status) throw new Error("There is nothing to commit")
    if (git("fetch", "origin") === null) throw new Error("Could not fetch origin")

    const local = git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`)
    const remote = git("rev-parse", "--verify", "--quiet", `refs/remotes/origin/${branch}`)

    if (local && remote && git("merge-base", "--is-ancestor", remote, local) === null) {
        throw new Error(`Branch ${branch} is behind origin/${branch} (pull it first)`)
    }

    const from = git("branch", "--show-current")
    shown("switch", ...(local || remote ? [branch] : ["-c", branch]))
    // where it started, without the branch this run made. `-d` keeps it if it has commits after all
    const back = () => {
        if (!from || from === branch) return
        shown("switch", from)
        if (!local && !remote) git("branch", "-d", branch)
    }

    const old = existsSync(fileName) ? readFileSync(fileName, "utf8") : null
    let json: Record<string, object[]>
    try {
        json = old === null ? {} : JSON.parse(old)
    } catch (error) {
        back()
        throw error
    }

    if (!hide) {
        const { version } = require("../../package.json")
        json[version] = [{ message, timestamp: new Date(), author }, ...(json[version] ?? [])]
        mkdirSync(path, { recursive: true })
        writeFileSync(fileName, JSON.stringify(json), "utf-8")
    }

    try {
        shown("add", ".")
        shown("commit", "-m", message)
    } catch (error) {
        if (!hide && old === null) rmSync(fileName)
        else if (!hide) writeFileSync(fileName, old!, "utf-8")

        if (!hide) git("reset", "-q", "--", fileName)
        back()
        throw error
    }

    try {
        shown("push", "-u", "origin", branch)
    } catch {
        throw new Error(
            `Push to origin/${branch} failed (the commit is made, run only the push again: git push -u origin ${branch})`
        )
    }
}

if (require.main === module) {
    main().catch((error) => {
        console.error(error instanceof Error ? error.message : error)
        process.exitCode = 1
    })
}
