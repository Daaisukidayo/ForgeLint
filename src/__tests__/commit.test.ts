import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseMessage } from "../@build/commit"

describe("the commit script", () => {
    it("reads --hide anywhere and keeps the rest of the message", () => {
        assert.deepEqual(parseMessage("  Fixed X  --hide "), { message: "Fixed X", hide: true })
        assert.deepEqual(parseMessage("--HIDE Fixed X"), { message: "Fixed X", hide: true })
        assert.deepEqual(parseMessage("Fixed a -- b and x--y"), { message: "Fixed a -- b and x--y", hide: false })
    })

    it("refuses other flags and an empty message", () => {
        assert.throws(() => parseMessage("Fixed X --hdie"), /Unknown flag with name --hdie \(only --hide is allowed\)/)
        assert.throws(() => parseMessage("Fixed X --hide."), /Unknown flag with name --hide\./)
        assert.throws(() => parseMessage(" --hide "), /Commit message is empty/)
    })
})
