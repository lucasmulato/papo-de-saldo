// Cliente MCP do navegador: chama a função "bank-chat" do servidor com { tool, params }.
import { bankMcp } from "./bank-chat.functions";

export type McpToolName =
  | "pluggy.getBalance"
  | "plaid.getBalance"
  | "pluggy.getTransactions"
  | "plaid.getTransactions"
  | "supabase.getAccounts"
  | "bank.getSpendingSummary"
  | "bank-chat";

export async function callMCP(tool: McpToolName, params: Record<string, unknown> = {}) {
  const res = await bankMcp({ data: { tool, params } });
  if (!res.ok) throw new Error(res.error);
  return res.result;
}
