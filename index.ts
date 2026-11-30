import { calculate, TestTool,readFileTool, list_directory, search_files } from "./src/tools";
import { Agent } from "./src/agent";

import { OpenAICompatibleAdapter } from "./src/openai-adapter";
import { FileReadEvaluator } from "./src/evaluator";


const baseURL = process.env.MODEL_BASE_URL;
const apiKey = process.env.MODEL_API_KEY;
const modelName = process.env.MODEL_NAME;

if (!baseURL || !apiKey || !modelName) {
    throw new Error("Missing model configuration");
}

const model = new OpenAICompatibleAdapter(
    baseURL,
    apiKey,
    modelName,
);

const agent = new Agent(
	model,
	[calculate,TestTool,readFileTool,list_directory,search_files],
	new FileReadEvaluator("src/agent.ts")
)

const result = await agent.run(`
在项目源码中搜索 model.decide。

    根据实际搜索结果定位相关源代码文件，
    读取该文件并分析以下问题：

    1. 模型如何生成 Decision？
    2. Decision 如何转换为实际工具执行？
    3. Observation 如何反馈给模型？
    4. 整个执行过程是否存在安全风险？

    必须使用实际搜索和文件读取结果作为依据。

    answer 返回完整分析报告。

    result 返回实际读取文件的 path 和 lineCount。
	`,10);
console.log(JSON.stringify(result,null,2))
