// Normaliza categorias da Pluggy (inglês) e da Plaid (personal_finance_category) para PT-BR.

export const CATEGORIES = [
  "Turismo e Viagens",
  "Alimentação",
  "Transporte",
  "Compras",
  "Moradia",
  "Saúde",
  "Lazer",
  "Educação",
  "Serviços",
  "Impostos e Taxas",
  "Investimentos",
  "Transferências",
  "Receitas",
  "Outros",
] as const;

export type Category = (typeof CATEGORIES)[number];

const RULES: { category: Category; keywords: string[] }[] = [
  {
    category: "Turismo e Viagens",
    keywords: [
      "travel", "airline", "airport", "flight", "accommodation", "lodging", "hotel",
      "tourism", "vacation", "car rental", "rental car", "viage", "turismo", "hospedagem", "passage",
    ],
  },
  { category: "Receitas", keywords: ["income", "salary", "wage", "dividend", "interest earned", "salário", "receita"] },
  { category: "Transferências", keywords: ["transfer", "loan_payment", "loan payment", "credit card payment", "pix", "ted", "doc"] },
  { category: "Investimentos", keywords: ["investment", "invest", "savings"] },
  {
    category: "Alimentação",
    keywords: ["food", "restaurant", "eating", "groceries", "grocery", "supermarket", "drink", "coffee", "bar", "aliment"],
  },
  {
    category: "Transporte",
    keywords: ["transport", "taxi", "ride", "gas station", "fuel", "parking", "toll", "uber", "public transit"],
  },
  { category: "Saúde", keywords: ["medical", "health", "pharmacy", "drugstore", "personal_care", "personal care", "gym", "fitness"] },
  { category: "Moradia", keywords: ["rent", "housing", "utilities", "home", "electricity", "water", "mortgage"] },
  { category: "Lazer", keywords: ["entertainment", "leisure", "recreation", "streaming", "games", "music", "lazer"] },
  { category: "Educação", keywords: ["education", "school", "tuition", "course", "book"] },
  { category: "Impostos e Taxas", keywords: ["tax", "fee", "government", "bank_fees", "bank fees"] },
  { category: "Compras", keywords: ["shopping", "merchandise", "retail", "clothing", "electronics", "store", "online"] },
  { category: "Serviços", keywords: ["service", "telecom", "internet", "phone", "subscription"] },
];

export function normalizeCategory(raw: string | null | undefined): Category {
  if (!raw) return "Outros";
  const value = raw.toLowerCase().replace(/_/g, " ");
  const underscored = raw.toLowerCase();
  for (const rule of RULES) {
    if (rule.keywords.some((k) => value.includes(k) || underscored.includes(k))) return rule.category;
  }
  return "Outros";
}

/** Aceita o que o usuário/modelo escreveu ("turismo", "viagem", "comida") e devolve a categoria. */
export function matchCategoryQuery(query: string): Category | null {
  const q = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const direct = CATEGORIES.find((c) =>
    c
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .includes(q),
  );
  if (direct) return direct;
  const aliases: Record<string, Category> = {
    viagem: "Turismo e Viagens",
    viagens: "Turismo e Viagens",
    hotel: "Turismo e Viagens",
    passagem: "Turismo e Viagens",
    comida: "Alimentação",
    restaurante: "Alimentação",
    mercado: "Alimentação",
    uber: "Transporte",
    combustivel: "Transporte",
    salario: "Receitas",
    pix: "Transferências",
    varejo: "Compras",
  };
  if (aliases[q]) return aliases[q];
  const normalized = normalizeCategory(query);
  return normalized === "Outros" && !q.includes("outro") ? null : normalized;
}
