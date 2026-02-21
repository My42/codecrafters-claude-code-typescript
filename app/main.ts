import OpenAI from "openai";
import { readFileSync, writeFileSync } from "fs";
import { execSync } from "child_process";

import type { ChatCompletionMessageToolCall, ChatCompletionMessageFunctionToolCall, ChatCompletionMessageParam, ChatCompletionToolMessageParam, ChatCompletionTool } from "openai/resources";

const TOOLS: Record<string, Function> = {
  "Read": (args: { "filePath": string }) => {
    return readFileSync(args["filePath"], "utf-8");
  },
  "Write": (args: { "filePath": string, "content": string }) => {
    writeFileSync(args["filePath"], args["content"]);
    return "File written successfully";
  },
  "Bash": (args: { "command": string }) => {
    return execSync(args["command"], { encoding: "utf-8" });
  }
}

function exec_tools(tool_calls: ChatCompletionMessageToolCall[]): ChatCompletionToolMessageParam[] {
  let has_one_tool_call = false
  const msg: ChatCompletionToolMessageParam[] = []

  for (const calls of tool_calls) {
    const { type, id } = calls

    if (type === 'function') {
      const { name, arguments: args } = calls.function

      if (TOOLS[name]) {
        const output = TOOLS[name]?.(JSON.parse(args))
        msg.push({content: output, role: 'tool', tool_call_id: id})
        has_one_tool_call = true
      }
    }
  }

  // console.error("Tool messages", msg)

  return msg
}

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const messages: ChatCompletionMessageParam[] = [{ role: "user", content: prompt }]
  const tools: ChatCompletionTool[] = [
        {
          type: "function",
          function: {
            name: "Read",
            description: "Read and return the contents of a file",
            parameters: {
              type: "object",
              properties: {
                filePath: {
                  type: "string",
                  description: "The path to the file to read"
                }
              },
              required: ["filePath"]
            }
          }
        },
        {
          type: "function",
          function: {
            name: "Write",
            description: "Write content to a file, creating it if it doesn't exist or overwriting if it does",
            parameters: {
              type: "object",
              properties: {
                filePath: {
                  type: "string",
                  description: "The path to the file to write"
                },
                content: {
                  type: "string",
                  description: "The content to write to the file"
                }
              },
              required: ["filePath", "content"]
            }
          }
        },
        {
          type: "function",
          function: {
            name: "Bash",
            description: "Run a shell command and return its output",
            parameters: {
              type: "object",
              properties: {
                command: {
                  type: "string",
                  description: "The shell command to execute"
                }
              },
              required: ["command"]
            }
          }
        }
      ]

  let is_finished = false

  while (is_finished === false) {
    console.error("WHILE")
    console.error("NEW MESSAGE =", JSON.stringify(messages))
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages,
      tools,
    });

    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }

    // You can use print statements as follows for debugging, they'll be visible when running tests.
    // console.error("Logs from your program will appear here!");

    const { content, tool_calls } = response.choices[0].message
    // console.error("NEW MESSAGE =", JSON.stringify({"current": messages, "new": { content, tool_calls }}))

    messages.push({"role": "assistant", content, tool_calls})

    if (tool_calls) {
      const tool_msg = exec_tools(tool_calls);
      messages.push(...tool_msg)  
    } else {
      is_finished = true
      console.log(content)
    }
  }
}

main();
