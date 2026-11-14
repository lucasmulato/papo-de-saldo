# Roadmap — Banco Conversacional MCP

- [x] Lovable Cloud + tabelas accounts, balances, transactions
- [ ] Integração Pluggy (sandbox Pluggy Bank) e Plaid (sandbox)
- [ ] Ferramentas no formato MCP + função de chat `bankChat` (equivalente à `bank-chat`)
- [ ] Interface: ChatContainer, ChatMessage, ChatInput, SuggestionChips, BalanceCard, TransactionList
- [ ] Adaptação por indústria (banco, varejo, turismo)
- [ ] Incluir `.codex/mcp.json` (config MCP do usuário) e `src/lib/prompts.ts`
- [ ] Usar BANK_SYSTEM_PROMPT do usuário e ferramentas MCP pluggy.getBalance, plaid.getTransactions, supabase.getAccounts
- [ ] `src/lib/mcp.ts` (callMCP), `src/lib/pluggy.ts`, `src/lib/plaid.ts` apontando para a função bank-chat
- [x] Contrato da bank-chat enviada ({ tool, params } → pluggy.* / plaid.*) espelhado no servidor do app
- [x] ChatContainer do usuário incorporado (saudação, BalanceCard em components/bank, callMCP('bank-chat'))
- [ ] Credenciais Pluggy/Plaid (aguardando usuário)
- [ ] Testes de formatação R$ e categorias
