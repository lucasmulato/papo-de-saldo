# Papo De Saldo

Crie uma aplicação web chamada Banco Conversacional MCP usando React, TypeScript, Tailwind CSS e Supabase.

Objetivo: Um chat em português do Brasil onde o cliente conversa sobre contas, saldos e transações, como se estivesse no WhatsApp, mas dentro do app do banco. O chat pode ser adaptado para outras indústrias como varejo ou turismo, mantendo os dados bancários.

REGRAS OBRIGATÓRIAS:
1. NUNCA invente dados financeiros. Todo saldo e transação deve vir de uma chamada real via MCP para Pluggy e para o sandbox da Plaid, através da Supabase Edge Function `bank-chat`.
2. Conecte ao banco fictício no Supabase com tabelas: accounts, balances, transactions.
3. Interface: ChatContainer central, com ChatMessage, ChatInput, SuggestionChips com sugestões "Ver meu saldo", "Últimas transações", "Quanto gastei em turismo?", BalanceCard no topo mostrando saldo atual vindo do MCP, e TransactionList renderizando as transações retornadas.
4. Todo o chat em PT-BR, valores em formato R$ 1.234,56.
5. Ao receber mensagem do usuário, chame a Edge Function, busque os dados na Pluggy/Plaid e só então gere a resposta em linguagem natural.
6. Design moderno, responsivo, estilo app bancário premium.
7. Código limpo para exportar para o GitHub.

Crie tudo do zero e deixe pronto para publicar.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/80d86e80-4789-422c-918f-3bc14e6c61b3).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
