import { readdir } from "node:fs/promises";
import type { Observation, Tool } from "./types";
import { readFile, lstat, writeFile } from "node:fs/promises";


export const calculate: Tool = {
	name: "calculate",
	description: "add two number",
	parameters: {
		type: "object",
		properties: {
			a: { type: "number" },
			b: { type: "number" }
		},
		require: ["a", "b"],
		additionalProperties: false
	},
	async execute(input: unknown) {
		if (typeof (input) !== "object"
			|| input === null
			|| !("a" in input)
			|| !("b" in input)
			|| typeof input.a !== "number"
			|| typeof input.b !== "number"
			|| !Number.isFinite(input.a)
			|| !Number.isFinite(input.b)
		) {
			return { success: false, output: "Invalid input" }
		}

		return { success: true, output: input.a + input.b }
	}
}


export const TestTool: Tool = {
	name: "echo_hello_test",
	description: "You can use this for test for tools",
	parameters: {
		type: "object",
		properties: {
			input: { type: "string" }
		},
	},
	async execute(input: unknown) {
		if (typeof (input) === "string" && input !== null && input.length > 0) {
			return { success: true, output: input }
		}
		return { success: false, output: "invalid input or empty input" }
	}
}


// 保留原来的 calculate 工具


const READABLE_FILES = [
    "src/agent.ts",
    "src/types.ts",
	 "agent-demo.ts"
] as const;

const MAX_SEARCH_RESULTS = 50;

interface SearchMatch {
    path: string;
    line: number;
    content: string;
}


export const readFileTool: Tool = {
	name: "read_file",

	description:
		"Read the contents of a project source file. " +
		"Available files: src/agent.ts, src/types.ts.",

	parameters: {
		type: "object",
		properties: {
			path: {
				type: "string",
				description: "Relative path of the source file"
			}
		},
		required: ["path"],
		additionalProperties: false
	},

	async execute(input: unknown): Promise<Observation> {

		// 1. 参数验证
		if (
			typeof input !== "object" ||
			input === null ||
			!("path" in input) ||
			typeof input.path !== "string"
		) {
			return {
				success: false,
				output: "Invalid file path"
			};
		}

		// 2. 限制允许访问的文件
		const files = new Map<string, URL>(
			READABLE_FILES.map(path => [
				path,
				new URL(`../${path}`, import.meta.url)
			])
		);

		const file = files.get(input.path);

		if (!file) {
			return {
				success: false,
				output: "File access is not permitted"
			};
		}

		// 3. 读取真实文件
		try {
			const content = await readFile(file, "utf8");

			return {
				success: true,
				output: {
					path: input.path,
					content,
					lineCount: content === ""? 0 : content.split(/\r?\n/).length -(content.endsWith("\n") ? 1 : 0)
				}
			};
		} catch (error) {
			return {
				success: false,
				output: String(error)
			};
		}
	}
};


export const list_directory: Tool = {
	name: 'list_directory',

	description:
		` "List files and subdirectories in a directory. " +
    "Use '.' for the project root or 'src' for source code. " +
    "Does not read file contents.
	`,

	parameters: {
		type: "object",
		properties: {
			path: {
				type: "string",
				description: "The directory path to list"
			}
		}
	},

	async execute(input: unknown): Promise<Observation> {
		//1 参数验证
		if (
			typeof input !== "object" ||
			input === null ||
			!("path" in input) ||
			typeof input.path !== "string"
		) {
			return {
				success: false,
				output: "Invalid directory path"
			};
		}


		const directories = new Map([
			[".", new URL("../", import.meta.url)],
			["src", new URL("./", import.meta.url)]
		]);

		const directory = directories.get(input.path);

		if (!directory) {
			return {
				success: false,
				output: "Directory access is not permitted"
			};
		}

		try {
			const info = await lstat(directory);
			if (!info.isDirectory() || info.isSymbolicLink()) {
				return {
					success: true,
					output: "Invalid directory"
				}
			}

			const entries = await readdir(directory, {
				withFileTypes: true
			});


			const result = entries
				.filter(entry =>
					!entry.name.startsWith(".") &&
					entry.name !== "node_modules" &&
					!entry.isSymbolicLink() &&
					(entry.isFile() || entry.isDirectory())
				)
				.map(entry => ({
					name: entry.name,
					type: entry.isDirectory()
						? "directory"
						: "file"
				}));

			return {
				success: true,
				output: {
					path: input.path,
					entries: result
				}
			};

		} catch (error) {
			return {
				success: false,
				output: String(error)
			};
		}
	}
}



