# Roadmap — Banco Conversacional MCP

- [x] Lovable Cloud + tabelas accounts, balances, transactions
- [x] Integração Pluggy (sandbox Pluggy Bank) e Plaid (sandbox)
- [x] Ferramentas no formato MCP + função de chat `bankChat` (equivalente à `bank-chat`)
- [x] Interface: ChatContainer, ChatMessage, ChatInput, SuggestionChips, BalanceCard, TransactionList
- [x] Adaptação por indústria (banco, varejo, turismo)
- [x] Incluir `.codex/mcp.json` (config MCP do usuário) e `src/lib/prompts.ts`
- [x] Usar BANK_SYSTEM_PROMPT do usuário e ferramentas MCP pluggy.getBalance, plaid.getTransactions, supabase.getAccounts
- [x] `src/lib/mcp.ts` (callMCP), `src/lib/pluggy.ts`, `src/lib/plaid.ts` apontando para a função bank-chat
- [x] Contrato da bank-chat enviada ({ tool, params } → pluggy.* / plaid.*) espelhado no servidor do app
- [x] ChatContainer do usuário incorporado (saudação, BalanceCard em components/bank, callMCP('bank-chat'))
- [x] Página inicial renderiza o ChatContainer (em src/routes/index.tsx; este projeto não usa src/pages)
- [ ] Credenciais Pluggy/Plaid (aguardando usuário)
- [x] Testes de formatação R$ e categorias
