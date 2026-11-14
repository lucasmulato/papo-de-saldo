import { useState } from "react";
import { ChevronDown, CreditCard, Eye, EyeOff, RefreshCw, Wallet } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/bank/format";
import type { BalanceSnapshot, ProviderReport } from "@/lib/bank/types";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<ProviderReport["status"], string> = {
  ok: "ao vivo",
  sem_credenciais: "sem credenciais",
  sincronizando: "sincronizando",
  erro: "indisponível",
};

interface Props {
  snapshot: BalanceSnapshot | undefined;
  loading: boolean;
  onRefresh: () => void;
}

export function BalanceCard({ snapshot, loading, onRefresh }: Props) {
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const totals = snapshot?.totalsByCurrency ?? [];
  const [main, ...others] = totals;
  const hasData = (snapshot?.accounts.length ?? 0) > 0;

  return (
    <section
      aria-label="Saldo atual"
      className="relative overflow-hidden rounded-3xl bg-vault-gradient p-5 text-vault-foreground shadow-vault sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-vault-muted">Saldo em conta</p>
          <div className="mt-2 min-h-12">
            {loading && !snapshot ? (
              <div className="h-11 w-56 animate-pulse rounded-lg bg-vault-foreground/10" />
            ) : main ? (
              <p className="font-display text-4xl leading-none tabular-nums sm:text-5xl">
                {hidden ? "R$ ••••••" : formatCurrency(main.total, main.currency)}
              </p>
            ) : (
              <p className="max-w-xs text-sm text-vault-muted">
                Nenhum saldo disponível. Conecte a Pluggy e a Plaid para ver seus dados reais.
              </p>
            )}
            {others.map((o) => (
              <p key={o.currency} className="mt-1.5 font-display text-xl tabular-nums text-vault-muted">
                {hidden ? "••••" : formatCurrency(o.total, o.currency)}
              </p>
            ))}
          </div>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setHidden((h) => !h)}
            className="grid size-9 place-items-center rounded-full bg-vault-foreground/10 transition hover:bg-vault-foreground/20"
            aria-label={hidden ? "Mostrar saldo" : "Ocultar saldo"}
          >
            {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="grid size-9 place-items-center rounded-full bg-vault-foreground/10 transition hover:bg-vault-foreground/20 disabled:opacity-60"
            aria-label="Atualizar saldo"
          >
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {(snapshot?.providers ?? []).map((p) => (
          <span
            key={p.provider}
            title={p.message}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold",
              p.status === "ok" ? "bg-gold-gradient text-gold-foreground" : "bg-vault-foreground/10 text-vault-muted",
            )}
          >
            <span
              className={cn("size-1.5 rounded-full", p.status === "ok" ? "bg-gold-foreground" : "bg-vault-muted")}
            />
            {p.provider === "pluggy" ? "Pluggy" : "Plaid"} · {STATUS_LABEL[p.status]}
          </span>
        ))}
        {snapshot && (
          <span className="ml-auto text-[11px] text-vault-muted">Atualizado {formatDateTime(snapshot.fetchedAt)}</span>
        )}
      </div>

      {hasData && (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="mt-4 flex w-full items-center justify-between border-t border-vault-foreground/10 pt-3 text-xs font-semibold text-vault-muted"
            aria-expanded={open}
          >
            {snapshot!.accounts.length} contas e cartões
            <ChevronDown className={cn("size-4 transition", open && "rotate-180")} />
          </button>
          {open && (
            <ul className="mt-2 space-y-1.5">
              {snapshot!.accounts.map((a) => (
                <li key={`${a.provider}-${a.accountId}`} className="flex items-center gap-3 rounded-xl bg-vault-foreground/5 px-3 py-2">
                  {a.kind === "cartao" ? <CreditCard className="size-4 text-gold" /> : <Wallet className="size-4 text-gold" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {a.name}
                      {a.mask ? ` ••${a.mask}` : ""}
                    </p>
                    <p className="truncate text-[11px] text-vault-muted">
                      {a.institution}
                      {a.kind === "cartao" ? " · fatura" : ""}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">
                    {hidden ? "••••" : formatCurrency(a.current, a.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export default BalanceCard;
