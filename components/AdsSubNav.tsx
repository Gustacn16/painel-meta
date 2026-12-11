"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

export function AdsSubNav() {
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.toString() ? `?${params.toString()}` : "";
  const items = [
    { href: "/ads", label: "Visão geral" },
    { href: "/ads/testes", label: "Anúncios em teste" },
  ];
  return (
    <nav className="seg" aria-label="Seções de anúncios" style={{ marginTop: 16 }}>
      {items.map((i) => (
        <Link key={i.href} href={`${i.href}${q}`} aria-current={pathname === i.href ? "page" : undefined}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
