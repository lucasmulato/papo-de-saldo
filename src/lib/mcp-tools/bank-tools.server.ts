// Servidor de ferramentas no formato MCP (nome, descrição, inputSchema, handler).
// Nomes públicos seguem o padrão "provedor.metodo" (pluggy.getBalance, plaid.getTransactions,
// supabase.getAccounts...). Nenhuma ferramenta inventa valores: tudo vem da Pluggy/Plaid
// consultadas nesta mesma requisição e gravadas nas tabelas accounts, balances e transactions.
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CATEGORIES, matchCategoryQuery } from "@/lib/bank/categories";
import { formatCurrency } from "@/lib/bank/format";
import type { BalanceSnapshot, ProviderId, TransactionItem } from "@/lib/bank/types";

export interface ToolCollector {
  transactions: TransactionItem[];
  toolsUsed: string[];
}

export interface BankToolContext {
  snapshot: BalanceSnapshot;
  liveProviders: ProviderId[];
  collector: ToolCollector;
}

const NO_DATA = "Não consegui buscar no momento";

type TxRow = {
  id: string;
  provider: string;
  description: string;
  merchant: string | null;
  amount: number;
  currency: string;
  date: string;
  category: string;
  accounts: { name: string; institution: string; external_id: string } | null;
};

async function queryTransactions(
  ctx: BankToolContext,
  opts: {
    providers: ProviderId[];
    accountId: string | null;
    categoria: string | null;
    dias: number | null;
    tipo: "entrada" | "saida" | null;
    limite: number;
  },
) {
  const providers = opts.providers.filter((p) => ctx.liveProviders.includes(p));
  if (providers.length === 0) return { rows: [] as TxRow[], categoria: null as string | null, disponivel: false };
  const category = opts.categoria ? matchCategoryQuery(opts.categoria) : null;
  let q = supabaseAdmin
    .from("transactions")
    .select(
      `id, provider, description, merchant, amount, currency, date, category, accounts${opts.accountId ? "!inner" : ""}(name, institution, external_id)`,
    )
    .in("provider", providers)
    .order("date", { ascending: false })
    .limit(opts.limite);
  if (opts.accountId) q = q.eq("accounts.external_id", opts.accountId);
  if (opts.dias) q = q.gte("date", new Date(Date.now() - opts.dias * 86400000).toISOString().slice(0, 10));
  if (category) q = q.eq("category", category);
  if (opts.tipo === "saida") q = q.lt("amount", 0);
  if (opts.tipo === "entrada") q = q.gt("amount", 0);
  const { data, error } = await q;
  if (error) throw new Error(`Falha ao consultar transações: ${error.message}`);
  return {
    rows: (data ?? []) as unknown as TxRow[],
    categoria: category ?? (opts.categoria ? `sem correspondência para "${opts.categoria}"` : null),
    disponivel: true,
  };
}

function toItem(r: TxRow): TransactionItem {
  return {
    id: r.id,
    provider: r.provider as ProviderId,
    institution: r.accounts?.institution ?? r.provider,
    accountName: r.accounts?.name ?? "",
    description: r.description,
    merchant: r.merchant,
    amount: Number(r.amount),
    currency: r.currency,
    date: r.date,
    category: r.category,
  };
}

function remember(ctx: BankToolContext, items: TransactionItem[]) {
  const seen = new Set(ctx.collector.transactions.map((t) => t.id));
  for (const t of items) if (!seen.has(t.id)) ctx.collector.transactions.push(t);
}

function balancesFor(ctx: BankToolContext, provider: ProviderId, accountId: string | null) {
  const report = ctx.snapshot.providers.find((p) => p.provider === provider);
  if (!ctx.liveProviders.includes(provider)) {
    return { disponivel: false, mensagem: NO_DATA, motivo: report?.message ?? null, contas: [] };
  }
  const accounts = ctx.snapshot.accounts.filter(
    (a) => a.provider === provider && (!accountId || a.accountId === accountId),
  );
  return {
    disponivel: true,
    instituicao: report?.institution ?? provider,
    consultado_em: report?.fetchedAt ?? null,
    contas: accounts.map((a) => ({
      account_id: a.accountId,
      conta: a.name,
      tipo: a.kind === "conta" ? "conta corrente/poupança" : a.kind === "cartao" ? "cartão de crédito (saldo = fatura)" : "outro",
      moeda: a.currency,
      saldo_formatado: formatCurrency(a.current, a.currency),
      disponivel_formatado: a.available === null ? null : formatCurrency(a.available, a.currency),
    })),
  };
}

