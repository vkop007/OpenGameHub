import React from "react";
import { FileCode2, Terminal } from "lucide-react";
import { CopyTextButton } from "@/components/copy-prompt-block";
import { cn } from "@/lib/utils";

/** A responsive, keyboard-scrollable code container with optional real clipboard copying. */
export function CodeWindow({
  title,
  children,
  className,
  preClassName,
  copyText,
  language
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
  preClassName?: string;
  copyText?: string;
  language?: string;
}) {
  const terminal = title === "terminal";
  const Icon = terminal ? Terminal : FileCode2;
  return (
    <div className={cn("min-w-0 overflow-hidden rounded-xl border border-line-strong bg-canvas", className)}>
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line bg-panel px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon className="size-4 shrink-0 text-accent" aria-hidden="true" />
          <span title={title} className="truncate font-mono text-xs font-medium text-fg">{title}</span>
          {language && (
            <span className="hidden rounded border border-line-strong px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-subtle sm:inline">
              {language}
            </span>
          )}
        </div>
        {copyText !== undefined && <CopyTextButton content={copyText} />}
      </div>
      <pre
        tabIndex={0}
        aria-label={`${title} code`}
        className={cn(
          "overflow-auto p-4 font-mono text-[13px] leading-7 text-muted sm:p-5",
          preClassName
        )}
      >
        {children}
      </pre>
    </div>
  );
}
