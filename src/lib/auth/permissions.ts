export type Role = "owner" | "admin" | "finance" | "sales" | "accountant" | "client";

export type Action =
  | "settings:write"
  | "finance:read"
  | "finance:write"
  | "sales:read"
  | "sales:write"
  | "stock:read"
  | "stock:write"
  | "stock:move"
  | "reports:read";

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Dono",
  admin: "Administrador",
  finance: "Financeiro",
  sales: "Vendas",
  accountant: "Contador",
  client: "Cliente",
};

const STAFF: Role[] = ["owner", "admin", "finance", "sales", "accountant"];

/** Mesma matriz das políticas RLS em supabase/migrations. A interface usa para esconder ações; o banco é quem garante. */
const MATRIX: Record<Action, Role[]> = {
  "settings:write": ["owner", "admin"],
  "finance:read": ["owner", "admin", "finance", "accountant"],
  "finance:write": ["owner", "admin", "finance"],
  "sales:read": [...STAFF, "client"],
  "sales:write": ["owner", "admin", "sales"],
  "stock:read": STAFF,
  "stock:write": ["owner", "admin", "sales"],
  "stock:move": ["owner", "admin"],
  "reports:read": ["owner", "admin", "finance", "accountant"],
};

export function can(role: Role, action: Action): boolean {
  return MATRIX[action].includes(role);
}
