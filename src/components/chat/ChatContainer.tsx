import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ShieldCheck } from "lucide-react";
import { bankChat, getBalanceSnapshot } from "@/lib/bank-chat.functions";
import type { BalanceSnapshot, BankChatResult, Industry } from "@/lib/bank/types";
import { BASE_SUGGESTIONS, INDUSTRIES } from "@/lib/prompts";
import { BalanceCard } from "@/components/bank/BalanceCard";
import { ChatInput } from "./ChatInput";
import { ChatMessage, TypingBubble, type UiMessage } from "./ChatMessage";
import { IndustrySwitcher } from "./IndustrySwitcher";
import { SuggestionChips } from "./SuggestionChips";

const BALANCE_KEY = ["bank", "balance-snapshot"] as const;

const nowTime = () =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date());

const uid = () => Math.random().toString(36).slice(2);

function greeting(industry: Industry): UiMessage {
  const p = INDUSTRIES[industry];
  return {
    id: `hello-${industry}`,
    role: "assistant",
    content:
      industry === "banco"
        ? "Olá! Sou seu assistente bancário. Quer ver saldo ou últimas transações?"
        : `Olá! Sou ${p.assistantName}, ${p.tagline.toLowerCase()}. Quer ver saldo ou últimas transações?`,
    time: "",
  };
}

function sourcesOf(result: BankChatResult): string[] {
  return (result.snapshot?.providers ?? []).filter((p) => p.status === "ok").map((p) => p.institution);
}

export function ChatContainer() {
  const [industry, setIndustry] = useState<Industry>("banco");
  const [messages, setMessages] = useState<UiMessage[]>([greeting("banco")]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const fetchSnapshot = useServerFn(getBalanceSnapshot);
  const sendChat = useServerFn(bankChat);

  const balance = useQuery({
    queryKey: BALANCE_KEY,
    queryFn: () => fetchSnapshot(),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const chat = useMutation({
    mutationFn: (history: UiMessage[]) =>
      sendChat({
        data: {
          industry,
          messages: history
            .filter((m) => !m.id.startsWith("hello-") && !m.error)
            .map((m) => ({ role: m.role, content: m.content })),
        },
      }),
    onSuccess: (result) => {
      if (result.snapshot) queryClient.setQueryData<BalanceSnapshot>(BALANCE_KEY, result.snapshot);
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: "assistant",
          content: result.reply,
          time: nowTime(),
          transactions: result.transactions,
          sources: result.toolsUsed.length ? sourcesOf(result) : [],
          error: Boolean(result.error),
        },
      ]);
    },
    onError: () => {
      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: "assistant",
          content: "Não consegui buscar no momento. Verifique sua conexão e tente de novo.",
          time: nowTime(),
          error: true,
        },
      ]);
    },
  });

  const send = (text: string) => {
    const next: UiMessage[] = [...messages, { id: uid(), role: "user", content: text, time: nowTime() }];
    setMessages(next);
    chat.mutate(next);
  };

  const changeIndustry = (value: Industry) => {
    setIndustry(value);
    setMessages((prev) => (prev.length <= 1 ? [greeting(value)] : prev));
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, chat.isPending]);

  const profile = INDUSTRIES[industry];
  const suggestions = [...BASE_SUGGESTIONS, profile.extraSuggestion];

  return (
    <div className="flex h-dvh flex-col sm:h-[min(100dvh-3rem,58rem)] sm:overflow-hidden sm:rounded-[2rem] sm:border sm:bg-card sm:shadow-shell">
      <header className="flex items-center gap-3 border-b bg-card px-4 py-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-vault-gradient font-display text-xl text-gold">
          {profile.assistantName[0]}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold leading-tight">{profile.assistantName}</p>
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-positive" aria-hidden />
            {profile.tagline}
          </p>
        </div>
        <IndustrySwitcher value={industry} onChange={changeIndustry} />
      </header>

      <div ref={scrollRef} className="chat-wallpaper flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-2xl flex-col gap-4 px-3 py-4 sm:px-5">
          <BalanceCard
            snapshot={balance.data}
            loading={balance.isFetching}
            onRefresh={() => void balance.refetch()}
          />
          <p className="mx-auto flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1 text-[11px] text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" aria-hidden />
            Valores consultados ao vivo via MCP — nada é inventado
          </p>
          {messages.map((m) => (
            <ChatMessage key={m.id} message={m} />
          ))}
          {chat.isPending && <TypingBubble />}
        </div>
      </div>

      <footer className="space-y-2.5 border-t bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
        <div className="mx-auto max-w-2xl space-y-2.5">
          <SuggestionChips suggestions={suggestions} disabled={chat.isPending} onPick={send} />
          <ChatInput disabled={chat.isPending} onSend={send} />
        </div>
      </footer>
    </div>
  );
}

export default ChatContainer;
