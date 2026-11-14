import { createFileRoute } from "@tanstack/react-router";
import { ChatContainer } from "@/components/chat/ChatContainer";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Banco Conversacional MCP — converse com suas finanças" },
      {
        name: "description",
        content: "Chat em português para consultar saldos e transações reais da Pluggy e da Plaid, com estilo de banco premium.",
      },
      { property: "og:title", content: "Banco Conversacional MCP" },
      {
        property: "og:description",
        content: "Pergunte seu saldo, suas últimas transações e quanto gastou em turismo — dados reais via MCP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="page-backdrop min-h-dvh sm:flex sm:items-center sm:justify-center sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-3xl">
        <ChatContainer />
      </div>
    </main>
  );
}
