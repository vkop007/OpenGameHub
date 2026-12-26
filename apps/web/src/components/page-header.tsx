import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px] text-subtle">
        {trail.map((item, i) => (
          <li key={`${item.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-subtle/70" />}
            {item.href ? (
              <Link href={item.href} className="rounded-sm transition-colors hover:text-fg hover:underline">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-muted">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Small section label above an editorial heading. */
export function Eyebrow({
  children,
  icon
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-accent">
      {icon ? <span aria-hidden="true" className="flex items-center [&>svg]:size-4">{icon}</span> : (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
      )}
      {children}
    </span>
  );
}

export function PageHeader({
  breadcrumbs,
  eyebrow,
  eyebrowIcon,
  title,
  titleTestId,
  description,
  aside
}: {
  breadcrumbs: { label: string; href?: string }[];
  eyebrow: string;
  eyebrowIcon?: React.ReactNode;
  title: React.ReactNode;
  titleTestId: string;
  description: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <header className="border-b border-line bg-sunken/35">
      <div className="page-shell pb-9 pt-6 sm:pb-11 sm:pt-8">
        <Breadcrumbs trail={breadcrumbs} />
        <div className="mt-8 flex flex-col justify-between gap-6 lg:mt-10 lg:flex-row lg:items-end">
          <div className="min-w-0 max-w-3xl space-y-4">
            <Eyebrow icon={eyebrowIcon}>{eyebrow}</Eyebrow>
            <h1
              data-testid={titleTestId}
              className="text-4xl font-semibold leading-[1.06] tracking-[-0.045em] sm:text-5xl lg:text-[3.75rem]"
            >
              {title}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-muted sm:text-[17px]">
              {description}
            </p>
          </div>
          {aside && <div className="shrink-0 lg:pb-1">{aside}</div>}
        </div>
      </div>
    </header>
  );
}

export function SectionHeading({
  title,
  description,
  action,
  id
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl space-y-2">
        <h2 id={id} className="text-[1.625rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">
          {title}
        </h2>
        {description && <p className="text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
