import { Fragment, type ReactNode } from "react";
import { CheckCheck } from "lucide-react";
import type { TransactionItem } from "@/lib/bank/types";
import { cn } from "@/lib/utils";
import { TransactionList } from "@/components/bank/TransactionList";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  time: string;
  transactions?: TransactionItem[];
  sources?: string[];
  error?: boolean;
}

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-1.5">
      {text.split(/\n+/).map((line, i) => {
        const bullet = /^\s*[-•*]\s+/.test(line);
        return (
          <p key={i} className={cn(bullet && "pl-3")}>
            {bullet ? "• " : ""}
            {renderInline(line.replace(/^\s*[-•*]\s+/, ""))}
          </p>
        );
      })}
    </div>
  );
}

export function ChatMessage({ message }: { message: UiMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex animate-bubble", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("flex max-w-[88%] flex-col gap-2 sm:max-w-[78%]", isUser ? "items-end" : "items-start")}>
        <div
          className={cn(
            "rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed shadow-bubble",
            isUser
              ? "rounded-br-md bg-bubble-user text-bubble-user-foreground"
              : "rounded-bl-md bg-bubble-assistant text-card-foreground",
            message.error && "border border-destructive/30",
          )}
        >
          <RichText text={message.content} />
          <div
            className={cn(
              "mt-1 flex items-center justify-end gap-1 text-[10px]",
              isUser ? "text-bubble-user-foreground/70" : "text-muted-foreground",
            )}
          >
            {message.time}
            {isUser && <CheckCheck className="size-3" aria-hidden />}
          </div>
        </div>
        {message.transactions && message.transactions.length > 0 && (
          <div className="w-full min-w-[min(100%,22rem)]">
            <TransactionList transactions={message.transactions} />
          </div>
        )}
        {message.sources && message.sources.length > 0 && (
          <p className="px-1 text-[11px] text-muted-foreground">Fonte: {message.sources.join(" · ")}</p>
        )}
      </div>
    </div>
  );
}

export function TypingBubble() {
  return (
    <div className="flex justify-start animate-bubble">
      <div className="flex items-center gap-3 rounded-2xl rounded-bl-md bg-bubble-assistant px-4 py-3 shadow-bubble">
        <span className="flex gap-1" aria-hidden>
          {[0, 150, 300].map((d) => (
            <span key={d} className="size-1.5 animate-typing rounded-full bg-primary" style={{ animationDelay: `${d}ms` }} />
          ))}
        </span>
        <span className="text-xs text-muted-foreground">Consultando Pluggy e Plaid…</span>
      </div>
    </div>
  );
}

export default ChatMessage;
