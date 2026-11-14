import { describe, expect, it } from "vitest";
import { formatCurrency } from "./format";
import { matchCategoryQuery, normalizeCategory } from "./categories";

describe("formatCurrency", () => {
  it("formata reais no padrão R$ 1.234,56", () => {
    expect(formatCurrency(1234.56, "BRL")).toBe("R$ 1.234,56");
  });

  it("formata saídas com sinal negativo", () => {
    expect(formatCurrency(-89.9, "BRL")).toBe("-R$ 89,90");
  });

  it("mantém a moeda original da Plaid sem converter", () => {
    expect(formatCurrency(1234.56, "USD")).toBe("US$ 1.234,56");
  });
});

describe("categoria turismo", () => {
  it("classifica viagens da Plaid como turismo", () => {
    expect(normalizeCategory("TRAVEL")).toBe("Turismo e Viagens");
  });

  it("classifica companhias aéreas da Pluggy como turismo", () => {
    expect(normalizeCategory("Airport and airlines")).toBe("Turismo e Viagens");
  });

  it("entende 'turismo' digitado pelo cliente", () => {
    expect(matchCategoryQuery("turismo")).toBe("Turismo e Viagens");
  });
});
