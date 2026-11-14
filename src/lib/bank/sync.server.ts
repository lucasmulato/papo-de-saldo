// Busca dados ao vivo na Pluggy e na Plaid e grava o espelho nas tabelas accounts, balances e transactions.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizeCategory } from "./categories";
import { fetchPlaid, PLAID_INSTITUTION } from "./plaid.server";
import { fetchPluggy, PLUGGY_INSTITUTION, type ProviderFetchResult } from "./pluggy.server";
import type { AccountBalance, BalanceSnapshot, ProviderId } from "./types";

export interface SyncResult {
  snapshot: BalanceSnapshot;
  liveProviders: ProviderId[];
}

const INSTITUTION: Record<ProviderId, string> = { pluggy: PLUGGY_INSTITUTION, plaid: PLAID_INSTITUTION };

async function persist(provider: ProviderId, result: ProviderFetchResult) {
  if (result.report.status !== "ok" || result.accounts.length === 0) return;
  const now = new Date().toISOString();

  const { data: accountRows, error: accErr } = await supabaseAdmin
    .from("accounts")
    .upsert(
      result.accounts.map((a) => ({
        provider,
        external_id: a.externalId,
        institution: INSTITUTION[provider],
        name: a.name,
        type: a.type,
        subtype: a.subtype,
        mask: a.mask,
        currency: a.currency,
        updated_at: now,
      })),
      { onConflict: "provider,external_id" },
    )
    .select("id, external_id");
  if (accErr) throw new Error(`Falha ao salvar contas (${provider}): ${accErr.message}`);

  const idByExternal = new Map(accountRows.map((r) => [r.external_id, r.id]));

  const { error: balErr } = await supabaseAdmin.from("balances").insert(
    result.accounts.map((a) => ({
      account_id: idByExternal.get(a.externalId)!,
      current: a.current,
      available: a.available,
      credit_limit: a.creditLimit,
      currency: a.currency,
      fetched_at: result.report.fetchedAt,
    })),
  );
  if (balErr) throw new Error(`Falha ao salvar saldos (${provider}): ${balErr.message}`);

  const txRows = result.transactions
    .filter((t) => idByExternal.has(t.accountExternalId))
    .map((t) => ({
      account_id: idByExternal.get(t.accountExternalId)!,
      provider,
      external_id: t.externalId,
      description: t.description,
      merchant: t.merchant,
      amount: t.amount,
      currency: t.currency,
      date: t.date,
      provider_category: t.providerCategory,
      category: normalizeCategory(t.providerCategory ?? t.description),
      updated_at: now,
    }));
  for (let i = 0; i < txRows.length; i += 500) {
    const { error } = await supabaseAdmin
      .from("transactions")
      .upsert(txRows.slice(i, i + 500), { onConflict: "provider,external_id" });
    if (error) throw new Error(`Falha ao salvar transações (${provider}): ${error.message}`);
  }
}

export async function syncProviders(): Promise<SyncResult> {
  const [pluggy, plaid] = await Promise.all([fetchPluggy(), fetchPlaid()]);
  const results: [ProviderId, ProviderFetchResult][] = [
    ["pluggy", pluggy],
    ["plaid", plaid],
  ];

  for (const [provider, result] of results) {
    try {
      await persist(provider, result);
    } catch (e) {
      console.error("[sync]", e);
      result.report = {
        ...result.report,
        status: "erro",
        message: e instanceof Error ? e.message : "Falha ao gravar dados.",
      };
      result.accounts = [];
    }
  }

  const accounts: AccountBalance[] = results.flatMap(([provider, r]) =>
    r.report.status === "ok"
      ? r.accounts.map((a) => ({
          provider,
          institution: INSTITUTION[provider],
          accountId: a.externalId,
          name: a.name,
          kind: a.kind,
          mask: a.mask,
          currency: a.currency,
          current: a.current,
          available: a.available,
          creditLimit: a.creditLimit,
        }))
      : [],
  );

  const totals = new Map<string, number>();
  for (const a of accounts) {
    if (a.kind !== "conta") continue;
    totals.set(a.currency, Math.round(((totals.get(a.currency) ?? 0) + a.current) * 100) / 100);
  }

  return {
    snapshot: {
      accounts,
      totalsByCurrency: [...totals.entries()]
        .map(([currency, total]) => ({ currency, total }))
        .sort((a, b) => (a.currency === "BRL" ? -1 : b.currency === "BRL" ? 1 : 0)),
      providers: results.map(([, r]) => r.report),
      fetchedAt: new Date().toISOString(),
    },
    liveProviders: results.filter(([, r]) => r.report.status === "ok").map(([p]) => p),
  };
}