export const search_files: Tool = {
    name: "search_files",

    description:
        "Search for literal text in authorized project source files. " +
        "Returns matching file paths, line numbers and text.",

    parameters: {
        type: "object",
        properties: {
            query: {
                type: "string",
                description: "Literal text to search for"
            },
            path: {
                type: "string",
                enum: ["src"],
                description: "Directory to search"
            }
        },
        required: ["query", "path"],
        additionalProperties: false
    },

    async execute(input: unknown): Promise<Observation> {
        // 1. Validate input
		        // 1. 参数验证
        if (
            typeof input !== "object" ||
            input === null ||
            !("query" in input) ||
            typeof input.query !== "string" ||
            input.query.trim().length === 0 ||
            !("path" in input) ||
            typeof input.path !== "string"
        ) {
            return {
                success: false,
                output: "Invalid search parameters"
            };
        }

		 const { query, path } = input;

        // 2. Check authorized files
		if (path !== "src") {
            return {
                success: false,
                output: "Search directory is not permitted"
            };
        }

        const matches: SearchMatch[] = [];

        let totalMatches = 0;

        // 3. Read and search files
		for (const filePath of READABLE_FILES) {

			if (!filePath.startsWith("src/")) {
        		continue;
    		}

            // 复用已有的 read_file 工具
            const observation = await readFileTool.execute({
                path: filePath
            });

            if (!observation.success) {
                return {
                    success: false,
                    output: {
                        message: "Failed to read source file",
                        path: filePath,
                        error: observation.output
                    }
                };
            }

			const output = observation.output;
			// 验证工具返回结果
            if (
                typeof output !== "object" ||
                output === null ||
                !("content" in output) ||
                typeof output.content !== "string"
            ) {
                return {
                    success: false,
                    output: "Invalid read_file observation"
                };
            }

			 // 4. 逐行搜索
            const lines = output.content.split(/\r?\n/);

            for (const [index, line] of lines.entries()) {

                if (!line.includes(query)) {
                    continue;
                }

                totalMatches++;

                if (matches.length < MAX_SEARCH_RESULTS) {
                    matches.push({
                        path: filePath,
                        line: index + 1,
                        content: line
                    });
                }
            }

			// 5. 返回搜索结果
			return {
				success: true,
				output: {
					query,
					path,
					matches,
					totalMatches,
					truncated: totalMatches > matches.length
				}
			};
		}

		

        // 4. Return matching lines

        throw new Error("Not implemented");
    }
};

const WRITABLE_PATH = "agent-demo.ts";

const WRITABLE_FILE = new URL(
    "../agent-demo.ts",
    import.meta.url
);



export const write_file: Tool = {
    name: "write_file",

    description:
        "Create a new file named agent-demo.ts. " +
        "Does not overwrite existing files.",

    parameters: {
        type: "object",
        properties: {
            path: {
                type: "string",
                enum: ["agent-demo.ts"]
            },
            content: {
                type: "string",
                description: "Complete file content"
            }
        },
        required: ["path", "content"],
        additionalProperties: false
    },

    async execute(input: unknown): Promise<Observation> {

        // 1. 参数验证
        if (
            typeof input !== "object" ||
            input === null ||
            !("path" in input) ||
            typeof input.path !== "string" ||
            !("content" in input) ||
            typeof input.content !== "string"
        ) {
            return {
                success: false,
                output: "Invalid write parameters"
            };
        }

        // 2. 权限验证
        if (input.path !== WRITABLE_PATH) {
            return {
                success: false,
                output: "Write access is not permitted"
            };
        }

        // 3. 执行写入
        try {
            await writeFile(
                WRITABLE_FILE,
                input.content,
                {
                    encoding: "utf8",
                    flag: "wx"
                }
            );

            return {
                success: true,
                output: {
                    path: input.path,
                    bytesWritten: Buffer.byteLength(
                        input.content, "utf8"
                    )
                }
            };

        } catch (error) {
            return {
                success: false,
                output: String(error)
            };
        }
    }
};



export const edit_file: Tool = {
    name: "edit_file",

    description:
        "Edit agent-demo.ts by replacing an exact text match. " +
        "The old text must occur exactly once.",

    parameters: {
        type: "object",
        properties: {
            path: {
                type: "string",
                enum: ["agent-demo.ts"]
            },
            oldText: {
                type: "string",
                description: "Exact existing text"
            },
            newText: {
                type: "string",
                description: "Replacement text"
            }
        },
        required: ["path", "oldText", "newText"],
        additionalProperties: false
    },

    async execute(input: unknown): Promise<Observation> {

        // 1. 参数验证
        if (
            typeof input !== "object" ||
            input === null ||
            !("path" in input) ||
            typeof input.path !== "string" ||
            !("oldText" in input) ||
            typeof input.oldText !== "string" ||
            input.oldText.length === 0 ||
            !("newText" in input) ||
            typeof input.newText !== "string"
        ) {
            return {
                success: false,
                output: "Invalid edit parameters"
            };
        }

        // 2. 权限验证
        if (input.path !== WRITABLE_PATH) {
            return {
                success: false,
                output: "Edit access is not permitted"
            };
        }

        const { path, oldText, newText } = input;

        try {
            const info = await lstat(WRITABLE_FILE);

            if (
                !info.isFile() ||
                info.isSymbolicLink() ||
                info.nlink !== 1
            ) {
                return {
                    success: false,
                    output: "Invalid target file"
                };
            }

            // 3. 读取当前文件
            const content = await readFile(
                WRITABLE_FILE,
                "utf8"
            );

            // 4. 定位原始内容
            const index = content.indexOf(oldText);

            if (index === -1) {
                return {
                    success: false,
                    output: "Original text not found"
                };
            }

            // 5. 拒绝有歧义的修改
            if (
                content.indexOf(oldText, index + 1) !== -1
            ) {
                return {
                    success: false,
                    output: "Multiple matches found. " +
                            "Provide more specific oldText."
                };
            }

            // 6. 生成修改后的内容
            const updated =
                content.slice(0, index) +
                newText +
                content.slice(index + oldText.length);

            // 7. 写回文件
            await writeFile(
                WRITABLE_FILE,
                updated,
                "utf8"
            );

            return {
                success: true,
                output: {
                    path,
                    oldText,
                    newText,
                    replacements: 1
                }
            };

        } catch (error) {
            return {
                success: false,
                output: String(error)
            };
        }
    }
};