// Guarda o item/token de cada provedor (somente servidor; tabela sem acesso público).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ProviderId } from "./types";

export interface ConnectionRow {
  provider: string;
  external_item_id: string | null;
  access_token: string | null;
  status: string;
  updated_at: string;
}

const STALE_CLAIM_MS = 60_000;

export async function getConnection(provider: ProviderId): Promise<ConnectionRow | null> {
  const { data, error } = await supabaseAdmin
    .from("provider_connections")
    .select("provider, external_item_id, access_token, status, updated_at")
    .eq("provider", provider)
    .maybeSingle();
  if (error) throw new Error(`Falha ao ler conexão ${provider}: ${error.message}`);
  return data;
}

/** Reserva a criação da conexão para evitar itens duplicados em pedidos simultâneos. */
export async function claimConnection(provider: ProviderId): Promise<boolean> {
  const existing = await getConnection(provider);
  if (existing) {
    const stale = Date.now() - new Date(existing.updated_at).getTime() > STALE_CLAIM_MS;
    if (existing.status === "creating" && !stale) return false;
    const { data } = await supabaseAdmin
      .from("provider_connections")
      .update({ status: "creating", updated_at: new Date().toISOString() })
      .eq("provider", provider)
      .eq("updated_at", existing.updated_at)
      .select("provider");
    return (data?.length ?? 0) > 0;
  }
  const { data, error } = await supabaseAdmin
    .from("provider_connections")
    .upsert({ provider, status: "creating" }, { onConflict: "provider", ignoreDuplicates: true })
    .select("provider");
  if (error) throw new Error(`Falha ao reservar conexão ${provider}: ${error.message}`);
  return (data?.length ?? 0) > 0;
}

export async function saveConnection(
  provider: ProviderId,
  values: { external_item_id?: string | null; access_token?: string | null; status: string },
): Promise<ConnectionRow> {
  const { data, error } = await supabaseAdmin
    .from("provider_connections")
    .upsert({ provider, ...values, updated_at: new Date().toISOString() }, { onConflict: "provider" })
    .select("provider, external_item_id, access_token, status, updated_at")
    .single();
  if (error) throw new Error(`Falha ao salvar conexão ${provider}: ${error.message}`);
  return data;
}

export async function clearConnection(provider: ProviderId) {
  await supabaseAdmin.from("provider_connections").delete().eq("provider", provider);
}