function transactionsTool(provider: ProviderId) {
  return {
    description: `Lista as transações recentes vindas da ${provider === "pluggy" ? "Pluggy (Pluggy Bank, em R$)" : "Plaid sandbox (First Platypus Bank, em US$)"}. Filtros opcionais: conta, categoria, período em dias e tipo.`,
    inputSchema: z.object({
      accountId: z.string().nullable().describe("ID da conta (account_id) ou null para todas."),
      limite: z.number().nullable().describe("Quantidade (padrão 8, máximo 30)."),
      categoria: z.string().nullable().describe(`Categoria em português. Opções: ${CATEGORIES.join(", ")}.`),
      dias: z.number().nullable().describe("Apenas os últimos N dias."),
      tipo: z.enum(["entrada", "saida"]).nullable().describe("Entradas ou saídas."),
    }),
    handler: async (
      input: { accountId: string | null; limite: number | null; categoria: string | null; dias: number | null; tipo: "entrada" | "saida" | null },
      ctx: BankToolContext,
    ) => {
      const lim = Math.min(Math.max(Math.round(input.limite ?? 8), 1), 30);
      const { rows, categoria, disponivel } = await queryTransactions(ctx, {
        providers: [provider],
        accountId: input.accountId,
        categoria: input.categoria,
        dias: input.dias,
        tipo: input.tipo,
        limite: lim,
      });
      if (!disponivel) return { disponivel: false, mensagem: NO_DATA, transacoes: [] };
      const items = rows.map(toItem);
      remember(ctx, items);
      return {
        disponivel: true,
        categoria_aplicada: categoria,
        quantidade: items.length,
        transacoes: items.map((t) => ({
          data: t.date,
          descricao: t.merchant || t.description,
          categoria: t.category,
          conta: t.accountName,
          valor_formatado: formatCurrency(t.amount, t.currency),
          tipo: t.amount < 0 ? "saída" : "entrada",
        })),
      };
    },
  };
}

const emptyInput = z.object({ accountId: z.string().nullable().describe("ID da conta ou null para todas.") });

