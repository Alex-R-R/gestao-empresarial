# Gestão Empresarial v1 — Especificação

Aprovado por Alex Reis em 2026-12-09.

## Para quem
- Reis Consultoria e Soluções LTDA: só serviços, emite NFS-e.
- Retratus Belém: vende produtos e serviços, emite NF-e e NFS-e.
- Cada empresa tem dados e administração independentes (multi-tenant com isolamento por RLS no Supabase).
- O app deve ficar pronto para ser vendido como SaaS depois: qualquer usuário pode criar uma empresa nova; nada é fixo para as duas empresas.

## Módulos v1
1. **Financeiro:** contas a pagar e a receber (com baixa/pagamento), contas bancárias, categorias, fluxo de caixa (realizado e previsto), conciliação bancária por importação de OFX.
2. **Vendas:** clientes/fornecedores (contatos), orçamentos que viram pedidos de venda; venda aprovada gera contas a receber e baixa estoque.
3. **Estoque e produtos:** cadastro de produtos e serviços, movimentações de estoque, saldo atual.
4. **Relatórios:** DRE por competência, fluxo de caixa mensal, vendas por período.
5. **Notas fiscais (preparação):** a partir de uma venda, o app monta e valida os dados da NFS-e (serviços) e da NF-e (produtos), conforme o que a empresa emite. Não há emissão real (fase 2).

Fora do escopo: e-commerce, marketplace, emissão de notas, integração bancária por API.

## Acesso
Perfis por empresa:
- `owner` (dono) e `admin`: tudo, incluindo usuários e configurações.
- `finance`: financeiro, relatórios, leitura de vendas.
- `sales`: vendas, contatos, produtos, leitura de estoque.
- `accountant` (contador): leitura de tudo da empresa.
- `client` (cliente): leitura só das próprias vendas e contas a receber, ligada a um contato.

## Tecnologia
- Next.js (App Router) + TypeScript, web responsivo, hospedado na Vercel.
- Supabase (Postgres, Auth, RLS).
- Repositório privado novo no GitHub do usuário.
- Interface e textos em português do Brasil, valores em R$.
- Não usar marca, nome ou visual da Conta Azul ou da Olist.
