import type { AgentState } from "./types";
import { readFile } from "node:fs/promises";

export interface EvaluationResult{
	passed: boolean,
	feedback:string;
}

export interface AgentOutput{
	answer: string;
	result: unknown;
}

export interface Evaluator {
	evaluate(
		state:AgentState,
		output:AgentOutput,
	):Promise<EvaluationResult>;
}

export class MathEvaluator implements Evaluator {
	constructor(private expected:number){}
	async evaluate(state:AgentState,output:AgentOutput):Promise<EvaluationResult>{
		const actual = output.result;
		const passed = typeof actual === "number"  && Number.isFinite(actual) && actual === this.expected;
		return {
			passed,
			feedback:passed ? "Task verified successfully" : "Incorrect result recheck the calculation"
		}
	}
}

export class FileReadEvaluator implements Evaluator{
	constructor(private expectedPath: string){}

	async evaluate(state: AgentState, output: AgentOutput): Promise<EvaluationResult> {
		const result = output.result;

        if (
            typeof result !== "object" ||
            result === null ||
            !("path" in result) ||
            result.path !== this.expectedPath ||
            !("lineCount" in result) ||
            typeof result.lineCount !== "number"
        ) {
            return {
                passed: false,
                feedback: "Return the file path and lineCount."
            };
        }

		const verified = state.executeHistory.some(event => {

            if (
                event.type !== "tool_result" ||
                event.action.tool !== "read_file" ||
                !event.observation.success
            ) {
                return false;
            }

            const observed = event.observation.output;

            return (
                typeof observed === "object" &&
                observed !== null &&
                "path" in observed &&
                observed.path === this.expectedPath &&
                "lineCount" in observed &&
                observed.lineCount === result.lineCount
            );
        });

        return {
            passed: verified,
            feedback: verified
                ? "File read verified successfully."
                : "Read the requested file and verify its metadata."
        };
	}
}



export class FileWriteEvaluator implements Evaluator {

    constructor(
        private expectedContent: string
    ) {}

    async evaluate(
        state: AgentState,
        output: { answer: string; result: unknown }
    ): Promise<EvaluationResult> {

        const path = "agent-demo.ts";

        // 验证是否实际执行过 Write
        const writeIndex = state.executeHistory.findIndex(
            event =>
                event.type === "tool_result" &&
                event.action.tool === "write_file" &&
                event.observation.success
        );

        // 验证是否在 Write 之后实际执行过 Edit
        const editIndex = state.executeHistory.findIndex(
            (event, index) =>
                index > writeIndex &&
                event.type === "tool_result" &&
                event.action.tool === "edit_file" &&
                event.observation.success
        );

        if (writeIndex === -1 || editIndex === -1) {
            return {
                passed: false,
                feedback:
                    "Create the file and then edit it."
            };
        }

        // 独立读取真实文件
        try {
            const file = new URL(
                `../${path}`,
                import.meta.url
            );

            const actual = await readFile(file, "utf8");

            const passed =
                actual.trim() === this.expectedContent.trim();

            return {
                passed,
                feedback: passed
                    ? "Actual file content verified."
                    : "The final file content is incorrect."
            };

        } catch (error) {
            return {
                passed: false,
                feedback: String(error)
            };
        }
    }
}