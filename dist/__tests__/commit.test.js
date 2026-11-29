"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const commit_1 = require("../@build/commit");
(0, node_test_1.describe)("the commit script", () => {
    (0, node_test_1.it)("reads --hide anywhere and keeps the rest of the message", () => {
        strict_1.default.deepEqual((0, commit_1.parseMessage)("  Fixed X  --hide "), { message: "Fixed X", hide: true });
        strict_1.default.deepEqual((0, commit_1.parseMessage)("--HIDE Fixed X"), { message: "Fixed X", hide: true });
        strict_1.default.deepEqual((0, commit_1.parseMessage)("Fixed a -- b and x--y"), { message: "Fixed a -- b and x--y", hide: false });
    });
    (0, node_test_1.it)("refuses other flags and an empty message", () => {
        strict_1.default.throws(() => (0, commit_1.parseMessage)("Fixed X --hdie"), /Unknown flag with name --hdie \(only --hide is allowed\)/);
        strict_1.default.throws(() => (0, commit_1.parseMessage)("Fixed X --hide."), /Unknown flag with name --hide\./);
        strict_1.default.throws(() => (0, commit_1.parseMessage)(" --hide "), /Commit message is empty/);
    });
});
//# sourceMappingURL=commit.test.js.map