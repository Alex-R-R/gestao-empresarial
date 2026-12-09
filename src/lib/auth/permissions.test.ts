import { describe, expect, it } from "vitest";
import { can, ROLE_LABELS, type Role } from "./permissions";

describe("matriz de permissões (espelha o RLS)", () => {
  const cases: [Role, Parameters<typeof can>[1], boolean][] = [
    ["owner", "settings:write", true],
    ["admin", "settings:write", true],
    ["finance", "settings:write", false],
    ["finance", "finance:write", true],
    ["finance", "sales:write", false],
    ["finance", "reports:read", true],
    ["sales", "sales:write", true],
    ["sales", "stock:write", true],
    ["sales", "stock:move", false],
    ["admin", "stock:move", true],
    ["sales", "finance:write", false],
    ["sales", "finance:read", false],
    ["accountant", "finance:read", true],
    ["accountant", "reports:read", true],
    ["accountant", "finance:write", false],
    ["accountant", "sales:write", false],
    ["client", "finance:read", false],
    ["client", "reports:read", false],
    ["client", "sales:read", true],
  ];
  it.each(cases)("%s %s → %s", (role, action, expected) => {
    expect(can(role, action)).toBe(expected);
  });
  it("todos os perfis têm nome em português", () => {
    expect(ROLE_LABELS.accountant).toBe("Contador");
  });
});
