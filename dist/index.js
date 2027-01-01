"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.defineConfig = exports.loadedFunctions = exports.fromMetadata = exports.fromNative = exports.fromCustom = exports.checkText = exports.checkScript = exports.LintOutput = void 0;
__exportStar(require("./structures"), exports);
__exportStar(require("./types"), exports);
var output_1 = require("./properties/output");
Object.defineProperty(exports, "LintOutput", { enumerable: true, get: function () { return output_1.LintOutput; } });
var checkScript_1 = require("./functions/checkScript");
Object.defineProperty(exports, "checkScript", { enumerable: true, get: function () { return checkScript_1.checkScript; } });
Object.defineProperty(exports, "checkText", { enumerable: true, get: function () { return checkScript_1.checkText; } });
var convert_1 = require("./functions/convert");
Object.defineProperty(exports, "fromCustom", { enumerable: true, get: function () { return convert_1.fromCustom; } });
Object.defineProperty(exports, "fromNative", { enumerable: true, get: function () { return convert_1.fromNative; } });
var metadata_1 = require("./functions/metadata");
Object.defineProperty(exports, "fromMetadata", { enumerable: true, get: function () { return metadata_1.fromMetadata; } });
var loadedFunctions_1 = require("./functions/loadedFunctions");
Object.defineProperty(exports, "loadedFunctions", { enumerable: true, get: function () { return loadedFunctions_1.loadedFunctions; } });
/** Provides type checking and completion for a ForgeLint configuration file. */
const defineConfig = (config) => config;
exports.defineConfig = defineConfig;
//# sourceMappingURL=index.js.map