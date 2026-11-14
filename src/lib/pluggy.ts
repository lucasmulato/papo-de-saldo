// Atalhos MCP para a Pluggy (os dados vêm sempre da API real, via servidor).
import { callMCP } from "./mcp";

export const getPluggyBalance = (accountId: string | null = null) => callMCP("pluggy.getBalance", { accountId });

export const getPluggyTransactions = (accountId: string | null = null) =>
  callMCP("pluggy.getTransactions", { accountId, limite: null, categoria: null, dias: null, tipo: null });
