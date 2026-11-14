// Equivalente à função "bank-chat": recebe a conversa, busca dados na Pluggy/Plaid e responde.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const chatInput = z.object({
  industry: z.enum(["banco", "varejo", "turismo"]),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .min(1)
    .max(40),
});

export const bankChat = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => chatInput.parse(data))
  .handler(async ({ data }) => {
    const { runBankChat } = await import("./bank/chat.server");
    return runBankChat(data.messages, data.industry);
  });

export const getBalanceSnapshot = createServerFn({ method: "POST" }).handler(async () => {
  const { syncProviders } = await import("./bank/sync.server");
  const { snapshot } = await syncProviders();
  return snapshot;
});
