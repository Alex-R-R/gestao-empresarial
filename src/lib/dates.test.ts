import { describe, expect, it } from "vitest";
import { addMonthsISO, formatDate } from "./dates";

describe("datas", () => {
  it("formatDate usa dd/mm/aaaa", () => expect(formatDate("2026-12-09")).toBe("09/12/2026"));
  it("addMonthsISO soma meses", () => expect(addMonthsISO("2026-11-15", 2)).toBe("2027-01-15"));
  it("addMonthsISO ajusta fim de mês", () => expect(addMonthsISO("2026-01-31", 1)).toBe("2026-02-28"));
});
