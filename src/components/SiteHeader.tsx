"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Moon, Sun, X } from "lucide-react";
import { siteConfig } from "@/config/site";
import { useTheme } from "@/components/ThemeProvider";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/#clients", label: "Clients" },
  { href: "/materials", label: "Materials" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 border-b border-[#242424] bg-[#101010]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between px-5 sm:px-8">
        <Link
          href="/"
          className="flex items-center gap-3 text-[#F6F3EC] transition-opacity hover:opacity-80"
          aria-label={`${siteConfig.name} home`}
        >
          {siteConfig.logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={siteConfig.logoPath}
              alt={siteConfig.name}
              className="h-6 w-auto"
            />
          ) : (
            <span className="text-[13px] font-semibold tracking-[0.22em] text-[#F6F3EC]">
              {siteConfig.wordmark}
            </span>
          )}
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm tracking-[-0.01em] transition-colors ${
                  active
                    ? "text-[#F6F3EC]"
                    : "text-[#A8A298] hover:text-[#F6F3EC]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="inline-flex h-9 items-center gap-1.5 border border-[#2C2C2E] bg-[#161618] px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#C7C2B8] transition-colors hover:border-[#FF641E] hover:text-[#F6F3EC]"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#FF641E]" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#FF641E]" />
                <span>Dark</span>
              </>
            )}
          </button>
          <Link
            href="/print"
            className="group inline-flex h-9 items-center gap-2.5 border border-[#323232] bg-[#171717] px-3.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F6F3EC] transition-colors hover:border-[#FF641E] hover:bg-[#1E1E1E]"
          >
            <span className="h-1.5 w-1.5 bg-[#FF641E] transition-transform group-hover:scale-125" />
            <span>Print Studio</span>
          </Link>
        </nav>

        {/* Mobile actions */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="inline-flex h-8 w-8 items-center justify-center border border-[#2C2C2E] bg-[#161618] text-[#F6F3EC]"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5 text-[#FF641E]" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[#FF641E]" />
            )}
          </button>
          <Link
            href="/print"
            className="inline-flex h-8 items-center gap-1.5 border border-[#323232] bg-[#171717] px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F6F3EC]"
          >
            <span className="h-1.5 w-1.5 bg-[#FF641E]" />
            Studio
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center border border-[#2A2A2A] text-[#F6F3EC]"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[#242424] bg-[#141414] px-5 py-5 md:hidden"
        >
          <div className="flex flex-col gap-4">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`text-base ${
                    active ? "font-medium text-[#F6F3EC]" : "text-[#A8A298]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/print"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex h-11 items-center justify-center bg-[#FF641E] px-4 text-sm font-semibold text-[#101010]"
            >
              Open Print Studio
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
