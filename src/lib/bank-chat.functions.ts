// Equivalente à Edge Function "bank-chat" (neste projeto, funções de servidor do próprio app):
// - bankChat: recebe a conversa, busca dados na Pluggy/Plaid e só então gera a resposta.
// - bankMcp: chamada direta a uma ferramenta MCP ({ tool, params }).
// - getBalanceSnapshot: saldo atual para o BalanceCard.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Json } from "./bank/types";

const chatInput = z.object({
  industry: z.enum(["banco", "varejo", "turismo"]),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .min(1)
    .max(40),
});

export const bankChat = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => chatInput.parse(data))
  .handler(async ({ data }) => {
    const { runBankChat } = await import("./bank/chat.server");
    return runBankChat(data.messages, data.industry);
  });

const mcpInput = z.object({
  tool: z.string().min(1).max(64),
  params: z.record(z.unknown()).nullable().optional(),
});

export const bankMcp = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => mcpInput.parse(data))
  .handler(async ({ data }) => {
    // Atalho compatível com callMCP('bank-chat', { query }): conversa completa (dados + IA).
    if (data.tool === "bank-chat") {
      const query = typeof data.params?.["query"] === "string" ? (data.params["query"] as string).slice(0, 4000) : "";
      if (!query) return { ok: false as const, error: "Informe params.query." };
      const { runBankChat } = await import("./bank/chat.server");
      const chat = await runBankChat([{ role: "user", content: query }], "banco");
      return {
        ok: true as const,
        tool: data.tool,
        result: { answer: chat.reply, rawData: JSON.parse(JSON.stringify({ snapshot: chat.snapshot, transactions: chat.transactions })) as Json } as Json,
      };
    }
    const { isBankToolName, callBankTool } = await import("./mcp-tools/bank-tools.server");
    if (!isBankToolName(data.tool)) {
      return { ok: false as const, error: `Ferramenta MCP desconhecida: ${data.tool}` };
    }
    const { syncProviders } = await import("./bank/sync.server");
    const { snapshot, liveProviders } = await syncProviders();
    const result = await callBankTool(data.tool, data.params ?? {}, {
      snapshot,
      liveProviders,
      collector: { transactions: [], toolsUsed: [] },
    });
    return { ok: true as const, tool: data.tool, result: JSON.parse(JSON.stringify(result)) as Json };
  });

export const getBalanceSnapshot = createServerFn({ method: "POST" }).handler(async () => {
  const { syncProviders } = await import("./bank/sync.server");
  const { snapshot } = await syncProviders();
  return snapshot;
});
