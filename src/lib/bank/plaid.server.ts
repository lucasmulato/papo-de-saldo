// Cliente Plaid sandbox (https://sandbox.plaid.com) com a instituição de testes First Platypus Bank.
import { getConnection, claimConnection, saveConnection, clearConnection } from "./connections.server";
import type { ProviderFetchResult, RawAccount, RawTransaction } from "./pluggy.server";

const PLAID_API = "https://sandbox.plaid.com";
const SANDBOX_INSTITUTION_ID = "ins_109508";
export const PLAID_INSTITUTION = "First Platypus Bank (Plaid)";

class PlaidError extends Error {
  constructor(
    message: string,
    public code: string | undefined,
    public status: number,
  ) {
    super(message);
  }
}

async function plaidPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${PLAID_API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env["PLAID_CLIENT_ID"],
      secret: process.env["PLAID_SECRET"],
      ...body,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    let code: string | undefined;
    let message = text.slice(0, 300);
    try {
      const parsed = JSON.parse(text) as { error_code?: string; error_message?: string };
      code = parsed.error_code;
      message = parsed.error_message ?? message;
    } catch {
      /* corpo não-JSON */
    }
    throw new PlaidError(`Plaid ${path} falhou [${res.status}] ${code ?? ""}: ${message}`, code, res.status);
  }
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchPlaid(): Promise<ProviderFetchResult> {
  const fetchedAt = new Date().toISOString();
  const base = { provider: "plaid" as const, institution: PLAID_INSTITUTION, fetchedAt };
  if (!process.env["PLAID_CLIENT_ID"] || !process.env["PLAID_SECRET"]) {
    return {
      report: { ...base, status: "sem_credenciais", message: "Credenciais da Plaid não configuradas." },
      accounts: [],
      transactions: [],
    };
  }

  try {
    let conn = await getConnection("plaid");
    if (!conn?.access_token) {
      const claimed = await claimConnection("plaid");
      if (!claimed) {
        return {
          report: { ...base, status: "sincronizando", message: "Conectando ao sandbox da Plaid." },
          accounts: [],
          transactions: [],
        };
      }
      try {
        const { public_token } = await plaidPost<{ public_token: string }>("/sandbox/public_token/create", {
          institution_id: SANDBOX_INSTITUTION_ID,
          initial_products: ["transactions"],
          options: { transactions: { days_requested: 90 } },
        });
        const exchanged = await plaidPost<{ access_token: string; item_id: string }>("/item/public_token/exchange", {
          public_token,
        });
        conn = await saveConnection("plaid", {
          access_token: exchanged.access_token,
          external_item_id: exchanged.item_id,
          status: "connected",
        });
      } catch (e) {
        await clearConnection("plaid");
        throw e;
      }
    }
    const accessToken = conn.access_token!;

    let balanceRes: {
      accounts: {
        account_id: string;
        name: string;
        official_name?: string | null;
        mask?: string | null;
        type: string;
        subtype?: string | null;
        balances: { current: number | null; available: number | null; limit: number | null; iso_currency_code: string | null };
      }[];
    };
    try {
      balanceRes = await plaidPost("/accounts/balance/get", { access_token: accessToken });
    } catch (e) {
      if (e instanceof PlaidError && (e.code === "INVALID_ACCESS_TOKEN" || e.code === "ITEM_NOT_FOUND")) {
        await clearConnection("plaid");
      }
      throw e;
    }

    const accounts: RawAccount[] = balanceRes.accounts
      .filter((a) => a.balances.current !== null)
      .map((a) => ({
        externalId: a.account_id,
        name: a.official_name || a.name,
        type: a.type,
        subtype: a.subtype ?? null,
        mask: a.mask ?? null,
        currency: a.balances.iso_currency_code || "USD",
        kind: a.type === "depository" ? "conta" : a.type === "credit" ? "cartao" : "outro",
        current: a.balances.current as number,
        available: a.balances.available,
        creditLimit: a.balances.limit,
      }));

    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
    let transactions: RawTransaction[] = [];
    let pendingMessage: string | undefined;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const txRes = await plaidPost<{
          transactions: {
            transaction_id: string;
            account_id: string;
            amount: number;
            iso_currency_code: string | null;
            date: string;
            name: string;
            merchant_name?: string | null;
            personal_finance_category?: { primary?: string; detailed?: string } | null;
            category?: string[] | null;
          }[];
        }>("/transactions/get", {
          access_token: accessToken,
          start_date: start,
          end_date: end,
          options: { count: 250, offset: 0 },
        });
        // Na Plaid, valor positivo = dinheiro saindo da conta. Invertemos para o padrão do app.
        transactions = txRes.transactions.map((t) => ({
          externalId: t.transaction_id,
          accountExternalId: t.account_id,
          description: t.name,
          merchant: t.merchant_name ?? null,
          amount: -t.amount,
          currency: t.iso_currency_code || "USD",
          date: t.date,
          providerCategory:
            t.personal_finance_category?.primary ?? (t.category?.length ? t.category.join(" > ") : null),
        }));
        pendingMessage = undefined;
        break;
      } catch (e) {
        if (e instanceof PlaidError && e.code === "PRODUCT_NOT_READY") {
          pendingMessage = "As transações da Plaid ainda estão sendo preparadas.";
          await sleep(2500);
          continue;
        }
        throw e;
      }
    }

    return { report: { ...base, status: "ok", message: pendingMessage }, accounts, transactions };
  } catch (e) {
    console.error("[plaid]", e);
    return {
      report: { ...base, status: "erro", message: e instanceof Error ? e.message : "Erro desconhecido na Plaid." },
      accounts: [],
      transactions: [],
    };
  }
}
