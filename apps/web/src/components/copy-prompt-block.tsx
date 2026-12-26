"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Clipboard, Copy, FileText } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";

type CopyState = "idle" | "copied" | "failed";

/** Support the modern Clipboard API and older restricted browser contexts.
 * Never report success when no clipboard operation succeeded.
 */
async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to the browser's legacy copy operation.
  }

  const previousFocus = document.activeElement;
  const input = document.createElement("textarea");
  input.value = text;
  input.readOnly = true;
  input.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;font-size:16px";
  document.body.appendChild(input);
  try {
    input.select();
    input.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    input.remove();
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
  }
}

export function CopyTextButton({
  content,
  label = "Copy",
  testId
}: {
  content: string;
  label?: string;
  testId?: string;
}) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const handleCopy = async () => {
    if (timer.current) clearTimeout(timer.current);
    const success = await writeClipboard(content);
    setState(success ? "copied" : "failed");
    timer.current = setTimeout(() => setState("idle"), success ? 2200 : 5000);
  };

  return (
    <div className="flex shrink-0 items-center gap-2">
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied"
          ? "Copied to clipboard"
          : state === "failed"
            ? "Couldn't access the clipboard. Select and copy the text manually."
            : ""}
      </span>
      <button
        type="button"
        data-testid={testId}
        onClick={handleCopy}
        title={state === "failed" ? "Select and copy the text manually, or try again" : undefined}
        className={buttonStyles({
          variant: state === "copied" ? "primary" : "secondary",
          size: "sm",
          className: "shrink-0"
        })}
      >
        {state === "copied" ? (
          <>
            <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
            Copied
          </>
        ) : (
          <>
            <Copy className="size-3.5" aria-hidden="true" />
            {state === "failed" ? "Retry copy" : label}
          </>
        )}
      </button>
    </div>
  );
}

export function CopyPromptBlock({ title, content }: { title: string; content: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-line-strong bg-canvas">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-panel px-3 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText className="size-4 shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-medium text-fg" title={title}>{title}</p>
            <p className="mt-0.5 text-[11px] text-subtle">Markdown · reusable prompt</p>
          </div>
        </div>
        <CopyTextButton content={content} label="Copy prompt" testId="copy-prompt-button" />
      </div>
      <pre
        data-testid="ai-migration-prompt-content"
        tabIndex={0}
        aria-label="Full AI migration prompt. Scroll to read all instructions."
        className="max-h-[30rem] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[13px] leading-7 text-muted sm:p-6"
      >
        {content}
      </pre>
      <div className="flex items-start gap-2 border-t border-line bg-panel px-3 py-3 text-xs leading-relaxed text-subtle sm:px-4">
        <Clipboard className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        The copy button includes the complete prompt, including the instructions below the scroll area.
      </div>
    </div>
  );
}
