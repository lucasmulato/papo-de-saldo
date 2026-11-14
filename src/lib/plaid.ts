// Atalhos MCP para a Plaid sandbox (os dados vêm sempre da API real, via servidor).
import { callMCP } from "./mcp";

export const getPlaidBalance = (accountId: string | null = null) => callMCP("plaid.getBalance", { accountId });

export const getPlaidTransactions = (accountId: string | null = null) =>
  callMCP("plaid.getTransactions", { accountId, limite: null, categoria: null, dias: null, tipo: null });
