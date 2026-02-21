import OpenAI from "openai";
import { readFileSync } from "fs";

import type { ChatCompletionMessageToolCall, ChatCompletionMessageFunctionToolCall, ChatCompletionMessageParam } from "openai/resources";

const TOOLS: Record<string, Function> = {
  "Read": (args: { "filePath": string }) => {
    return readFileSync(args["filePath"], "utf-8");
  }
}

function exec_tools(tool_calls: ChatCompletionMessageToolCall[]): boolean {
  let has_one_tool_call = false

  for (const calls of tool_calls) {
    const { type } = calls

    if (type === 'function') {
      const { name, arguments: args } = calls.function

      if (TOOLS[name]) {
        const output = TOOLS[name]?.(JSON.parse(args))
        console.log(output)
        has_one_tool_call = true
      }
    }
  }

  return has_one_tool_call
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

  let is_finished = false

  while (is_finished === false) {
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages,
      tools: [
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
        }
      ]
    });

    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }

    // You can use print statements as follows for debugging, they'll be visible when running tests.
    console.error("Logs from your program will appear here!");

    // TODO: Uncomment the lines below to pass the first stage
    const { content, tool_calls } = response.choices[0].message

    console.error("CONTENT =", content)

    if (content) {
      console.log(content);
    }

    if (tool_calls) {
      exec_tools(tool_calls);
    } else {
      is_finished = true
    }
  }
}

main();
