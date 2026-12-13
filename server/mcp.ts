import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { family } from "../shared/family.ts";
const server = new McpServer({ name: "wellness", version: "1.0.0" });
server.registerTool(
  "check_family",
  {
    description:
      "Check a supplied family graph for invalid links and cycles. Use synthetic names and IDs only.",
    inputSchema: family.shape,
  },
  async (input) => {
    const valid = family.safeParse(input).success;
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            valid,
            members: input.people.length,
            links: input.people.reduce((n, p) => n + p.parents.length, 0),
          }),
        },
      ],
    };
  },
);
await server.connect(new StdioServerTransport());
