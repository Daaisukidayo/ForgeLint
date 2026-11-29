import { ArgType, NativeFunction } from "@tryforge/forgescript";
import { LintOutput } from "../../properties/output";
declare const _default: NativeFunction<[{
    name: string;
    description: string;
    type: ArgType.String;
    required: true;
    rest: false;
}, {
    name: string;
    description: string;
    type: ArgType.Enum;
    enum: typeof LintOutput;
    rest: false;
}], true>;
export default _default;
//# sourceMappingURL=lintCode.d.ts.map