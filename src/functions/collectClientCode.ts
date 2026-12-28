import { EventManager, type ForgeClient } from "@tryforge/forgescript"

/** A ForgeScript code block and its source. */
interface ISourcedCode {
    code: string
    path: string | null
    /** A display label for blocks without a source location. */
    label: string
    /** The command type and the events loaded by its manager. */
    event?: { type: string; events: Set<string> }
    /** Whether this block belongs to a custom function. */
    custom?: boolean
}

/** Collects code from registered commands, slash commands and custom functions. */
export function collectClientCode(client: ForgeClient): ISourcedCode[] {
    const found: ISourcedCode[] = []
    const add = (
        data: { code?: unknown; path?: unknown } | undefined,
        label: string,
        more?: Pick<ISourcedCode, "event" | "custom">
    ) => {
        if (typeof data?.code !== "string" || !data.code) return
        found.push({ code: data.code, path: typeof data.path === "string" ? data.path : null, label, ...more })
    }

    const managers = [client.commands, ...(client.options.extensions ?? []).map((ext) => ext.getCommandManager?.())]
    for (const manager of managers) {
        // Some extensions register events only when a listener is enabled
        const events = new Set(Object.keys(EventManager.Loaded?.[manager?.handlerName ?? ""] ?? {}))

        for (const command of manager?.toArray() ?? []) {
            const { type, name } = command.data
            add(command.data, `${type} command ${name ?? ""}`.trim(), {
                event: { type, events },
            })
        }
    }

    const walk = (value: unknown) => {
        if (value instanceof Map) for (const inner of value.values()) walk(inner)
        else if (value) {
            const command = value as { name?: string; options?: { code?: unknown; path?: unknown } }
            add(command.options, `slash command ${command.name ?? ""}`.trim())
        }
    }
    walk(client.applicationCommands?.["commands"])

    const functions = client.functions?.["functions"]
    for (const fn of functions?.values() ?? []) add(fn.data, `function $${fn.data.name}`, { custom: true })

    return found
}
