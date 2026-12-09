"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type NavSection = { title: string; items: { href: string; label: string }[] };

export function Sidebar({
  brand,
  companyName,
  roleLabel,
  sections,
  signOut,
}: {
  brand: string;
  companyName: string;
  roleLabel: string;
  sections: NavSection[];
  signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  // O menu móvel fica aberto só na página em que foi aberto: navegar fecha.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;

  const isActive = (href: string) =>
    href.split("/").length <= 2 ? pathname === href : pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center print:hidden justify-between bg-rio-900 px-4 py-3 text-white lg:hidden">
        <span className="font-display text-lg font-bold">{companyName}</span>
        <button
          type="button"
          onClick={() => setOpenAt(open ? null : pathname)}
          aria-expanded={open}
          aria-controls="menu-principal"
          className="rounded-md border border-white/30 px-3 py-1 text-sm"
        >
          {open ? "Fechar" : "Menu"}
        </button>
      </div>
      <aside
        id="menu-principal"
        className={`${open ? "block" : "hidden"} print:hidden fixed inset-x-0 top-[52px] bottom-0 z-20 overflow-y-auto bg-rio-950 text-rio-100 lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0`}
      >
        <div className="hidden px-5 pt-6 pb-4 lg:block">
          <p className="font-display text-sm font-medium text-rio-100/70">{brand}</p>
          <p className="font-display text-xl font-bold leading-tight text-white">{companyName}</p>
        </div>
        <div className="px-5 pb-4 text-xs text-rio-100/70">
          {roleLabel} ·{" "}
          <Link href="/empresas" className="underline underline-offset-2 hover:text-white">
            trocar empresa
          </Link>
        </div>
        <nav aria-label="Principal" className="flex flex-col gap-5 px-3 pb-8">
          {sections.map((s) => (
            <div key={s.title}>
              <p className="px-2 pb-1 text-xs font-semibold text-rio-100/55">{s.title}</p>
              <ul>
                {s.items.map((i) => (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={isActive(i.href) ? "page" : undefined}
                      className={`block rounded-md px-2 py-1.5 text-[15px] ${
                        isActive(i.href) ? "bg-rio-800 font-semibold text-white" : "hover:bg-rio-900 hover:text-white"
                      }`}
                    >
                      {i.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <form action={signOut} className="px-2">
            <button className="text-sm text-rio-100/70 underline underline-offset-2 hover:text-white">Sair</button>
          </form>
        </nav>
      </aside>
    </>
  );
}
