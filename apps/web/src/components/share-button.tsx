"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Share2, X } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";

export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    if (fallbackUrl) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [fallbackUrl]);

  const closeFallback = () => {
    setFallbackUrl(null);
    buttonRef.current?.focus();
  };

  const handleShare = async () => {
    if (fallbackUrl) {
      closeFallback();
      return;
    }

    const shareUrl = new URL(window.location.href);
    shareUrl.hash = "";
    const url = shareUrl.href;

    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // Cancelling the device's share sheet should not trigger another action.
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2400);
    } catch {
      // Clipboard access can be unavailable in private or insecure contexts.
      setCopied(false);
      setFallbackUrl(url);
    }
  };

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        data-testid="share-game-button"
        onClick={handleShare}
        className={buttonStyles({ variant: "secondary", size: "md" })}
      >
        {copied ? (
          <>
            <Check className="size-4 text-accent" aria-hidden="true" strokeWidth={2.5} />
            Link copied
          </>
        ) : (
          <>
            <Share2 className="size-4 text-muted" aria-hidden="true" />
            Share
          </>
        )}
      </button>
      <span role="status" className="sr-only">{copied ? "Game link copied to clipboard." : ""}</span>
      {fallbackUrl && (
        <div
          className="absolute left-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-2.5rem))] rounded-xl border border-line-strong bg-panel p-4 shadow-pop sm:left-auto sm:right-0"
          onKeyDown={(event) => {
            if (event.key === "Escape") closeFallback();
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="game-share-url" className="text-sm font-medium">Copy this game&apos;s link</label>
            <button type="button" aria-label="Close share panel" onClick={closeFallback} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg">
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <input
            id="game-share-url"
            ref={inputRef}
            readOnly
            value={fallbackUrl}
            onFocus={(event) => event.currentTarget.select()}
            className="mt-2 h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-fg"
          />
          <p className="mt-2 text-xs leading-relaxed text-muted">Your browser blocked automatic copying. Select the link to copy it manually.</p>
        </div>
      )}
    </div>
  );
}
