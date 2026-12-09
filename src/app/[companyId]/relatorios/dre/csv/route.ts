import { NextResponse, type NextRequest } from "next/server";
import { todayISO } from "@/lib/dates";
import { DRE_ROWS, yearlyDRE } from "@/lib/reports/load";
import { getCompanyContext } from "@/lib/session";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export async function GET(request: NextRequest, { params }: RouteContext<"/[companyId]/relatorios/dre/csv">) {
  const { companyId } = await params;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("reports:read")) return new NextResponse("Sem permissão", { status: 403 });
  const anoParam = Number(request.nextUrl.searchParams.get("ano"));
  const year = anoParam >= 2000 && anoParam <= 2100 ? anoParam : Number(todayISO().slice(0, 4));
  const { months, total } = await yearlyDRE(ctx, year);
  const header = ["Linha", ...Array.from({ length: 12 }, (_, i) => `${String(i + 1).padStart(2, "0")}/${year}`), "Total"];
  const lines = DRE_ROWS.map((r) => [r.label, ...months.map((m) => money(m[r.key] as number)), money(total[r.key] as number)]);
  const csv = "﻿" + [header, ...lines].map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="dre-${year}.csv"`,
    },
  });
}
