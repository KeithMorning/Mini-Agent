import type { AgentState } from "./types";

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