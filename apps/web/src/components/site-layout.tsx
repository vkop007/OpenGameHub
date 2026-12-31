"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Github, Menu, Plus, Search, X } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const REPO_URL = "https://github.com/vkop007/OpenGameHub";
const SEARCH_HREF = "/games#game-search";

const NAV_LINKS = [
  { href: "/", label: "Discover", testId: "nav-home" },
  { href: "/games", label: "Games", testId: "nav-games" },
  { href: "/docs", label: "Docs", testId: "nav-docs" },
  { href: "/contribute", label: "Contribute", testId: "nav-contribute" }
] as const;

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false" className={className} fill="none">
      <rect width="36" height="36" rx="9" className="fill-accent" />
      <path
        d="M12.7 11.2a1.25 1.25 0 0 1 1.95-1.04l11.1 6.8a1.25 1.25 0 0 1 0 2.08l-11.1 6.8a1.25 1.25 0 0 1-1.95-1.04V11.2Z"
        className="fill-accent-ink"
      />
      <circle cx="26.8" cy="9" r="2" className="fill-accent-ink" fillOpacity=".55" />
    </svg>
  );
}

function Wordmark() {
  return (
    <>
      <LogoMark className="size-8 shrink-0" />
      <span className="whitespace-nowrap text-[16px] font-bold tracking-[-0.035em] text-fg">
        OpenGameHub
      </span>
    </>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Route changes, including client-side back/forward, close the disclosure.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };

    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOutside);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOutside);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [menuOpen]);

  // The library itself owns filtering. On other routes this shortcut brings
  // people directly to the search, rather than relying on a page-specific hotkey.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.shiftKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;

      const input = document.getElementById("game-search");
      if (input instanceof HTMLInputElement) {
        // GameExplorer handles this when it is present.
        return;
      }
      event.preventDefault();
      setMenuOpen(false);
      router.push(SEARCH_HREF);
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`) ||
        (href === "/games" && pathname.startsWith("/play/"));

  const handleSearch = (event: React.MouseEvent<HTMLAnchorElement>) => {
    setMenuOpen(false);
    if (pathname !== "/games" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const input = document.getElementById("game-search");
    if (input instanceof HTMLInputElement) {
      event.preventDefault();
      input.focus();
    }
  };

  return (
    <header
      ref={headerRef}
      data-purpose="primary-navigation"
      className="sticky top-0 z-50 border-b border-line bg-canvas/95 backdrop-blur-xl"
    >
      <div className="page-shell flex h-16 items-center justify-between gap-3 lg:h-[4.5rem] lg:gap-6">
        <Link
          href="/"
          aria-label="OpenGameHub home"
          onClick={() => setMenuOpen(false)}
          className="flex shrink-0 items-center gap-2.5 rounded-lg"
        >
          <Wordmark />
        </Link>

        <nav aria-label="Primary" className="hidden min-w-0 items-stretch gap-1 self-stretch lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              data-testid={link.testId}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={cn(
                "relative flex items-center whitespace-nowrap rounded-sm px-3 text-sm font-medium transition-colors",
                isActive(link.href) ? "text-fg" : "text-muted hover:text-fg"
              )}
            >
              {link.label}
              {isActive(link.href) && (
                <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />
              )}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={SEARCH_HREF}
            aria-label="Search games"
            aria-keyshortcuts="Meta+K Control+K"
            onClick={handleSearch}
            className={cn(
              buttonStyles({ variant: "ghost", size: "md" }),
              "h-11 w-11 px-0 sm:h-10 sm:w-auto sm:px-3"
            )}
          >
            <Search aria-hidden="true" className="size-[18px]" />
            <span className="hidden sm:inline">Search games</span>
          </Link>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open the OpenGameHub GitHub repository"
            className={buttonStyles({
              variant: "ghost",
              size: "md",
              className: "hidden w-10 px-0 xl:inline-flex"
            })}
          >
            <Github aria-hidden="true" className="size-[18px]" />
          </a>
          <Link
            href="/contribute"
            className={buttonStyles({
              variant: "primary",
              size: "md",
              className: "hidden lg:inline-flex"
            })}
          >
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.5} />
            Submit a game
          </Link>

          <button
            ref={menuButtonRef}
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((value) => !value)}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-lg border border-line-strong text-fg transition-colors hover:bg-white/[0.07] lg:hidden",
              menuOpen && "bg-raised"
            )}
          >
            {menuOpen ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
          </button>
        </div>
      </div>

      <div
        id="mobile-menu"
        hidden={!menuOpen}
        className="page-shell border-t border-line pb-5 pt-3 lg:hidden"
      >
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              data-testid={`mobile-${link.testId}`}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={cn(
                "flex min-h-12 items-center justify-between rounded-lg px-3 py-3 text-base font-medium transition-colors",
                isActive(link.href) ? "bg-raised text-fg" : "text-muted hover:bg-white/[0.05] hover:text-fg"
              )}
            >
              {link.label}
              {isActive(link.href) && <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />}
            </Link>
          ))}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMenuOpen(false)}
            className="flex min-h-12 items-center justify-between rounded-lg px-3 py-3 text-base font-medium text-muted transition-colors hover:bg-white/[0.05] hover:text-fg"
          >
            GitHub
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
          <Link
            href="/contribute"
            onClick={() => setMenuOpen(false)}
            className={buttonStyles({ variant: "primary", size: "lg", className: "mt-3" })}
          >
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.5} />
            Submit a game
          </Link>
        </nav>
      </div>
    </header>
  );
}

const FOOTER_COLUMNS: {
  title: string;
  links: { label: string; href: string; external?: boolean }[];
}[] = [
  {
    title: "Play",
    links: [
      { label: "Discover", href: "/" },
      { label: "Game library", href: "/games" }
    ]
  },
  {
    title: "Build",
    links: [
      { label: "Submit a game", href: "/contribute" },
      { label: "Documentation", href: "/docs" },
      { label: "Manifest schema", href: "/docs#schema" },
      { label: "AI migration prompt", href: "/contribute#ai-prompt" }
    ]
  },
  {
    title: "Community",
    links: [
      { label: "GitHub", href: REPO_URL, external: true },
      { label: "Report an issue", href: `${REPO_URL}/issues`, external: true },
      { label: "Pull requests", href: `${REPO_URL}/pulls`, external: true },
      { label: "Local commands", href: "/contribute#commands" }
    ]
  }
];

export function SiteFooter() {
  return (
    <footer data-purpose="site-footer" className="relative z-10 border-t border-line bg-sunken">
      <div className="page-shell pb-6 pt-10 sm:pt-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))] lg:gap-10">
          <div className="col-span-2 max-w-sm space-y-4 lg:col-span-1">
            <Link href="/" aria-label="OpenGameHub home" className="inline-flex items-center gap-2.5 rounded-lg">
              <Wordmark />
            </Link>
            <p className="text-sm leading-relaxed text-muted">
              A home for independent browser games, built and maintained by an open-source community.
            </p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 rounded-lg border border-line-strong px-3 py-2 text-sm font-medium text-fg transition-colors hover:bg-raised"
            >
              <Github aria-hidden="true" className="size-4" />
              View source
              <ArrowUpRight aria-hidden="true" className="size-3.5 text-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </div>

          {FOOTER_COLUMNS.map((column) => (
            <nav key={column.title} aria-label={`Footer ${column.title}`}>
              <h2 className="text-sm font-semibold text-fg">{column.title}</h2>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm leading-relaxed text-muted transition-colors hover:text-fg hover:underline"
                      >
                        {link.label}
                        <ArrowUpRight aria-hidden="true" className="size-3 shrink-0 text-subtle" />
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="text-sm leading-relaxed text-muted transition-colors hover:text-fg hover:underline"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-5 text-[13px] leading-relaxed text-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>
            The OpenGameHub platform is <a href={`${REPO_URL}/blob/main/LICENSE.md`} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-fg hover:underline">MIT licensed</a>. Game licenses may vary.
          </p>
          <p className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-success" />
            Games run in isolated browser sandboxes.
          </p>
        </div>
      </div>
    </footer>
  );
}
