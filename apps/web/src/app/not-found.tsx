import React from "react";
import Link from "next/link";
import { ArrowLeft, Gamepad2, Home } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="page-shell flex min-h-[60vh] items-center justify-center py-16 sm:py-24">
      <section className="w-full max-w-xl rounded-2xl border border-line bg-panel p-7 text-center shadow-lift sm:p-12">
        <div aria-hidden="true" className="mx-auto grid size-14 place-items-center rounded-xl border border-accent-line bg-accent-soft text-accent">
          <Gamepad2 className="size-7" strokeWidth={1.75} />
        </div>
        <p className="mt-7 font-mono text-xs font-medium uppercase tracking-widest text-subtle">
          404 / Not found
        </p>
        <h1 data-testid="not-found-heading" className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-4xl">
          Game or page not found
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-base leading-relaxed text-muted">
          This address isn&apos;t in the library. It may have moved, or the game may not be published yet. There&apos;s plenty more to discover.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/games" className={buttonStyles({ variant: "primary", size: "lg" })}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to the library
          </Link>
          <Link href="/" className={buttonStyles({ variant: "secondary", size: "lg" })}>
            <Home aria-hidden="true" className="size-4" />
            Home
          </Link>
        </div>
      </section>
    </div>
  );
}
