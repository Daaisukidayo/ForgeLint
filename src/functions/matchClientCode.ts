import type { ForgeClient } from "@tryforge/forgescript"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { lineStarts } from "../utils/text"
import { collectClientCode } from "./collectClientCode"
import { type IEmbedded, cook } from "./embedded"
import { scanScript } from "./scanScript"

const CODE_KEYS = new Set(["code"])

function read(file: string) {
    try {
        const text = readFileSync(file, "utf8")
        return {
            text,
            starts: lineStarts(text),
            codes: scanScript(text, CODE_KEYS).literals.map((literal) => cook(text, literal)),
        }
    } catch {
        // Use block-relative positions when the source file is unavailable
        return null
    }
}

/** Matches each registered command or function to one source literal per check. */
export function* matchClientCode(client: ForgeClient) {
    const files = new Map<string, ReturnType<typeof read>>()
    const used = new Set<IEmbedded>()

    for (const entry of collectClientCode(client)) {
        const file = entry.path && resolve(entry.path)
        if (file && !files.has(file)) files.set(file, read(file))
        const source = file ? files.get(file) : null
        const embedded = source?.codes.find(
            (item) =>
                !used.has(item) && item.code === entry.code && (!item.event || item.event.name === entry.event?.type)
        )
        if (embedded) used.add(embedded)

        yield { ...entry, path: file, embedded, source: embedded ? source : null }
    }
}
