import { APICallError, isStepCount, streamText, type ModelMessage } from "ai";
import { createGatewayProvider, CHAT_MODEL } from "@/lib/ai/gateway.server";
import { createBankTools, type ToolCollector } from "@/lib/mcp/bank-tools.server";
import { buildSystemPrompt } from "@/lib/prompts";
import { syncProviders } from "./sync.server";
import type { BankChatResult, ChatTurn, Industry } from "./types";

function gatewayErrorMessage(error: unknown): string {
  const status = APICallError.isInstance(error) ? error.statusCode : undefined;
  if (status === 402) return "Os créditos de IA deste app acabaram. Adicione créditos ao workspace para continuar.";
  if (status === 429) return "Muitas mensagens em pouco tempo. Aguarde alguns segundos e tente de novo.";
  if (status === 403) return "O uso de IA está bloqueado para este workspace no momento.";
  return "Não consegui gerar a resposta agora. Tente novamente em instantes.";
}

export async function runBankChat(messages: ChatTurn[], industry: Industry): Promise<BankChatResult> {
  // 1) Sempre busca os dados ao vivo antes de gerar qualquer resposta.
  const { snapshot, liveProviders } = await syncProviders();

  if (liveProviders.length === 0) {
    const reasons = snapshot.providers.map((p) => `• ${p.institution}: ${p.message ?? p.status}`).join("\n");
    return {
      reply: `Não consegui consultar seus dados agora, então prefiro não arriscar nenhum número.\n\n${reasons}`,
      snapshot,
      transactions: [],
      toolsUsed: [],
      error: "sem_fontes",
    };
  }

  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) {
    return { reply: "O assistente de IA não está configurado.", snapshot, transactions: [], toolsUsed: [], error: "sem_ia" };
  }

  // 2) Só então o modelo responde, usando ferramentas que leem os dados recém-sincronizados.
  const collector: ToolCollector = { transactions: [], toolsUsed: [] };
  const provider = createGatewayProvider(apiKey);
  const history: ModelMessage[] = messages.slice(-12).map((m) => ({ role: m.role, content: m.content }));

  try {
    const result = streamText({
      model: provider.responses(CHAT_MODEL),
      instructions: buildSystemPrompt(industry, new Date().toISOString().slice(0, 10), snapshot.providers.filter((p) => p.status === "ok").map((p) => p.institution)),
      messages: history,
      tools: createBankTools({ snapshot, liveProviders, collector }),
      stopWhen: isStepCount(50),
      providerOptions: {
        openai: {
          store: false,
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          include: ["reasoning.encrypted_content"],
        },
      },
    });
    const text = (await result.text).trim();
    return {
      reply: text || "Não encontrei uma resposta para isso. Pode reformular?",
      snapshot,
      transactions: collector.transactions,
      toolsUsed: collector.toolsUsed,
    };
  } catch (error) {
    console.error("[bank-chat] gateway error", error);
    return { reply: gatewayErrorMessage(error), snapshot, transactions: [], toolsUsed: collector.toolsUsed, error: "ia" };
  }
}
