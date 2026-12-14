import { calculate, TestTool,readFileTool, list_directory, search_files, edit_file, write_file } from "./src/tools";
import { Agent } from "./src/agent";

import { OpenAICompatibleAdapter } from "./src/openai-adapter";
import { FileReadEvaluator,FileWriteEvaluator } from "./src/evaluator";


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

const expectedContent =
    'export const message = "Hello, Agent!";';

const agent = new Agent(
	model,
	[calculate,TestTool,readFileTool,list_directory,search_files,edit_file,write_file],
	new FileWriteEvaluator(expectedContent)
)

const result = await agent.run(`
    完成以下编程任务：

    1. 创建 agent-demo.ts，文件内容为：

       export const message = "Hello, World!";

    2. 使用局部文本编辑工具，将 Hello, World!
       修改为 Hello, Agent!。

    3. 重新读取文件，确认修改结果。

    answer 返回任务执行报告。
    result 返回文件路径和最终文件内容。
	`,10);
console.log(JSON.stringify(result,null,2))
