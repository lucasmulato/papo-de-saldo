// Ferramentas no formato MCP (nome, descrição, inputSchema, handler) que o assistente usa
// para ler os dados recém-sincronizados da Pluggy e da Plaid. Nenhuma ferramenta inventa valores:
// tudo sai das tabelas preenchidas nesta mesma requisição.
import { tool } from "ai";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CATEGORIES, matchCategoryQuery } from "@/lib/bank/categories";
import { formatCurrency } from "@/lib/bank/format";
import type { BalanceSnapshot, ProviderId, TransactionItem } from "@/lib/bank/types";

export interface ToolCollector {
  transactions: TransactionItem[];
  toolsUsed: string[];
}

interface Ctx {
  snapshot: BalanceSnapshot;
  liveProviders: ProviderId[];
  collector: ToolCollector;
}

type TxRow = {
  id: string;
  provider: string;
  description: string;
  merchant: string | null;
  amount: number;
  currency: string;
  date: string;
  category: string;
  accounts: { name: string; institution: string } | null;
};

async function queryTransactions(
  ctx: Ctx,
  opts: { categoria: string | null; dias: number | null; tipo: "entrada" | "saida" | null; limite: number },
) {
  if (ctx.liveProviders.length === 0) return { rows: [] as TxRow[], categoria: null as string | null };
  const category = opts.categoria ? matchCategoryQuery(opts.categoria) : null;
  let q = supabaseAdmin
    .from("transactions")
    .select("id, provider, description, merchant, amount, currency, date, category, accounts(name, institution)")
    .in("provider", ctx.liveProviders)
    .order("date", { ascending: false })
    .limit(opts.limite);
  if (opts.dias) q = q.gte("date", new Date(Date.now() - opts.dias * 86400000).toISOString().slice(0, 10));
  if (category) q = q.eq("category", category);
  if (opts.tipo === "saida") q = q.lt("amount", 0);
  if (opts.tipo === "entrada") q = q.gt("amount", 0);
  const { data, error } = await q;
  if (error) throw new Error(`Falha ao consultar transações: ${error.message}`);
  return { rows: (data ?? []) as unknown as TxRow[], categoria: category ?? (opts.categoria ? `sem correspondência para "${opts.categoria}"` : null) };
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

function remember(ctx: Ctx, name: string, items: TransactionItem[]) {
  ctx.collector.toolsUsed.push(name);
  const seen = new Set(ctx.collector.transactions.map((t) => t.id));
  for (const t of items) if (!seen.has(t.id)) ctx.collector.transactions.push(t);
}

export function createBankTools(ctx: Ctx) {
  return {
    consultar_saldos: tool({
      description:
        "Retorna o saldo atual de cada conta e cartão do cliente, consultado agora na Pluggy e na Plaid, e o total por moeda.",
      inputSchema: z.object({}),
      execute: async () => {
        ctx.collector.toolsUsed.push("consultar_saldos");
        return {
          fontes: ctx.snapshot.providers.map((p) => ({ provedor: p.provider, instituicao: p.institution, status: p.status, aviso: p.message ?? null })),
          contas: ctx.snapshot.accounts.map((a) => ({
            instituicao: a.institution,
            conta: a.name,
            tipo: a.kind === "conta" ? "conta corrente/poupança" : a.kind === "cartao" ? "cartão de crédito (saldo = fatura)" : "outro",
            moeda: a.currency,
            saldo_formatado: formatCurrency(a.current, a.currency),
            disponivel_formatado: a.available === null ? null : formatCurrency(a.available, a.currency),
          })),
          totais_em_conta: ctx.snapshot.totalsByCurrency.map((t) => ({ moeda: t.currency, total_formatado: formatCurrency(t.total, t.currency) })),
        };
      },
    }),

    listar_transacoes: tool({
      description:
        "Lista as transações mais recentes do cliente (Pluggy e Plaid). Pode filtrar por categoria, período em dias e tipo (entrada ou saída).",
      inputSchema: z.object({
        limite: z.number().nullable().describe("Quantidade de transações (padrão 8, máximo 30)."),
        categoria: z.string().nullable().describe(`Categoria em português. Opções: ${CATEGORIES.join(", ")}.`),
        dias: z.number().nullable().describe("Considerar apenas os últimos N dias."),
        tipo: z.enum(["entrada", "saida"]).nullable().describe("Filtrar por entradas ou saídas."),
      }),
      execute: async ({ limite, categoria, dias, tipo }) => {
        const lim = Math.min(Math.max(Math.round(limite ?? 8), 1), 30);
        const { rows, categoria: cat } = await queryTransactions(ctx, { categoria, dias, tipo, limite: lim });
        const items = rows.map(toItem);
        remember(ctx, "listar_transacoes", items);
        return {
          categoria_aplicada: cat,
          quantidade: items.length,
          transacoes: items.map((t) => ({
            data: t.date,
            descricao: t.merchant || t.description,
            categoria: t.category,
            instituicao: t.institution,
            valor_formatado: formatCurrency(t.amount, t.currency),
            tipo: t.amount < 0 ? "saída" : "entrada",
          })),
        };
      },
    }),

    resumo_gastos: tool({
      description:
        "Soma os gastos (saídas) do cliente por categoria em um período. Use para perguntas como 'quanto gastei em turismo?'.",
      inputSchema: z.object({
        categoria: z.string().nullable().describe(`Categoria em português, ou null para todas. Opções: ${CATEGORIES.join(", ")}.`),
        dias: z.number().nullable().describe("Período em dias (padrão 90)."),
      }),
      execute: async ({ categoria, dias }) => {
        const period = Math.min(Math.max(Math.round(dias ?? 90), 1), 365);
        const { rows, categoria: cat } = await queryTransactions(ctx, { categoria, dias: period, tipo: "saida", limite: 1000 });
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
          .map((g) => ({ ...g, total: Math.round(g.total * 100) / 100, total_formatado: formatCurrency(g.total, g.moeda) }));
        const items = rows
          .slice()
          .sort((a, b) => Number(a.amount) - Number(b.amount))
          .slice(0, categoria ? 8 : 5)
          .map(toItem);
        remember(ctx, "resumo_gastos", categoria ? items : []);
        return {
          periodo_dias: period,
          categoria_aplicada: cat,
          resumo,
          maiores_gastos: items.map((t) => ({
            data: t.date,
            descricao: t.merchant || t.description,
            valor_formatado: formatCurrency(t.amount, t.currency),
          })),
        };
      },
    }),
  };
}

/** Catálogo no formato MCP `tools/list`, útil para documentação e depuração. */
export const BANK_TOOL_CATALOG = [
  { name: "consultar_saldos", description: "Saldos atuais por conta e totais por moeda." },
  { name: "listar_transacoes", description: "Transações recentes com filtros de categoria, período e tipo." },
  { name: "resumo_gastos", description: "Total de gastos por categoria em um período." },
] as const;
