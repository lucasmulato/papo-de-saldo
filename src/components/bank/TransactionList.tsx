import {
  ArrowDownLeft,
  Briefcase,
  Car,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Plane,
  Receipt,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
  Wrench,
  ArrowLeftRight,
  type LucideIcon,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/bank/format";
import type { TransactionItem } from "@/lib/bank/types";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  "Turismo e Viagens": Plane,
  Alimentação: UtensilsCrossed,
  Transporte: Car,
  Compras: ShoppingBag,
  Moradia: Home,
  Saúde: HeartPulse,
  Lazer: Sparkles,
  Educação: GraduationCap,
  Serviços: Wrench,
  "Impostos e Taxas": Landmark,
  Investimentos: TrendingUp,
  Transferências: ArrowLeftRight,
  Receitas: Briefcase,
};

export function TransactionList({ transactions }: { transactions: TransactionItem[] }) {
  if (transactions.length === 0) return null;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border bg-card">
      {transactions.map((t) => {
        const Icon = t.amount > 0 ? ArrowDownLeft : (ICONS[t.category] ?? Receipt);
        const incoming = t.amount > 0;
        return (
          <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-full",
                incoming ? "bg-positive/10 text-positive" : "bg-secondary text-secondary-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{t.merchant || t.description}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDate(t.date)} · {t.category} · {t.institution}
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 text-sm font-semibold tabular-nums",
                incoming ? "text-positive" : "text-foreground",
              )}
            >
              {incoming ? "+ " : ""}
              {formatCurrency(t.amount, t.currency)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default TransactionList;