/** Registro MCP: cada entrada equivale a um item de `tools/list` + seu `tools/call`. */
export const BANK_MCP_TOOLS = {
  "pluggy.getBalance": {
    description: "Saldo atual das contas e cartões no Pluggy Bank (Pluggy), consultado agora.",
    inputSchema: emptyInput,
    handler: async (input: { accountId: string | null }, ctx: BankToolContext) => balancesFor(ctx, "pluggy", input.accountId),
  },
  "plaid.getBalance": {
    description: "Saldo atual das contas no First Platypus Bank (Plaid sandbox), consultado agora.",
    inputSchema: emptyInput,
    handler: async (input: { accountId: string | null }, ctx: BankToolContext) => balancesFor(ctx, "plaid", input.accountId),
  },
  "pluggy.getTransactions": transactionsTool("pluggy"),
  "plaid.getTransactions": transactionsTool("plaid"),
  "supabase.getAccounts": {
    description:
      "Lista todas as contas do cliente gravadas no banco do app (Pluggy + Plaid) com o saldo mais recente e o total em conta por moeda.",
    inputSchema: z.object({}),
    handler: async (_input: Record<string, never>, ctx: BankToolContext) => {
      if (ctx.liveProviders.length === 0) return { disponivel: false, mensagem: NO_DATA, contas: [] };
      const { data, error } = await supabaseAdmin
        .from("accounts")
        .select("external_id, provider, institution, name, type, currency, balances(current, available, fetched_at)")
        .in("provider", ctx.liveProviders)
        .order("fetched_at", { referencedTable: "balances", ascending: false })
        .limit(1, { referencedTable: "balances" });
      if (error) throw new Error(`Falha ao ler contas: ${error.message}`);
      return {
        disponivel: true,
        contas: (data ?? []).map((a) => {
          const b = a.balances[0];
          return {
            account_id: a.external_id,
            provedor: a.provider,
            instituicao: a.institution,
            conta: a.name,
            tipo: a.type,
            moeda: a.currency,
            saldo_formatado: b ? formatCurrency(Number(b.current), a.currency) : null,
            atualizado_em: b?.fetched_at ?? null,
          };
        }),
        totais_em_conta: ctx.snapshot.totalsByCurrency.map((t) => ({
          moeda: t.currency,
          total_formatado: formatCurrency(t.total, t.currency),
        })),
      };
    },
  },
  "bank.getSpendingSummary": {
    description:
      "Soma os gastos (saídas) por categoria em um período, nas duas fontes. Use para perguntas como 'quanto gastei em turismo?'.",
    inputSchema: z.object({
      categoria: z.string().nullable().describe(`Categoria em português ou null para todas. Opções: ${CATEGORIES.join(", ")}.`),
      dias: z.number().nullable().describe("Período em dias (padrão 90)."),
    }),
    handler: async (input: { categoria: string | null; dias: number | null }, ctx: BankToolContext) => {
      const period = Math.min(Math.max(Math.round(input.dias ?? 90), 1), 365);
      const { rows, categoria, disponivel } = await queryTransactions(ctx, {
        providers: ["pluggy", "plaid"],
        accountId: null,
        categoria: input.categoria,
        dias: period,
        tipo: "saida",
        limite: 1000,
      });
      if (!disponivel) return { disponivel: false, mensagem: NO_DATA, resumo: [] };
      const groups = new Map<string, { categoria: string; moeda: string; total: number; quantidade: number }>();
      for (const r of rows) {
        const key = `${r.category}|${r.currency}`;
        const g = groups.get(key) ?? { categoria: r.category, moeda: r.currency, total: 0, quantidade: 0 };
        g.total += Math.abs(Number(r.amount));
        g.quantidade += 1;
        groups.set(key, g);
      }
      const resumo = [...groups.values()]
        .sort((a, b) => b.total - a.total)
        .map((g) => ({ categoria: g.categoria, moeda: g.moeda, quantidade: g.quantidade, total_formatado: formatCurrency(g.total, g.moeda) }));
      const top = rows
        .slice()
        .sort((a, b) => Number(a.amount) - Number(b.amount))
        .slice(0, input.categoria ? 8 : 5)
        .map(toItem);
      if (input.categoria) remember(ctx, top);
      return {
        disponivel: true,
        periodo_dias: period,
        categoria_aplicada: categoria,
        resumo,
        maiores_gastos: top.map((t) => ({
          data: t.date,
          descricao: t.merchant || t.description,
          valor_formatado: formatCurrency(t.amount, t.currency),
        })),
      };
    },
  },
} as const;

export type BankToolName = keyof typeof BANK_MCP_TOOLS;

export function isBankToolName(name: string): name is BankToolName {
  return Object.prototype.hasOwnProperty.call(BANK_MCP_TOOLS, name);
}

/** Equivalente a `tools/call`: valida a entrada e executa a ferramenta. */
export async function callBankTool(name: BankToolName, params: unknown, ctx: BankToolContext): Promise<unknown> {
  const def = BANK_MCP_TOOLS[name];
  const input = def.inputSchema.parse(params ?? {});
  ctx.collector.toolsUsed.push(name);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (def.handler as (i: any, c: BankToolContext) => Promise<unknown>)(input, ctx);
}

/** Expõe o catálogo MCP ao modelo. Funções do modelo não aceitam ".", então usamos "_" no nome. */
export function toModelTools(ctx: BankToolContext): ToolSet {
  const tools: ToolSet = {};
  for (const name of Object.keys(BANK_MCP_TOOLS) as BankToolName[]) {
    const def = BANK_MCP_TOOLS[name];
    tools[name.replace(".", "_")] = tool({
      description: `[MCP ${name}] ${def.description}`,
      inputSchema: def.inputSchema as z.ZodType<Record<string, unknown>>,
      execute: async (input: Record<string, unknown>) => callBankTool(name, input, ctx),
    });
  }
  return tools;
}
