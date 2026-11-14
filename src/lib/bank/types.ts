// Tipos compartilhados entre servidor e navegador (sem dependências de servidor).

export type ProviderId = "pluggy" | "plaid";

export type ProviderStatus = "ok" | "sem_credenciais" | "sincronizando" | "erro";

export interface ProviderReport {
  provider: ProviderId;
  institution: string;
  status: ProviderStatus;
  message?: string | undefined;
  fetchedAt: string;
}

export interface AccountBalance {
  provider: ProviderId;
  institution: string;
  accountId: string;
  name: string;
  kind: "conta" | "cartao" | "outro";
  mask: string | null;
  currency: string;
  current: number;
  available: number | null;
  creditLimit: number | null;
}

export interface BalanceSnapshot {
  accounts: AccountBalance[];
  /** Saldo somado das contas (não cartões), agrupado por moeda. Nunca convertemos moedas. */
  totalsByCurrency: { currency: string; total: number }[];
  providers: ProviderReport[];
  fetchedAt: string;
}

export interface TransactionItem {
  id: string;
  provider: ProviderId;
  institution: string;
  accountName: string;
  description: string;
  merchant: string | null;
  /** Negativo = saída de dinheiro, positivo = entrada. */
  amount: number;
  currency: string;
  date: string;
  category: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type Industry = "banco" | "varejo" | "turismo";

export interface BankChatResult {
  reply: string;
  snapshot: BalanceSnapshot | null;
  transactions: TransactionItem[];
  toolsUsed: string[];
  error?: string | undefined;
}

/** Valor JSON serializável (para respostas das ferramentas MCP). */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
