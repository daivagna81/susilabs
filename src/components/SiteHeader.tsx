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
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-3 text-[#FF641E] transition-opacity hover:opacity-85"
          aria-label={`${siteConfig.name} home`}
        >
          {siteConfig.logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={siteConfig.logoPath}
              alt={siteConfig.name}
              className="h-7 w-auto"
            />
          ) : (
            <span className="text-[17px] font-bold tracking-[0.2em] text-[#FF641E] sm:text-[18px]">
              {siteConfig.wordmark}
            </span>
          )}
        </Link>

        {/* Desktop navigation — spread evenly across the full bar */}
        <nav
          aria-label="Primary"
          className="hidden flex-1 items-center justify-evenly md:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`susi-underline inline-block text-sm tracking-[-0.01em] transition-colors ${
                  active
                    ? "text-[#F6F3EC]"
                    : "text-[#A8A298] hover:text-[#F6F3EC]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop theme icon button anchored in the right corner */}
        <div className="hidden shrink-0 items-center md:flex">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="inline-flex h-9 w-9 items-center justify-center border border-[#2C2C2E] bg-[#161618] text-[#FF641E] transition-colors hover:border-[#FF641E]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#FF641E]" />
            ) : (
              <Moon className="h-4 w-4 text-[#FF641E]" />
            )}
          </button>
        </div>

        {/* Mobile actions */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="inline-flex h-9 w-9 items-center justify-center border border-[#2C2C2E] bg-[#161618] text-[#FF641E]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#FF641E]" />
            ) : (
              <Moon className="h-4 w-4 text-[#FF641E]" />
            )}
          </button>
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
          </div>
        </nav>
      )}
    </header>
  );
}
