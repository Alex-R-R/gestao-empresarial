# Gestão Empresarial

App web multiempresa de gestão: financeiro (contas a pagar e a receber, fluxo de caixa, conciliação por OFX), vendas e orçamentos, clientes e fornecedores, estoque, relatórios (DRE e vendas) e preparação de dados de NFS-e e NF-e.

Cada empresa tem seus próprios dados e sua equipe, isolados por Row Level Security no Supabase.

## Tecnologia
- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- Supabase (Postgres, Auth, RLS)
- Vitest (regras de negócio e testes de RLS contra Postgres local)

## Perfis de acesso
| Perfil | Pode |
|---|---|
| Dono / Administrador | Tudo, incluindo equipe e dados da empresa |
| Financeiro | Financeiro e relatórios; vê vendas |
| Vendas | Vendas, clientes e produtos; vê estoque |
| Contador | Vê tudo, não altera |
| Cliente | Vê só os próprios pedidos e cobranças |

## Configuração do Supabase
1. Crie um projeto no Supabase.
2. Aplique as migrações de `supabase/migrations/` em ordem (SQL Editor ou `supabase db push`).
3. Em Authentication › Providers › Email, mantenha **Confirm email** ligado (os convites são aceitos no cadastro).
4. Em Authentication › URL Configuration, coloque a URL do app em Site URL e `https://SEU-APP/auth/confirm` em Redirect URLs.
5. Copie `.env.example` para `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Rodando localmente
```bash
npm install
npm run dev
```

## Testes
```bash
npm run test:unit                 # regras de negócio
TEST_DATABASE_URL=postgres://... npm run test:db   # RLS (Postgres local, recria o banco de teste)
```

## Deploy na Vercel
Importe o repositório na Vercel e defina as duas variáveis de ambiente do Supabase. Não há outras dependências.
