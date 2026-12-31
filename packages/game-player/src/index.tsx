"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import type { PublishedGameEntry } from "@opengamehub/game-registry";
import {
  OPENGAMEHUB_BRIDGE_NAMESPACE,
  validateGameMessage,
  type GameToPlatformMessage
} from "@opengamehub/game-bridge";
import {
  AlertTriangle,
  ArrowLeft,
  Gamepad2,
  Keyboard,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  ShieldCheck
} from "lucide-react";

export interface UniversalGamePlayerProps {
  game: PublishedGameEntry;
  backHref?: string;
  showHeader?: boolean;
  showControlsFooter?: boolean;
}

function parseAspectRatio(value: string): number {
  const [width, height] = value.split(":").map(Number);
  const ratio = width / height;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 16 / 9;
}

const toolbarButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-2.5 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-fg active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] sm:px-3 sm:text-sm";

export function UniversalGamePlayer({
  game,
  backHref = "/games",
  showHeader = true,
  showControlsFooter = true
}: UniversalGamePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const bridgePortRef = useRef<MessagePort | null>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement | null>(null);
  const focusOnLoadRef = useRef(false);
  const terminalErrorRef = useRef(false);
  const retiredWindowRef = useRef<Window | null>(null);
  const retryFocusRef = useRef(false);
  const retryButtonRef = useRef<HTMLButtonElement | null>(null);
  const controlsGuideId = useId();

  const [iframeKey, setIframeKey] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [slowStart, setSlowStart] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Some mobile browsers don't expose native fullscreen on ordinary elements.
  const [isExpanded, setIsExpanded] = useState(false);
  const [showControlsGuide, setShowControlsGuide] = useState(true);
  const [gameStatus, setGameStatus] = useState<{
    score?: number;
    level?: string | number;
    state?: string;
  } | null>(null);

  const isImmersive = isFullscreen || isExpanded;
  const ratio = parseAspectRatio(game.aspectRatio);

  const closeBridge = useCallback(() => {
    if (bridgePortRef.current) {
      bridgePortRef.current.onmessage = null;
      bridgePortRef.current.close();
      bridgePortRef.current = null;
    }
  }, []);

  useEffect(() => closeBridge, [closeBridge]);

  const focusGame = useCallback(() => {
    if (terminalErrorRef.current || !iframeRef.current) return;
    try {
      iframeRef.current?.focus();
    } catch {
      // Focus may be blocked by the browser.
    }
  }, []);

  useEffect(() => {
    if (!hasStarted || !isLoading || errorMessage) return;
    const timer = window.setTimeout(() => setSlowStart(true), 20000);
    return () => window.clearTimeout(timer);
  }, [hasStarted, isLoading, errorMessage, iframeKey]);

  useEffect(() => {
    if (errorMessage && retryFocusRef.current) {
      retryFocusRef.current = false;
      retryButtonRef.current?.focus();
    }
  }, [errorMessage]);

  const failGame = useCallback((message: string) => {
    if (terminalErrorRef.current) return;
    terminalErrorRef.current = true;
    // Early boot can fail after Play disappears but before the scheduled iframe focus.
    // Move focus to recovery only when it is in the failed frame or nowhere meaningful.
    const active = document.activeElement;
    retryFocusRef.current = focusOnLoadRef.current || active === iframeRef.current || active === document.body;
    focusOnLoadRef.current = false;
    closeBridge();
    setGameStatus(null);
    setLoadingProgress(null);
    setSlowStart(false);
    setIsLoading(false);
    setErrorMessage(message);
  }, [closeBridge]);

  const handleStart = useCallback(() => {
    // Delay the game document, WebGL context, media and assets until the
    // player explicitly opts in. Loading="lazy" alone still downloads
    // above-the-fold frames on a game detail page.
    focusOnLoadRef.current = true;
    setIsLoading(true);
    setHasStarted(true);
  }, []);

  const exitExpanded = useCallback(() => {
    setIsExpanded(false);
    requestAnimationFrame(() => fullscreenButtonRef.current?.focus());
  }, []);

  const enterFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el || document.fullscreenElement || isExpanded) return;
    // Fullscreen is also an explicit play action from the poster.
    if (!hasStarted) handleStart();
    else focusGame();

    try {
      if (!el.requestFullscreen) {
        setIsExpanded(true);
        return;
      }
      await el.requestFullscreen();
    } catch {
      // Offer an in-page expanded player when native fullscreen is unavailable.
      if (!document.fullscreenElement) setIsExpanded(true);
    }
  }, [focusGame, handleStart, hasStarted, isExpanded]);

  const requestFullscreenFromGame = useCallback(async () => {
    const el = containerRef.current;
    if (!el || document.fullscreenElement || !el.requestFullscreen) return;
    try {
      await el.requestFullscreen();
    } catch {
      // A message from the iframe must not circumvent a fullscreen denial.
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      const fullscreenElement = document.fullscreenElement;
      setIsFullscreen(Boolean(fullscreenElement && containerRef.current?.contains(fullscreenElement)));
    };
    onFullscreenChange();
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    if (!isExpanded) return;
    const previousOverflow = document.body.style.overflow;
    const pageMain = containerRef.current?.closest("main");
    const previousMainZIndex = pageMain?.style.zIndex ?? "";
    document.body.style.overflow = "hidden";
    // The game's containing page normally sits under the sticky navigation.
    // Elevate its stacking context during expanded mode so no chrome covers play.
    if (pageMain) pageMain.style.zIndex = "80";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") exitExpanded();
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      if (pageMain) pageMain.style.zIndex = previousMainZIndex;
      document.removeEventListener("keydown", handleKey);
    };
  }, [exitExpanded, isExpanded]);

  const handleMessagePayload = useCallback(
    (validated: GameToPlatformMessage) => {
      if (terminalErrorRef.current) return;
      switch (validated.type) {
        case "GAME_READY":
          setIsLoading(false);
          setSlowStart(false);
          setLoadingProgress(100);
          break;
        case "LOADING_PROGRESS":
          if (typeof validated.payload?.progress === "number") {
            setLoadingProgress(validated.payload.progress);
          }
          break;
        case "GAME_ERROR":
          failGame(validated.payload?.message || "The game reported a runtime error.");
          break;
        case "REQUEST_FULLSCREEN":
          void requestFullscreenFromGame();
          break;
        case "GAME_STATUS":
          if (validated.payload) {
            setGameStatus({
              score: validated.payload.score,
              level: validated.payload.level,
              state: validated.payload.state
            });
          }
          break;
      }
    },
    [requestFullscreenFromGame, failGame]
  );

  useEffect(() => {
    const onWindowMessage = (event: MessageEvent) => {
      // The strict sandbox has an opaque origin; identity must be checked
      // against the current iframe's browsing context, not the origin string.
      const iframeWindow = iframeRef.current?.contentWindow;
      if (!iframeWindow || terminalErrorRef.current || event.source === retiredWindowRef.current || event.source !== iframeWindow) return;
      const validated = validateGameMessage(event.data);
      if (validated) handleMessagePayload(validated);
    };

    window.addEventListener("message", onWindowMessage);
    return () => window.removeEventListener("message", onWindowMessage);
  }, [handleMessagePayload]);

  const handleIframeLoad = useCallback((event: React.SyntheticEvent<HTMLIFrameElement>) => {
    if (terminalErrorRef.current || event.currentTarget !== iframeRef.current || event.currentTarget.contentWindow === retiredWindowRef.current) return;
    setSlowStart(false);
    setIsLoading(false);
    closeBridge();

    const iframeWin = iframeRef.current?.contentWindow;
    if (iframeWin && typeof MessageChannel !== "undefined") {
      const channel = new MessageChannel();
      try {
        bridgePortRef.current = channel.port1;
        channel.port1.onmessage = (event: MessageEvent) => {
          // Ignore events queued by a previous load or restart.
          if (terminalErrorRef.current || bridgePortRef.current !== channel.port1 || iframeRef.current?.contentWindow !== iframeWin || iframeWin === retiredWindowRef.current) return;
          const validated = validateGameMessage(event.data);
          if (validated) handleMessagePayload(validated);
        };
        iframeWin.postMessage(
          { namespace: OPENGAMEHUB_BRIDGE_NAMESPACE, type: "BRIDGE_INIT" },
          "*",
          [channel.port2]
        );
      } catch {
        closeBridge();
        channel.port2.close();
      }
    }

    if (focusOnLoadRef.current) {
      requestAnimationFrame(() => {
        if (!focusOnLoadRef.current || terminalErrorRef.current || iframeRef.current?.contentWindow !== iframeWin) return;
        focusOnLoadRef.current = false;
        focusGame();
      });
    }
  }, [closeBridge, focusGame, handleMessagePayload]);

  const handleIframeError = useCallback((event: React.SyntheticEvent<HTMLIFrameElement>) => {
    if (event.currentTarget !== iframeRef.current || event.currentTarget.contentWindow === retiredWindowRef.current) return;
    failGame("Failed to load the game frame. Please try restarting the game.");
  }, [failGame]);

  const handleRestart = useCallback(() => {
    retiredWindowRef.current = iframeRef.current?.contentWindow ?? null;
    terminalErrorRef.current = false;
    retryFocusRef.current = false;
    closeBridge();
    focusOnLoadRef.current = true;
    setHasStarted(true);
    setIsLoading(true);
    setErrorMessage(null);
    setSlowStart(false);
    setLoadingProgress(null);
    setGameStatus(null);
    setIframeKey((previous) => previous + 1);
  }, [closeBridge]);

  const canInteract = hasStarted && !isLoading && !errorMessage;

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {showHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <a href={backHref} data-testid="player-back-link" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-fg">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Library
            </a>
            <h1 data-testid="player-game-title" className="break-words text-lg font-semibold tracking-tight text-fg">
              {game.name}
            </h1>
            <span className="text-xs text-subtle">v{game.version}</span>
          </div>
          {showControlsFooter && game.controls.length > 0 && (
            <button
              type="button"
              onClick={() => setShowControlsGuide((previous) => !previous)}
              data-testid="player-toggle-info"
              aria-expanded={showControlsGuide}
              aria-controls={controlsGuideId}
              className={toolbarButton}
            >
              <Keyboard className="size-4" aria-hidden="true" />
              {showControlsGuide ? "Hide controls" : "Controls"}
            </button>
          )}
        </div>
      ) : (
        <div className="sr-only">
          <span data-testid="player-game-title">{game.name}</span>
          <a href={backHref} data-testid="player-back-link" tabIndex={-1}>Back to game library</a>
        </div>
      )}

      <div
        ref={containerRef}
        data-testid="player-stage-container"
        data-game-src={game.playUrl}
        className={`flex min-w-0 w-full flex-col overflow-hidden bg-black ${
          isExpanded
            ? "fixed inset-0 z-[80] h-[100dvh]"
            : isFullscreen
              ? "h-full"
              : "rounded-xl border border-line-strong"
        }`}
      >
        <div className={`relative flex min-w-0 items-center justify-center overflow-hidden bg-black ${isImmersive ? "min-h-0 flex-1" : ""}`}>
          <div
            className={`relative w-full overflow-hidden bg-black ${
              // Keep touch controls clear of the sticky header and toolbar on short screens.
              !isImmersive && game.engine === "godot"
                ? "landscape:pointer-coarse:[@media(max-height:600px)]:max-h-[calc(100dvh-8.5rem)]"
                : "max-h-full"
            }`}
            style={{
              aspectRatio: ratio,
              ...(isImmersive
                ? game.engine === "godot"
                  ? { height: "100%" }
                  : { width: `min(100%, calc(100dvh * ${ratio}))` }
                : {})
            }}
          >
            {hasStarted && !errorMessage && <iframe
              key={`${game.id}-${iframeKey}`}
              ref={iframeRef}
              data-testid="game-iframe"
              src={game.playUrl}
              title={game.name}
              sandbox="allow-scripts allow-pointer-lock"
              allow="fullscreen; gamepad"
              allowFullScreen
              referrerPolicy="no-referrer"
              loading="eager"
              onLoad={handleIframeLoad}
              onError={handleIframeError}
              tabIndex={canInteract ? 0 : -1}
              aria-hidden={!canInteract}
              className="absolute inset-0 h-full w-full border-0"
            />}

            {!hasStarted && !errorMessage && (
              <div data-testid="player-preview" className="absolute inset-0 z-10 grid place-items-center overflow-hidden bg-[#111216]">
                {game.thumbnail ? (
                  <img
                    src={game.thumbnail}
                    alt=""
                    fetchPriority="high"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <Gamepad2 className="pointer-events-none absolute size-36 text-white/10 sm:size-60" aria-hidden="true" />
                )}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/45" />
                <div className="relative z-10 flex flex-col items-center gap-2 text-center sm:gap-3">
                  <button
                    type="button"
                    onClick={handleStart}
                    data-testid="player-start-button"
                    className="inline-flex min-h-12 items-center gap-2.5 rounded-lg bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-ink)] shadow-lg transition-colors hover:bg-[var(--color-accent-strong)] sm:min-h-14 sm:px-8 sm:text-base"
                  >
                    <Play className="size-5 fill-current" aria-hidden="true" />
                    Play now
                  </button>
                  <p className="rounded-md bg-black/65 px-2.5 py-1 text-xs font-medium text-white/85">In your browser · No installation</p>
                </div>
              </div>
            )}

            {hasStarted && isLoading && !errorMessage && (
              <div
                data-testid="player-loading-overlay"
                role="status"
                aria-live="polite"
                className="absolute inset-0 z-10 grid place-items-center overflow-hidden bg-black text-white"
              >
                {game.thumbnail && (
                  <img src={game.thumbnail} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20" />
                )}
                <div className="relative z-10 flex max-w-full flex-col items-center gap-3 p-3 text-center">
                  <Loader2 className="size-6 animate-spin text-[var(--color-accent)] sm:size-7" aria-hidden="true" />
                  <p className="text-sm font-medium text-white/90">Starting {game.name}…</p>
                  {slowStart && <p className="max-w-xs text-xs text-white/70">Taking longer than usual? {isImmersive ? "Exit fullscreen to restart." : "You can restart from the controls below."}</p>}
                  {loadingProgress !== null && (
                    <div
                      role="progressbar"
                      aria-label="Game loading"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(loadingProgress)}
                      className="h-1 w-36 overflow-hidden rounded-full bg-white/20"
                    >
                      <div className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-200" style={{ width: `${loadingProgress}%` }} />
                    </div>
                  )}
                </div>
              </div>
            )}

            {errorMessage && (
              <div data-testid="player-error-overlay" className="absolute inset-0 z-20 overflow-auto bg-[#111216] p-3 sm:p-6">
                <div className="flex min-h-full flex-col items-center justify-center gap-2.5 text-center sm:gap-4">
                  <AlertTriangle className="hidden size-6 text-[var(--color-warn,#fbbf24)] sm:block" aria-hidden="true" />
                  <div role="alert" className="max-w-md space-y-1">
                    <h2 className="text-sm font-semibold text-white sm:text-base">This game couldn&apos;t start</h2>
                    <p className="break-words text-xs leading-relaxed text-white/70 sm:text-sm">{errorMessage}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRestart}
                    ref={retryButtonRef}
                    data-testid="player-retry-button"
                    className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-strong)]"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                    Try again
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Browsers without native fullscreen need an in-page way out on touch screens. */}
        {isExpanded && (
          <button
            type="button"
            aria-label="Exit fullscreen"
            onClick={exitExpanded}
            className="absolute right-[max(15%,env(safe-area-inset-right))] top-[max(0.25rem,env(safe-area-inset-top))] z-30 grid size-11 place-items-center rounded-full bg-black/50 text-white hover:bg-black/80 focus-visible:outline-2"
          >
            <Minimize2 className="size-5" aria-hidden="true" />
          </button>
        )}

        <div
          role="group"
          aria-label="Player controls"
          className={isImmersive ? "hidden" : "flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line-strong bg-panel px-2 py-1 text-fg sm:px-3"}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <button type="button" onClick={handleRestart} data-testid="player-restart-button" className={toolbarButton}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Restart
            </button>
            {!showHeader && !showControlsFooter && game.controls.length > 0 && (
              <a href="#controls-title" className={toolbarButton}>
                <Keyboard className="size-4" aria-hidden="true" />
                Controls
              </a>
            )}
          </div>

          <div className={`min-w-0 flex-1 justify-center text-xs font-medium text-subtle ${gameStatus?.score !== undefined ? "flex" : "hidden md:flex"}`}>
            {gameStatus?.score !== undefined ? (
              <span data-testid="player-live-score" className="whitespace-nowrap rounded-md border border-accent-line bg-accent-soft px-2 py-1 tabular-nums text-accent">
                Score {gameStatus.score}
              </span>
            ) : (
              <span>{errorMessage ? "Unable to load" : hasStarted && isLoading ? "Loading" : !hasStarted ? "Press play to begin" : "Game player"}</span>
            )}
          </div>
          <button
            ref={fullscreenButtonRef}
            type="button"
            onClick={() => void enterFullscreen()}
            data-testid="player-fullscreen-button"
            aria-pressed={isImmersive}
            className={toolbarButton}
          >
            <Maximize2 className="size-4" aria-hidden="true" />
            Fullscreen
          </button>
        </div>
      </div>

      {!showControlsFooter ? (
        <div className="sr-only" data-testid="player-controls-guide">{game.controls.join(", ")}</div>
      ) : showControlsGuide ? (
        <div
          id={controlsGuideId}
          data-testid="player-controls-guide"
          className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-panel p-4 text-fg sm:flex-row sm:items-center"
        >
          <div className="flex flex-wrap items-center gap-2">
            {game.controls.length > 0 ? (
              <>
                <span className="mr-1 text-sm font-medium">Controls</span>
                {game.controls.map((control) => (
                  <span key={control} className="rounded-md border border-line-strong bg-raised px-2.5 py-1 text-xs text-muted">
                    {control}
                  </span>
                ))}
              </>
            ) : <span className="text-sm text-muted">No controls guide provided.</span>}
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs text-subtle">
            <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
            Runs in a sandboxed iframe
          </div>
        </div>
      ) : null}
    </div>
  );
}
