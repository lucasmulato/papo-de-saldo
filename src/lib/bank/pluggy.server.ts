// Cliente Pluggy (https://api.pluggy.ai) usando o conector sandbox "Pluggy Bank".
import type { ProviderReport } from "./types";
import { getConnection, claimConnection, saveConnection, clearConnection } from "./connections.server";

const PLUGGY_API = "https://api.pluggy.ai";
export const PLUGGY_INSTITUTION = "Pluggy Bank";

export interface RawAccount {
  externalId: string;
  name: string;
  type: string;
  subtype: string | null;
  mask: string | null;
  currency: string;
  kind: "conta" | "cartao" | "outro";
  current: number;
  available: number | null;
  creditLimit: number | null;
}

export interface RawTransaction {
  externalId: string;
  accountExternalId: string;
  description: string;
  merchant: string | null;
  amount: number;
  currency: string;
  date: string;
  providerCategory: string | null;
}

export interface ProviderFetchResult {
  report: ProviderReport;
  accounts: RawAccount[];
  transactions: RawTransaction[];
}

async function pluggyFetch<T>(path: string, apiKey: string | null, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");
  if (apiKey) headers.set("X-API-KEY", apiKey);
  const res = await fetch(`${PLUGGY_API}${path}`, { ...init, headers });
  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`Pluggy ${init.method ?? "GET"} ${path} falhou [${res.status}]: ${body.slice(0, 300)}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface PluggyItem {
  id: string;
  status: string;
  executionStatus?: string;
  error?: { message?: string } | null;
}

async function findSandboxConnectorId(apiKey: string): Promise<number> {
  const data = await pluggyFetch<{ results: { id: number; name: string; type: string; sandbox?: boolean; isOpenFinance?: boolean }[] }>(
    `/connectors?sandbox=true&name=${encodeURIComponent("Pluggy Bank")}`,
    apiKey,
  );
  const candidates = data.results.filter((c) => c.sandbox !== false && c.name.toLowerCase().includes("pluggy bank"));
  const preferred =
    candidates.find((c) => c.type === "PERSONAL_BANK" && !c.isOpenFinance) ??
    candidates.find((c) => c.type === "PERSONAL_BANK") ??
    candidates[0];
  if (!preferred) throw new Error("Conector sandbox Pluggy Bank não encontrado na sua conta Pluggy.");
  return preferred.id;
}

async function waitForItem(apiKey: string, itemId: string, timeoutMs: number): Promise<PluggyItem> {
  const started = Date.now();
  let item = await pluggyFetch<PluggyItem>(`/items/${itemId}`, apiKey);
  while (item.status === "UPDATING" && Date.now() - started < timeoutMs) {
    await sleep(2000);
    item = await pluggyFetch<PluggyItem>(`/items/${itemId}`, apiKey);
  }
  return item;
}

function dateDaysAgo(days: number) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

export async function fetchPluggy(): Promise<ProviderFetchResult> {
  const fetchedAt = new Date().toISOString();
  const base = { provider: "pluggy" as const, institution: PLUGGY_INSTITUTION, fetchedAt };
  const clientId = process.env["PLUGGY_CLIENT_ID"];
  const clientSecret = process.env["PLUGGY_CLIENT_SECRET"];
  if (!clientId || !clientSecret) {
    return {
      report: { ...base, status: "sem_credenciais", message: "Credenciais da Pluggy não configuradas." },
      accounts: [],
      transactions: [],
    };
  }

  try {
    const { apiKey } = await pluggyFetch<{ apiKey: string }>("/auth", null, {
      method: "POST",
      body: JSON.stringify({ clientId, clientSecret }),
    });

    let conn = await getConnection("pluggy");
    if (!conn?.external_item_id) {
      const claimed = await claimConnection("pluggy");
      if (!claimed) {
        return {
          report: { ...base, status: "sincronizando", message: "Conectando ao Pluggy Bank, tente em alguns segundos." },
          accounts: [],
          transactions: [],
        };
      }
      try {
        const connectorId = await findSandboxConnectorId(apiKey);
        const item = await pluggyFetch<PluggyItem>("/items", apiKey, {
          method: "POST",
          body: JSON.stringify({ connectorId, parameters: { user: "user-ok", password: "password-ok" } }),
        });
        conn = await saveConnection("pluggy", { external_item_id: item.id, status: "connected" });
      } catch (e) {
        await clearConnection("pluggy");
        throw e;
      }
    }

    let item: PluggyItem;
    try {
      item = await waitForItem(apiKey, conn.external_item_id!, 25000);
    } catch (e) {
      // Itens sandbox sem atualização por 30 dias são apagados pela Pluggy: recria no próximo pedido.
      if ((e as { status?: number }).status === 404) await clearConnection("pluggy");
      throw e;
    }

    if (item.status === "UPDATING") {
      return {
        report: { ...base, status: "sincronizando", message: "A Pluggy ainda está sincronizando o Pluggy Bank." },
        accounts: [],
        transactions: [],
      };
    }
    if (item.status === "LOGIN_ERROR") {
      await clearConnection("pluggy");
      throw new Error(item.error?.message ?? "Falha de login no Pluggy Bank.");
    }

    const accountsRes = await pluggyFetch<{
      results: {
        id: string;
        type: string;
        subtype?: string;
        name: string;
        marketingName?: string | null;
        number?: string | null;
        balance: number;
        currencyCode: string;
        creditData?: { availableCreditLimit?: number | null; creditLimit?: number | null } | null;
      }[];
    }>(`/accounts?itemId=${item.id}`, apiKey);

    const accounts: RawAccount[] = accountsRes.results.map((a) => ({
      externalId: a.id,
      name: a.marketingName || a.name,
      type: a.type,
      subtype: a.subtype ?? null,
      mask: a.number ? a.number.slice(-4) : null,
      currency: a.currencyCode || "BRL",
      kind: a.type === "BANK" ? "conta" : a.type === "CREDIT" ? "cartao" : "outro",
      current: a.balance,
      available: a.type === "CREDIT" ? (a.creditData?.availableCreditLimit ?? null) : a.balance,
      creditLimit: a.creditData?.creditLimit ?? null,
    }));

    const from = dateDaysAgo(90);
    const txLists = await Promise.all(
      accounts.map((acc) =>
        pluggyFetch<{
          results: {
            id: string;
            description: string;
            amount: number;
            currencyCode: string;
            date: string;
            category?: string | null;
            type?: "DEBIT" | "CREDIT";
            merchant?: { name?: string | null; businessName?: string | null } | null;
          }[];
        }>(`/transactions?accountId=${acc.externalId}&from=${from}&pageSize=500`, apiKey).then((r) =>
          r.results.map<RawTransaction>((t) => {
            const abs = Math.abs(t.amount);
            const signed = t.type === "DEBIT" ? -abs : t.type === "CREDIT" ? abs : t.amount;
            return {
              externalId: t.id,
              accountExternalId: acc.externalId,
              description: t.description,
              merchant: t.merchant?.businessName || t.merchant?.name || null,
              amount: signed,
              currency: t.currencyCode || acc.currency,
              date: t.date.slice(0, 10),
              providerCategory: t.category ?? null,
            };
          }),
        ),
      ),
    );

    return { report: { ...base, status: "ok" }, accounts, transactions: txLists.flat() };
  } catch (e) {
    console.error("[pluggy]", e);
    return {
      report: { ...base, status: "erro", message: e instanceof Error ? e.message : "Erro desconhecido na Pluggy." },
      accounts: [],
      transactions: [],
    };
  }
}
