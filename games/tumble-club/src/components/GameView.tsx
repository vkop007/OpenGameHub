import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Game } from "@/game/render";
import { isNativeControl } from "@/game/keyboardFocus";
import { createBootSession, scheduleBootPaint, type BootView } from "@/game/bootLifecycle";
import { BootPanel } from "@/components/BootPanel";
import { CHARACTERS, HudState } from "@/game/core";
import { TOUR_COURSES } from "@/game/clubTour";
import { LEVELS } from "@/game/levels";
import { initialProgressView, type CourseId, type Medal, type ProgressView } from "@/game/progression";
import { gameBridge } from "@/game/bridge";
import { startSignal, signalCount } from "@/game/racePresentation";
import { practiceLabel } from "@/game/practice";
import { practiceFeedback } from "@/game/practiceCoach";
import { formatSplitDelta, type LiveSplit, type SplitSummary, type SplitRow } from "@/game/sessionSplits";

const initialHud: HudState = {
  phase: "title",
  countdown: 0,
  time: 0,
  place: 1,
  total: 8,
  splashes: 0,
  zaps: 0,
  banner: "",
  bannerTone: "none",
  progress: 0,
  section: "Start",
  finished: false,
  results: null,
  playerPlace: 1,
  playerTime: 0,
  checkpointFlash: 0,
  splashFlash: 0,
  zapFlash: 0,
  levelId: "cove",
  levelName: "Cove Classic",
  inRedLight: false,
};

type VirtualKey = "up" | "down" | "left" | "right" | "jump" | "dive" | "kick";

const LEVEL_KEY = "tumble-club-level-v1";
const medalColors: Record<Medal,string> = {none:"#a9b9bc",bronze:"#bc7a50",silver:"#7894ad",gold:"#e5ad28"};
const medalNames: Record<Medal,string> = {none:"No medal",bronze:"Bronze",silver:"Silver",gold:"Gold"};

function MedalCoin({ medal, small = false }: { medal:Medal; small?:boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 28 30" className={small?"h-4 w-4 shrink-0":"h-7 w-7 shrink-0"}>
      <path d="M8 15 5 29l8-4 4 4 4-14Z" fill={medal==="none"?"#c8d0ce":"#e96c61"} stroke="white" strokeWidth="1"/>
      <circle cx="14" cy="12" r="10" fill={medalColors[medal]} stroke="#fff6e6" strokeWidth="2"/>
      <circle cx="14" cy="12" r="6.8" fill="none" stroke="#fff6e6" strokeOpacity=".78" strokeWidth="1.3"/>
      {medal==="none" ? <path d="M10.5 12h7" stroke="#fff6e6" strokeWidth="2" strokeLinecap="round"/> :
        <path d="m14 7 1.7 3.45 3.8.55-2.75 2.68.65 3.8L14 15.7l-3.4 1.78.65-3.8L8.5 11l3.8-.55Z" fill="#fff6e6"/>}
    </svg>
  );
}
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const fmt = (t: number) => {
  if (!t || t <= 0) return "—";
  const tenths = Math.round(t*10);
  const m = Math.floor(tenths/600);
  const s = (tenths%600)/10;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
};

const fmtSplitTime = (seconds:number)=> {
  const c=Math.round(seconds*100);
  return Math.floor(c/6000)+":"+((c%6000)/100).toFixed(2).padStart(5,"0");
};
function splitText(split:LiveSplit) {
  if(split.outcome==="baseline")return "Session split recorded";
  if(split.outcome==="missing")return "No matching reference split";
  if(split.outcome==="tie")return "Matched session reference";
  return (split.outcome==="ahead"?"Ahead ":"Behind ")+Math.abs(split.delta!).toFixed(2)+"s · session ref";
}
function SplitRecap({result,labels}: {result:SplitSummary;labels:string[]}) {
  const ref=result.referenceTime;
  const renderDelta=(row:SplitRow,sector=false)=>formatSplitDelta(sector?row.sectorDelta:row.delta);
  return (
    <details className="tc-split-recap" data-split-recap="true">
      <summary>
        <span className="font-display font-bold">Checkpoint splits</span>
        <span className="tc-split-recap-meta">{ref===null?"Reference recorded":result.compared?result.ahead+"/"+result.compared+" ahead":"No comparable splits"}</span>
      </summary>
      <div className="tc-split-recap-body">
        <p>{ref===null?"Your actual checkpoint times are the reference for your next completed race this session. Reload clears split history.":`Compared with the fastest completed session race (${fmt(ref)}). Reload clears split history; skipped checkpoints are not estimated.`}</p>
        <div className="tc-split-table" role="table" aria-label="Actual checkpoint splits and sector deltas">
          <div role="row" className="tc-split-table-head">
            <span role="columnheader">Checkpoint</span><span role="columnheader">Elapsed</span><span role="columnheader">Split Δ</span><span role="columnheader">Sector Δ</span>
          </div>
          {result.rows.map(row=>(
            <div role="row" key={row.index} data-split-row={row.index} data-split-outcome={row.outcome}>
              <span role="cell" title={labels[row.index-1]??""}><b>{String(row.index).padStart(2,"0")}</b> {labels[row.index-1]??"Checkpoint"}</span>
              <span role="cell">{row.time===null?"—":fmtSplitTime(row.time)}</span>
              <span role="cell" className="tc-split-delta" data-delta={row.delta!==null?row.delta:""}>{renderDelta(row)}</span>
              <span role="cell" className="tc-split-delta" title={row.sectorTime===null?"Adjacent checkpoint not recorded":`Sector ${row.sectorTime.toFixed(2)}s`}>{renderDelta(row,true)}</span>
            </div>
          ))}
        </div>
        <p className="tc-split-explain">Negative is quicker. Positive is slower. “—” means unavailable, not zero. Sector compares between adjacent saved checkpoints.</p>
      </div>
    </details>
  );
}

function Crown({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M3 8.5l4.2 3.2L12 5l4.8 6.7L21 8.5l-1.6 9.2H4.6L3 8.5z" fill="currentColor" />
      <circle cx="12" cy="4" r="1.6" fill="currentColor" />
      <circle cx="3.4" cy="7.6" r="1.4" fill="currentColor" />
      <circle cx="20.6" cy="7.6" r="1.4" fill="currentColor" />
    </svg>
  );
}

function PlayIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M8 5.5v13a1 1 0 001.53.85l10-6.5a1 1 0 000-1.7l-10-6.5A1 1 0 008 5.5z" />
    </svg>
  );
}

function Speaker({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z" fill="currentColor" stroke="none" />
      {muted ? (
        <>
          <path d="M16 9.5l4 5M20 9.5l-4 5" />
        </>
      ) : (
        <>
          <path d="M15.5 9a4.2 4.2 0 010 6" />
          <path d="M18 6.5a7.5 7.5 0 010 11" />
        </>
      )}
    </svg>
  );
}

function Key({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <span
      className={`inline-flex h-7 items-center justify-center rounded-lg border border-b-[3px] border-[#d9cbb4] bg-white px-2 font-display text-[11px] font-semibold text-[var(--navy)] shadow-sm ${
        wide ? "min-w-[3.6rem]" : "min-w-[1.75rem]"
      }`}
    >
      {children}
    </span>
  );
}

function BeanDots() {
  return (
    <div className="flex items-center gap-1.5">
      {CHARACTERS.map((c) => (
        <span
          key={c.name}
          title={c.name}
          className="h-4 w-4 rounded-full border-2 border-white shadow-sm"
          style={{ background: hex(c.color), boxShadow: `inset 0 -3px 0 rgba(0,0,0,0.12), 0 0 0 2px ${hex(c.hatColor)}55` }}
        />
      ))}
    </div>
  );
}

export default function GameView() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [hud, setHud] = useState<HudState>(initialHud);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const activePointers = useRef(new Map<number, VirtualKey>());
  const [isTouch, setIsTouch] = useState(false);
  const [boot, setBoot] = useState<BootView>({phase:"loading"});
  const bootReady=boot.phase==="ready";
  const [levelIdx, setLevelIdx] = useState(0);
  const [practiceMenu,setPracticeMenu]=useState(false);
  const [tourMenu,setTourMenu]=useState(false);
  const [practiceStart,setPracticeStart]=useState(0);
  const [progress, setProgress] = useState<ProgressView>(initialProgressView);

  useEffect(() => {
    setIsTouch(typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas=canvasRef.current;
    const exposed=window as unknown as {__game?:Game};
    const session=createBootSession<Game>({
      schedule:run=>scheduleBootPaint(run,{
        hidden:()=>document.hidden,
        requestAnimationFrame:window.requestAnimationFrame?.bind(window),
        cancelAnimationFrame:window.cancelAnimationFrame?.bind(window),
        setTimeout:window.setTimeout.bind(window),
        clearTimeout:window.clearTimeout.bind(window),
      }),
      construct:()=>{
        let start=0;
        try{
          const saved=Number(localStorage.getItem(LEVEL_KEY)||0);
          if(Number.isInteger(saved))start=Math.max(0,Math.min(LEVELS.length-1,saved));
        }catch{/* storage unavailable */}
        setLevelIdx(start);
        return new Game(canvas,{
          onHud:h=>{const phase=session.phase();if(phase==="constructing"||phase==="ready")setHud(h);},
          onProgress:p=>{const phase=session.phase();if(phase==="constructing"||phase==="ready")setProgress(p);},
        },start);
      },
      isContextLost:g=>g.renderer.getContext().isContextLost(),
      publish:g=>{gameRef.current=g;exposed.__game=g;},
      clear:g=>{
        if(gameRef.current===g){gameRef.current=null;activePointers.current.clear();}
        if(exposed.__game===g)delete exposed.__game;
      },
      onState:setBoot,
      onError:err=>console.error("Tumble Club failed to start",err),
      bridge:gameBridge,
    });
    const onContextLost=()=>session.contextLost();
    // A real terminal document teardown need not trigger React unmount.
    // Preserve a bfcache document: its still-owned game may resume naturally.
    const onPageHide=(event:PageTransitionEvent)=>{if(!event.persisted)session.dispose();};
    canvas.addEventListener("webglcontextlost",onContextLost);
    window.addEventListener("pagehide",onPageHide);
    session.start();
    return ()=>{
      window.removeEventListener("pagehide",onPageHide);
      canvas.removeEventListener("webglcontextlost",onContextLost);
      session.dispose();
    };
  }, []);

  const play = useCallback(() => {
    const g=gameRef.current;if(!g)return;
    activePointers.current.clear();
    setPaused(false);
    setPracticeMenu(false);
    setTourMenu(false);
    g.play();
  }, []);
  const startTour=useCallback(()=>{
    const g=gameRef.current;if(!g)return;
    activePointers.current.clear();setPaused(false);setPracticeMenu(false);
    if(g.startTour()){setTourMenu(false);setLevelIdx(0);}
  },[]);
  const continueTour=useCallback(()=>{
    const g=gameRef.current;if(!g)return;
    activePointers.current.clear();setPaused(false);
    if(g.advanceTour()){setLevelIdx(LEVELS.findIndex(l=>l.id===g.level.id));}
  },[]);
  const startPractice=useCallback((index:number)=>{
    const g=gameRef.current;
    if(!g)return;
    activePointers.current.clear();
    setPaused(false);
    if(g.startPractice(index))setPracticeMenu(false);
  },[]);
  const restart=useCallback(()=>{
    const g=gameRef.current;if(!g)return;
    activePointers.current.clear();
    setPaused(false);
    g.restartRun();
  },[]);

  const selectLevel = useCallback((i: number) => {
    const g=gameRef.current;if(!g)return;
    setLevelIdx(i);
    setPracticeMenu(false);
    setTourMenu(false);
    setPracticeStart(0);
    activePointers.current.clear();
    setPaused(false);
    try {
      localStorage.setItem(LEVEL_KEY, String(i));
    } catch {
      /* ignore */
    }
    g.setLevel(i);
  }, []);

  const toggleGhost = () => gameRef.current?.setGhostEnabled(!progress.ghostEnabled);
  const playGhost = () => {
    const g=gameRef.current;if(!g)return;
    g.setGhostEnabled(true);
    play();
  };

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if(!g) return;
    activePointers.current.clear();
    setPaused(g.setPaused(!g.paused));
  }, []);

  useEffect(() => {
    if(!bootReady)return;
    const onKey = (e: KeyboardEvent) => {
      if(!gameRef.current||e.repeat) return;
      if(practiceMenu||tourMenu){
        if(e.code==="Escape"){e.preventDefault();setPracticeMenu(false);setTourMenu(false);}
        return; // Native focused modal actions retain Enter.
      }
      if ((e.code === "Escape" || (e.code === "KeyP"&&!isNativeControl(e.target))) && (hud.phase === "countdown" || hud.phase === "racing")&&!hud.practice?.complete) {
        e.preventDefault();
        togglePause();
      }
      if (e.code !== "Enter") return;
      if(hud.tour&&hud.phase==="finished"){
        if(isNativeControl(e.target))return;
        e.preventDefault();
        if(hud.tour.awaitingNext)continueTour();
        else if(!hud.tour.complete)restart();
        return;
      }
      if(hud.practice?.complete){
        // Focused result buttons retain native Enter; a shortcut from
        // the game canvas/background retries the same training sector.
        if(isNativeControl(e.target))return;
        e.preventDefault();restart();return;
      }
      if (hud.phase === "title" || hud.phase === "finished") {
        // Focused native controls keep their ordinary Enter action;
        // only canvas/background Enter remains the race shortcut.
        if(isNativeControl(e.target))return;
        e.preventDefault();
        play();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bootReady,hud.phase,hud.practice?.complete,hud.tour?.awaitingNext,hud.tour?.complete,practiceMenu,tourMenu,play,restart,togglePause,continueTour]);

  const toggleMute = () => {
    const g=gameRef.current;if(!g)return;
    const next = !muted;
    setMuted(next);
    g.setMuted(next);
  };

  const touchHandlers = (key: VirtualKey) => {
    const release = (e: PointerEvent<HTMLButtonElement>, cancel: boolean) => {
      if(!gameRef.current||activePointers.current.get(e.pointerId) !== key) return;
      activePointers.current.delete(e.pointerId);
      if([...activePointers.current.values()].includes(key)) return;
      if(cancel) gameRef.current?.cancelVirtual(key);
      else gameRef.current?.setVirtual(key, false);
    };
    return {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        const g=gameRef.current;if(!g)return;
        e.preventDefault();
        if(e.pointerType === "mouse" && e.button !== 0) return;
        activePointers.current.set(e.pointerId,key);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* optional in older browsers */ }
        g.setVirtual(key,true);
      },
      onPointerUp: (e: PointerEvent<HTMLButtonElement>) => release(e,false),
      onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => release(e,true),
      onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => release(e,true),
      onPointerLeave: (e: PointerEvent<HTMLButtonElement>) => {
        if(!e.currentTarget.hasPointerCapture(e.pointerId)) release(e,true);
      },
    };
  };

  const practice=hud.practice??null;
  const tour=hud.tour??null;
  const latestTourRound=tour?.rounds.find(r=>r.course===tour.course);
  const practiceChoices=hud.practiceOptions??[];
  const selectedPractice=practiceChoices.find(o=>o.startIndex===practiceStart)??practiceChoices[0];
  const showTitle = hud.phase === "title";
  const showCountdown = hud.phase === "countdown";
  const showRace = hud.phase === "racing" || hud.phase === "finished";
  const signal=startSignal(hud.phase==="title"?"title":"playing",hud.phase==="title"?"countdown":hud.phase,hud.countdown,hud.time);
  const showGo=signal==="go";
  const countNum=Math.max(1,Math.min(3,Math.ceil(hud.countdown)));
  const countText=signal==="three"?"Ready":signal==="two"?"Set":signal==="one"?"Get set":practice?"Practice on":"Race on";
  const bannerVisible = hud.inRedLight && hud.bannerTone !== "none" && hud.phase !== "countdown";
  const route=hud.route;
  const liveSplit=hud.split;
  const nextDistance=route?.signedMeters;
  const nextText=nextDistance===null||nextDistance===undefined?"":nextDistance < -1?Math.abs(nextDistance)+"m back":nextDistance<=1?"Here":nextDistance+"m";
  const routeLabel=route?("Checkpoint "+route.cleared+" of "+route.total+" saved"+(route.next?"; next "+route.next+" "+nextText:"; final approach")+(liveSplit?"; "+splitText(liveSplit):"")):"";

  const toast = practice?.complete?null:
    hud.zapFlash > 0
      ? { text: "Zapped! Freeze when it turns red", tone: "red" as const }
      : hud.splashFlash > 0
        ? { text: practice?"Splash! Back to practice start":route?.cleared ? "Splash! Back to the last checkpoint" : "Splash! Back to start", tone: "blue" as const }
        : hud.checkpointFlash > 0
          ? { text: route ? "Checkpoint "+route.cleared+"/"+route.total+" saved!" : "Checkpoint!", tone: "green" as const }
          : null;

  const results = hud.results ?? [];
  const playerResult = results.find((r) => r.isPlayer);
  const place = playerResult?.place ?? hud.playerPlace;
  const win = place === 1;
  const courseId = LEVELS[levelIdx].id as CourseId;
  const courseProgress = progress.courses[courseId];
  const bestLabel = progress.sessionOnly ? "Session best" : "Personal best";
  const ghostTime = progress.ghosts[courseId];
  const ghostAvailable = ghostTime !== undefined;
  const raceSummary = progress.result?.levelId===courseId ? progress.result : null;
  const splitResult=progress.splitResult?.levelId===courseId?progress.splitResult:null;
  const newBest = raceSummary?.newBest ?? false;
  const medalCount=Object.values(progress.courses).filter(c=>c.medal!=="none").length;
  const bestDelta = !raceSummary ? "" : raceSummary.previousBest===null ? "First recorded finish" :
    Math.abs(raceSummary.delta??0)<.05 ? "Matched best" :
    (raceSummary.delta??0)<0 ? `${Math.abs(raceSummary.delta!).toFixed(1)}s faster` : `${raceSummary.delta!.toFixed(1)}s slower`;


  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[var(--sky)] font-body text-[var(--navy)] select-none">
      <canvas ref={canvasRef} aria-hidden={!bootReady} className="absolute inset-0 block h-full w-full touch-none" />
      {!bootReady?<BootPanel state={boot}/>:<>

      {/* soft vignette, strength follows the level's lighting */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 58%, rgba(8,24,40,var(--vignette,0.2)) 100%)" }}
      />

      {/* progress line */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1.5 bg-[var(--navy)]/10">
        <div
          className="h-full rounded-r-full bg-gradient-to-r from-[var(--turquoise)] via-[var(--yellow)] to-[var(--coral)] transition-[width] duration-200"
          style={{ width: `${Math.max(2, hud.progress * 100)}%` }}
        />
        {route&&hud.phase!=="title"&&route.ticks.map(t=><span key={t.index} aria-hidden="true" data-checkpoint-tick={t.index} data-cleared={t.cleared}
          className={"tc-route-tick "+(t.cleared?"is-cleared":"")} style={{left:`${t.fraction*100}%`}}/>)}
      </div>

      {/* sound toggle */}
      {showTitle && (
        <button
          onClick={toggleMute}
          aria-label={muted ? "Unmute" : "Mute"}
          className="absolute right-3 top-4 z-40 grid h-10 w-10 place-items-center rounded-full border-2 border-white/70 bg-[var(--cream)]/90 text-[var(--navy)] shadow-md backdrop-blur transition hover:scale-105 active:scale-95"
        >
          <Speaker muted={muted} />
        </button>
      )}

      {(showCountdown || hud.phase === "racing") && !paused && !practice?.complete && (
        <button aria-label={practice?"Pause practice":"Pause race"} onClick={togglePause}
          title="Pause (Esc / P)"
          className="tc-pause-button absolute right-3 top-3 z-[35] grid h-10 w-10 place-items-center rounded-xl border-2 border-white/70 bg-[var(--navy)]/90 text-white shadow-md backdrop-blur active:scale-95">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
        </button>
      )}

      {/* ---------------- TITLE ---------------- */}
      {showTitle && !practiceMenu && (
        <div className="tc-title pointer-events-none absolute inset-0 z-30 flex items-center justify-start bg-gradient-to-r from-[var(--navy)]/25 via-transparent to-transparent p-5 sm:p-10">
          <div className="tc-title-card pointer-events-auto w-[min(92vw,430px)] animate-pop rounded-[2rem] border-4 border-white/80 bg-[var(--cream)]/95 p-5 shadow-[0_20px_50px_rgba(18,60,74,0.3)] backdrop-blur-sm sm:p-6">
            <div className="tc-title-heading flex items-center gap-3">
              <div className="tc-title-logo grid h-14 w-14 shrink-0 -rotate-6 place-items-center rounded-2xl bg-[var(--coral)] text-[var(--yellow)] shadow-[0_5px_0_var(--coral-dark)]">
                <Crown className="h-8 w-8" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-[2.6rem] font-bold leading-[0.9] tracking-tight sm:text-5xl">
                  Tumble <span className="text-[var(--coral)]">Club</span>
                </h1>
                <p className="mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.24em] text-[var(--navy)]/45">
                  8 beans · 4 wild worlds
                </p>
              </div>
            </div>

            <p className="tc-title-description mt-4 text-[13px] font-semibold leading-snug text-[var(--navy)]/65">
              Bounce, dive and shove through four obstacle worlds — sunny lagoon, glacier, volcano and sunset. First bean to the arch takes the crown.
            </p>

            <div className="tc-course-picker mt-4">
              <div className="tc-course-label mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-[0.2em] text-[var(--navy)]/40">
                <span>Course</span>
                <span className="tc-title-progress flex min-w-0 items-center gap-1.5 normal-case tracking-normal text-[var(--navy)]/65">
                  <span data-progress-best title={progress.sessionOnly?"Best available while this game session stays open. Reload clears it.":"Best available on this device."} className="whitespace-nowrap">{bestLabel} {fmt(courseProgress.bestTime??0)}</span>
                  {ghostAvailable && (
                    <button type="button" onClick={toggleGhost} aria-pressed={progress.ghostEnabled}
                      aria-label={progress.ghostEnabled?"Disable session ghost":"Enable session ghost"}
                      title={`Optional session replay · ${fmt(ghostTime??0)} · Reload clears it`}
                      className={`tc-ghost-toggle rounded-full px-1.5 py-0.5 whitespace-nowrap ${progress.ghostEnabled?"bg-[#6e58b8] text-white":"bg-white text-[var(--navy)] border border-[var(--navy)]/15"}`}>
                      Ghost {progress.ghostEnabled?"on":"off"}
                    </button>
                  )}
                </span>
              </div>
              <div className="tc-course-grid grid grid-cols-4 gap-1.5">
                {LEVELS.map((lv, i) => (
                  <button
                    key={lv.id}
                    onClick={() => selectLevel(i)}
                    aria-pressed={i === levelIdx}
                    aria-label={lv.name.split(" ")[0]}
                    aria-description={`${medalNames[progress.courses[lv.id as CourseId].medal]} · ${bestLabel} ${fmt(progress.courses[lv.id as CourseId].bestTime??0)}`}
                    title={`${lv.name} · ${medalNames[progress.courses[lv.id as CourseId].medal]} · ${fmt(progress.courses[lv.id as CourseId].bestTime??0)}`}
                    className={`rounded-xl border-2 px-2 py-1.5 text-left transition ${
                      i === levelIdx ? "border-[var(--navy)] bg-white shadow-md" : "border-transparent bg-white/55 hover:bg-white/90"
                    }`}
                  >
                    <span className="tc-course-name flex items-center gap-1">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: lv.accent }} />
                      <span className="font-display text-[12px] font-bold leading-none">{lv.id==="frost"?"Frost":lv.name.split(" ")[0]}</span>
                      {progress.courses[lv.id as CourseId].medal!=="none"&&<span className="ml-auto" data-medal={progress.courses[lv.id as CourseId].medal}><MedalCoin medal={progress.courses[lv.id as CourseId].medal} small/></span>}
                    </span>
                    <span className="mt-1 flex gap-0.5">
                      {[1, 2, 3].map((d) => (
                        <span key={d} className={`h-1 w-3.5 rounded-full ${d <= lv.difficulty ? "bg-[var(--coral)]" : "bg-[var(--navy)]/12"}`} />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
              <p className="tc-course-tagline mt-1.5 text-[11px] font-bold text-[var(--navy)]/55">
                {LEVELS[levelIdx].name} · {LEVELS[levelIdx].tagline}
                <span className="mt-1 block text-[10px] font-extrabold tracking-wide text-[var(--navy)]/55">
                  Finish bronze · Podium silver · Win gold{courseProgress.clean?" · Clean run earned ✓":""}
                </span>
              </p>
            </div>

            <div className="tc-title-actions mt-4 grid grid-cols-[1.2fr_1fr_1fr] gap-2">
              <button
                onClick={play}
                className="tc-play group flex w-full items-center justify-center gap-2.5 rounded-2xl border-b-[6px] border-[var(--coral-dark)] bg-[var(--coral)] px-4 py-3.5 font-display text-2xl font-bold text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-1 active:border-b-2"
              >
                <PlayIcon className="h-6 w-6 transition group-hover:scale-110" />
                Play
              </button>
              <button type="button" disabled={practiceChoices.length===0} onClick={()=>{if(!gameRef.current)return;setPracticeStart(practiceChoices[0]?.startIndex??0);setPracticeMenu(true);}}
                className="tc-practice-open rounded-2xl border-2 border-[var(--navy)]/15 border-b-4 bg-white/90 px-3 py-2 font-display text-lg font-bold text-[var(--navy)] shadow-sm disabled:opacity-40">
                Practice
              </button>
              <button type="button" onClick={()=>{if(gameRef.current)setTourMenu(true);}}
                className="tc-tour-open rounded-2xl border-2 border-[#528f89]/35 border-b-4 bg-[#d9efe8] px-2 py-2 font-display text-lg font-bold text-[var(--navy)] shadow-sm">
                Club Tour
              </button>
            </div>

            <div className="tc-title-controls mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] font-bold text-[var(--navy)]/60">
              <span className="flex items-center gap-1.5"><Key wide>WASD</Key> Move</span>
              <span className="flex items-center gap-1.5"><Key wide>Space</Key> Jump</span>
              <span className="flex items-center gap-1.5"><Key wide>Shift</Key> Dive</span>
              <span className="flex items-center gap-1.5"><Key>K</Key> Kick</span>
            </div>

            <div className="tc-title-footer mt-4 flex items-center justify-between border-t border-[var(--navy)]/10 pt-3">
              <BeanDots />
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--navy)]/55" title={progress.sessionOnly?"Progress lasts for this game session.":"Course medals on this device."}>
                {medalCount}/{LEVELS.length} courses · {progress.sessionOnly?"Session":"Medals"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Real checkpoint-to-checkpoint solo practice. No ranked record. */}
      {showTitle&&practiceMenu&&(
        <div className="tc-practice-overlay absolute inset-0 z-40 flex items-center justify-center bg-[var(--navy)]/35 p-3">
          <section role="dialog" aria-modal="true" aria-label="Sector practice" className="tc-practice-card w-[min(92vw,410px)] rounded-3xl border-4 border-white/80 bg-[var(--cream)] p-5 shadow-xl">
            <div className="tc-practice-kicker">UNRANKED PRACTICE</div>
            <h2 className="font-display text-3xl font-bold leading-none">Practice a sector</h2>
            <p className="tc-practice-description mt-2 text-sm font-semibold text-[var(--navy)]/70">Reach the real goal. Checkpoint starts have brief protection. No medals, bests, ghosts or splits.</p>
            <label className="tc-practice-field mt-3 block">
              <span className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-[var(--navy)]/65">{LEVELS[levelIdx].name}</span>
              <select autoFocus aria-label="Practice sector" value={selectedPractice?.startIndex??0} onChange={e=>{if(gameRef.current)setPracticeStart(Number(e.target.value));}}
                className="w-full min-w-0 rounded-xl border-2 border-[var(--navy)]/15 bg-white px-2 py-2 font-bold text-[var(--navy)]">
                {practiceChoices.map(o=><option key={o.startIndex} value={o.startIndex}>{practiceLabel(o)}</option>)}
              </select>
            </label>
            {selectedPractice&&<aside className="tc-sector-coach" data-practice-coach={selectedPractice.coach.title} aria-label="Sector briefing" aria-live="polite">
              <div className="tc-sector-coach-head"><span>Training focus · {selectedPractice.coach.title}</span><b>~{selectedPractice.coach.meters}m ahead</b></div>
              <p>{selectedPractice.coach.tip}</p>
            </aside>}
            <div className="tc-practice-actions mt-3 grid grid-cols-[1.5fr_1fr] gap-2">
              <button type="button" disabled={!selectedPractice} onClick={()=>selectedPractice&&startPractice(selectedPractice.startIndex)}
                className="rounded-xl border-b-4 border-[var(--coral-dark)] bg-[var(--coral)] px-3 py-2 font-display text-lg font-bold text-white disabled:opacity-40">Start practice</button>
              <button type="button" onClick={()=>setPracticeMenu(false)} className="rounded-xl border-2 border-white bg-white/80 px-3 py-2 font-display font-bold">Back</button>
            </div>
          </section>
        </div>
      )}

      {showTitle&&tourMenu&&(
        <div className="tc-practice-overlay absolute inset-0 z-40 flex items-center justify-center bg-[var(--navy)]/35 p-3">
          <section role="dialog" aria-modal="true" aria-label="Club Tour" className="tc-tour-card w-[min(92vw,420px)] rounded-3xl border-4 border-white/80 bg-[var(--cream)] p-5 shadow-xl"
            onKeyDown={e=>{if(e.key==="Tab"){const bs=e.currentTarget.querySelectorAll("button");const first=bs[0],last=bs[bs.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}}>
            <div className="tc-practice-kicker">THREE REAL RANKED RACES</div>
            <h2 className="font-display text-3xl font-bold leading-none">Club Tour</h2>
            <div className="tc-tour-course-strip" aria-label="Courses in order">
              {TOUR_COURSES.map((id,i)=><span key={id}><b>{i+1}</b> {LEVELS.find(l=>l.id===id)!.name.split(" ")[0]}</span>)}
            </div>
            <p className="tc-tour-explain">Earn 8 points for first down to 1 for eighth. Aim for 24 across three rounds. Course medals, times and ghosts still count; Tour score isn’t saved when you leave or reload.</p>
            <div className="tc-tour-actions grid grid-cols-[1.5fr_1fr] gap-2">
              <button autoFocus type="button" onClick={startTour} className="rounded-xl border-b-4 border-[var(--coral-dark)] bg-[var(--coral)] px-3 py-2 font-display font-bold text-white">Start Tour</button>
              <button type="button" onClick={()=>setTourMenu(false)} className="rounded-xl border-2 border-white bg-white/80 px-3 py-2 font-display font-bold">Back</button>
            </div>
          </section>
        </div>
      )}

      {tour&&showCountdown&&(
        <div className="tc-practice-countdown-badge pointer-events-none absolute left-3 top-3 z-30" data-tour-round={tour.round}>Club Tour · Round {tour.round}/3</div>
      )}
      {practice&&showCountdown&&(
        <div className="tc-practice-countdown-badge pointer-events-none absolute left-3 top-3 z-30" data-practice-unranked="true">Practice · Unranked</div>
      )}
      {/* ---------------- COUNTDOWN ---------------- */}
      {(showCountdown || showGo) && !paused && (
        <div className="tc-countdown pointer-events-none absolute inset-0 z-30" aria-hidden="false">
          <div data-race-signal={signal} role="status" aria-live="polite" aria-atomic="true"
            className={"tc-race-signal "+(showGo?"tc-race-signal-go":"")}>
            <div className="tc-signal-count font-display">{showGo?"GO!":countNum}</div>
            <div className="tc-signal-info">
              <div className="tc-signal-lamps" aria-hidden="true">
                {[0,1,2].map(i=><i key={i} className={i<signalCount(signal)?"is-lit":""}/>)}
              </div>
              <div className="tc-signal-label font-display">{countText}</div>
              <div className="tc-signal-note">{showGo?"Tumble time":"Race starts in "+countNum}</div>
            </div>
          </div>
          {showCountdown&&(
            <div className="tc-countdown-controls">
              <span className="font-display text-[var(--yellow)] font-semibold">{practice?"Practice kit":"Race kit"}</span>
              <span><Key wide>WASD</Key> Move</span>
              <span><Key wide>Space</Key> Jump</span>
              <span><Key wide>Shift</Key> Dive</span>
              <span><Key>K</Key> Kick</span>
            </div>
          )}
        </div>
      )}

      {/* ---------------- RACE HUD ---------------- */}
      {showRace && (
        <>
          <div className="tc-race-hud pointer-events-none absolute inset-x-0 top-3 z-20 flex items-start justify-between gap-2 pl-3 pr-16 sm:top-4 sm:pl-5 sm:pr-16">
            {practice?(
              <div data-practice-unranked="true" className="tc-practice-race-badge rounded-2xl border-2 border-white/70 bg-[var(--cream)]/95 shadow-md">
                <div className="font-display font-bold leading-none">Practice</div>
                <div className="text-[9px] font-extrabold uppercase tracking-wider text-[var(--navy)]/60">Unranked</div>
              </div>
            ):(
              <div className="flex items-center gap-2 rounded-2xl border-2 border-white/70 bg-[var(--cream)]/95 px-3 py-1.5 shadow-md backdrop-blur">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--coral)] font-display text-sm font-bold text-white">
                  {hud.place}
                </div>
                <div className="leading-none">
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[var(--navy)]/40" data-tour-live={tour?.round}>{tour?"Tour "+tour.round+"/3":"Position"}</div>
                  <div className="font-display text-sm font-bold">
                    {ordinal(hud.place)} <span className="text-[var(--navy)]/35">/ {hud.total}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col items-center">
              <div className="rounded-2xl border-2 border-white/70 bg-[var(--navy)]/85 px-4 py-1.5 text-center shadow-md backdrop-blur">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-white/50">{practice?"Sector time":("Time"+(progress.ghostEnabled&&ghostAvailable?" · Ghost":""))}</div>
                <div className="font-display text-xl font-bold leading-none tabular-nums text-white">{fmt(practice?practice.elapsed:hud.finished ? hud.playerTime : hud.time)}</div>
              </div>
              <div className="tc-route-status" data-route-progress={route?.cleared??0} data-route-total={route?.total??0}
                data-next-checkpoint={route?.nextIndex??""} data-practice-goal={practice?(practice.goalIndex??"finish"):undefined}
                aria-label={practice?("Practice goal "+practice.goalLabel+" · unranked"):routeLabel||hud.section}>
                <div className="tc-route-section">
                  <span className="tc-route-section-name">{practice?(practice.goalIndex===null?"Finish":"CP"+practice.goalIndex+" "+practice.goalLabel):hud.section}</span>
                  {route&&!hud.finished&&(
                    <span className="tc-route-count">
                      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M3 14V2m0 1c3-2 6 2 10 0v6c-4 2-7-2-10 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      <span>{route.cleared}/{route.total}</span>
                    </span>
                  )}
                  {liveSplit&&!hud.finished&&liveSplit.delta!==null&&<span data-route-live-split={liveSplit.delta} className="tc-route-live-split" data-tone={liveSplit.outcome}
                    title={splitText(liveSplit)}>{formatSplitDelta(liveSplit.delta)}</span>}
                </div>
                {practice&&!practice.complete&&(
                  <div className="tc-route-next"><span>Reach real {practice.goalIndex===null?"finish":"checkpoint"}</span>
                    <b>{practice.remaining < -1?Math.abs(practice.remaining)+"m back":practice.remaining<=1?"Here":practice.remaining+"m"}</b></div>
                )}
                {route&&!hud.finished&&(
                  <div className="tc-route-next" title={route.next?"Next: "+route.next+" · "+nextText:"Final approach"}>
                    <span>{route.next?"Next: "+route.next:"Final approach"}</span>{route.next&&nextText&&<b>{nextText}</b>}
                  </div>
                )}
              </div>
            </div>

            <div className="hidden items-center gap-2 rounded-2xl border-2 border-white/70 bg-[var(--cream)]/95 px-3 py-2 shadow-md backdrop-blur sm:flex">
              <span className="text-base">💦</span>
              <div className="leading-none">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-[var(--navy)]/40">Splashes</div>
                <div className="font-display text-sm font-bold">{hud.splashes}</div>
              </div>
            </div>
          </div>

          {bannerVisible && (
            <div className="pointer-events-none absolute inset-x-0 top-[5.6rem] z-20 flex justify-center px-4 sm:top-24">
              <div
                className={`animate-banner rounded-full border-4 border-white/80 px-5 py-2 text-center font-display text-base font-bold uppercase tracking-[0.12em] text-white shadow-lg backdrop-blur sm:text-xl ${
                  hud.bannerTone === "red"
                    ? "bg-[#e8453c]"
                    : hud.bannerTone === "yellow"
                      ? "bg-[#e8a91c]"
                      : "bg-[#1fae7a]"
                }`}
              >
                {hud.banner}
              </div>
            </div>
          )}

          {toast && (
            <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center px-4">
              <div
                className={`animate-toast rounded-full border-2 border-white/70 px-4 py-1.5 font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg backdrop-blur ${
                  toast.tone === "red" ? "bg-[#e8453c]" : toast.tone === "blue" ? "bg-[#2b9fd8]" : "bg-[#1fae7a]"
                }`}
              >
                <div>{toast.text}</div>
                {toast.tone==="green"&&liveSplit&&route?.cleared===liveSplit.index&&(
                  <div role="status" data-live-split={liveSplit.index} data-split-tone={liveSplit.outcome}
                    className="tc-live-split">{splitText(liveSplit)}</div>
                )}
              </div>
            </div>
          )}

          {!isTouch && !hud.finished && !practice?.complete && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 hidden justify-center sm:flex">
              <div className="flex items-center gap-3 rounded-full border-2 border-white/25 bg-[var(--navy)]/70 px-4 py-1.5 text-[11px] font-bold text-white/90 shadow-md backdrop-blur">
                <span className="flex items-center gap-1"><Key>WASD</Key> Move</span>
                <span className="text-white/25">·</span>
                <span className="flex items-center gap-1"><Key wide>Space</Key> Jump</span>
                <span className="text-white/25">·</span>
                <span className="flex items-center gap-1"><Key wide>Shift</Key> Dive</span>
                <span className="text-white/25">·</span>
                <span className="flex items-center gap-1"><Key>K</Key> Kick</span>
              </div>
            </div>
          )}

          {isTouch && !paused && !hud.finished && !practice?.complete && hud.phase === "racing" && (
            <div className="tc-touch absolute inset-x-0 bottom-0 z-30 flex items-end justify-between p-4 pointer-events-none">
              <div className="tc-dpad grid grid-cols-3 grid-rows-3 gap-1.5">
                {[
                  ["", "up", ""],
                  ["left", "", "right"],
                  ["", "down", ""],
                ].map((row, ri) =>
                  row.map((dir, ci) =>
                    dir ? (
                      <button
                        key={`${ri}-${ci}`}
                        aria-label={dir}
                        {...touchHandlers(dir as VirtualKey)}
                        className="tc-touch-key pointer-events-auto touch-none grid h-12 w-12 place-items-center rounded-xl border-2 border-white/60 bg-[var(--cream)]/85 text-lg font-bold text-[var(--navy)] shadow-md active:bg-[var(--yellow)]"
                      >
                        {dir === "up" ? "▲" : dir === "down" ? "▼" : dir === "left" ? "◀" : "▶"}
                      </button>
                    ) : (
                      <span key={`${ri}-${ci}`} />
                    ),
                  ),
                )}
              </div>
              <div className="flex items-end gap-2">
                <button
                  {...touchHandlers("kick")}
                  className="tc-touch-key pointer-events-auto touch-none grid h-12 w-12 place-items-center rounded-full border-2 border-white/60 bg-[var(--purple)]/90 font-display text-[11px] font-bold text-white shadow-md active:scale-95"
                >
                  KICK
                </button>
                <button
                  {...touchHandlers("dive")}
                  className="tc-touch-key pointer-events-auto touch-none grid h-12 w-12 place-items-center rounded-full border-2 border-white/60 bg-[var(--turquoise)]/90 font-display text-[11px] font-bold text-white shadow-md active:scale-95"
                >
                  DIVE
                </button>
                <button
                  {...touchHandlers("jump")}
                  className="tc-touch-jump pointer-events-auto touch-none grid h-16 w-16 place-items-center rounded-full border-2 border-white/60 bg-[var(--coral)] font-display text-xs font-bold text-white shadow-[0_5px_0_var(--coral-dark)] active:translate-y-1 active:shadow-none"
                >
                  JUMP
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {paused && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-[var(--navy)]/65 p-3 backdrop-blur-[3px]">
          <section role="dialog" aria-modal="true" aria-label="Race paused" className="tc-pause-card max-h-[94dvh] w-[min(92vw,370px)] overflow-y-auto rounded-[1.5rem] border-4 border-white/85 bg-[var(--cream)] p-4 shadow-2xl sm:p-5">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[var(--navy)]/55">{LEVELS[levelIdx].name} · Take a breather</p>
            <h2 className="font-display text-3xl leading-none font-bold">{practice?"Practice paused":tour?"Tour paused":"Race paused"}</h2>
            <button autoFocus onClick={togglePause} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-[var(--coral-dark)] bg-[var(--coral)] px-3 py-2.5 font-display text-xl font-bold text-white shadow-md active:translate-y-0.5">
              <PlayIcon className="h-5 w-5"/> Resume
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={restart} className="rounded-xl border-2 border-white bg-white/80 p-2 font-display font-bold">{practice?"Restart sector":tour?"Restart round":"Restart race"}</button>
              <button onClick={()=>selectLevel(levelIdx)} className="rounded-xl border-2 border-white bg-white/80 p-2 font-display font-bold">{tour?"Abandon tour":"Course select"}</button>
            </div>
            <div className={`mt-2 grid gap-2 ${ghostAvailable&&!practice?"grid-cols-2":"grid-cols-1"}`}>
              <button onClick={toggleMute} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--navy)]/8 p-2 text-xs font-bold" aria-label={muted?"Unmute":"Mute"}>
                <Speaker muted={muted}/>{muted?"Sound off":"Sound on"}
              </button>
              {ghostAvailable&&!practice&&(
                <button onClick={toggleGhost} aria-pressed={progress.ghostEnabled} aria-label={progress.ghostEnabled?"Disable session ghost":"Enable session ghost"}
                  className="rounded-xl bg-[#6e58b8]/10 p-2 text-xs font-bold text-[#4e3a94]">
                  Ghost {progress.ghostEnabled?"on":"off"}
                </button>
              )}
            </div>
            {tour&&<p className="tc-tour-explain" data-tour-pause>Round {tour.round}/3 · {tour.points}/24 points earned. Restart retries only this round; abandon loses tour progress, not completed course records.</p>}
            {practice&&<aside className="tc-sector-coach" data-practice-coach={practice.coach.title} aria-label="Sector briefing">
              <div className="tc-sector-coach-head"><span>Training focus · {practice.coach.title}</span></div>
              <p>{practice.coach.tip}</p>
            </aside>}
          </section>
        </div>
      )}

      {practice?.complete&&(
        <div className="tc-practice-overlay absolute inset-0 z-40 flex items-center justify-center bg-[var(--navy)]/35 p-3">
          <section role="dialog" aria-modal="true" aria-label="Practice complete" className="tc-practice-card w-[min(92vw,420px)] rounded-3xl border-4 border-white/80 bg-[var(--cream)] p-5 shadow-xl">
            <div className="tc-practice-kicker">UNRANKED PRACTICE</div>
            <h2 className="font-display text-3xl font-bold leading-none">Sector complete!</h2>
            <p className="tc-practice-description mt-2 font-semibold text-[var(--navy)]/70">{practice.startLabel} → {practice.goalLabel}</p>
            <div className="tc-practice-result mt-3 flex items-center justify-between rounded-xl bg-white/85 px-3 py-2">
              <span className="font-display text-2xl font-bold tabular-nums" data-practice-time={practice.elapsed}>{fmt(practice.elapsed)}</span>
              <span className="text-xs font-bold">{practice.splashes} falls · {practice.zaps} zaps</span>
            </div>
            <p className="tc-practice-feedback mt-2 text-xs font-extrabold" data-practice-feedback={practiceFeedback(practice.splashes,practice.zaps)}>{practiceFeedback(practice.splashes,practice.zaps)}</p>
            <p className="tc-practice-result-note mt-1 text-xs font-semibold text-[var(--navy)]/60">Practice never saves a medal, best time, ghost or split.</p>
            <div className="tc-practice-actions mt-3 grid gap-2" style={{gridTemplateColumns:practice.nextStartIndex===null?"1.4fr 1fr":"1fr 1fr 1fr"}}>
              <button autoFocus type="button" onClick={restart} className="rounded-xl border-b-4 border-[var(--coral-dark)] bg-[var(--coral)] px-2 py-2 font-display font-bold text-white">Retry sector</button>
              {practice.nextStartIndex!==null&&<button type="button" onClick={()=>startPractice(practice.nextStartIndex!)} className="rounded-xl border-2 border-white bg-[var(--turquoise)] px-2 py-2 font-display font-bold text-white">Next sector</button>}
              <button type="button" onClick={()=>selectLevel(levelIdx)} className="rounded-xl border-2 border-white bg-white/85 px-2 py-2 font-display font-bold">Course select</button>
            </div>
          </section>
        </div>
      )}

      {tour&&!practice&&hud.phase==="finished"&&results.length>0&&(
        <div className="tc-results-overlay absolute inset-0 z-40 flex items-center justify-center p-3">
          <section role="dialog" aria-modal="true" aria-label={tour.complete?"Club Tour complete":"Club Tour result"} className="tc-tour-card tc-tour-result w-[min(94vw,460px)] rounded-3xl border-4 border-white/80 bg-[var(--cream)] p-5 shadow-xl"
            data-tour-complete={tour.complete} data-tour-score={tour.points} data-tour-round={tour.round}>
            <div className="tc-practice-kicker">CLUB TOUR · ROUND {tour.round}/3</div>
            <div className="tc-tour-result-heading">
              <div><h2 className="font-display text-3xl font-bold leading-none">{tour.complete?"Tour complete!":tour.awaitingNext?"Round complete!":"Round not scored"}</h2>
                {latestTourRound&&<p className="tc-tour-round-caption">{LEVELS.find(l=>l.id===latestTourRound.course)?.name} · {ordinal(latestTourRound.place)} · +{latestTourRound.points} pts{raceSummary?" · "+medalNames[raceSummary.medal]+" medal":""}</p>}
              </div>
              <div className="tc-tour-score" aria-label={tour.points+" of "+tour.maxPoints+" points"}><b>{tour.points}</b><span>/{tour.maxPoints} pts</span></div>
            </div>
            <p className="tc-tour-totals">Total time {fmt(tour.elapsed)} · {tour.falls} falls · {tour.zaps} zaps</p>
            <div className="tc-tour-actions grid gap-2" style={{gridTemplateColumns:tour.complete?"1fr":"1.4fr 1fr"}}>
              {tour.awaitingNext&&<button autoFocus type="button" onClick={continueTour} className="rounded-xl border-b-4 border-[var(--coral-dark)] bg-[var(--coral)] px-2 py-2 font-display font-bold text-white">Next: {LEVELS.find(l=>l.id===tour.nextCourse)?.name.split(" ")[0]} →</button>}
              {!tour.complete&&!tour.awaitingNext&&<button autoFocus type="button" onClick={restart}
                className="rounded-xl border-b-4 border-[var(--coral-dark)] bg-[var(--coral)] px-2 py-2 font-display font-bold text-white">Retry round</button>}
              <button autoFocus={tour.complete} type="button" onClick={()=>selectLevel(levelIdx)}
                className={tour.complete?"rounded-xl border-b-4 border-[var(--coral-dark)] bg-[var(--coral)] px-2 py-2 font-display font-bold text-white":"rounded-xl border-2 border-white bg-white/80 px-2 py-2 font-display font-bold"}>{tour.complete?"Finish Tour":"Abandon tour"}</button>
            </div>
            <div className="tc-tour-rounds" aria-label="Your completed round scores">
              {TOUR_COURSES.map((id,i)=>{const lv=LEVELS.find(l=>l.id===id)!;const round=tour.rounds.find(r=>r.course===lv.id);return <div key={lv.id} data-tour-course={lv.id} data-tour-earned={round?.points??""}><span><b>{i+1}.</b> {lv.name.split(" ")[0]}</span><span>{round?ordinal(round.place)+" · "+fmt(round.time):"Yet to race"}</span><strong>{round?round.points+" pt"+(round.points===1?"":"s"):"—"}</strong></div>;})}
            </div>
            <p className="tc-tour-explain">Only your round scores count. Leaving discards the Tour score; completed course records still count.</p>
          </section>
        </div>
      )}

      {/* ---------------- FINISH ---------------- */}
      {!practice && !tour && hud.phase === "finished" && results.length > 0 && (
        <div className="tc-results-overlay absolute inset-0 z-40 flex items-center justify-center p-4">
          <div role="dialog" aria-label="Race results" className="tc-results-card max-h-[92dvh] w-[min(94vw,470px)] animate-pop overflow-y-auto rounded-[2rem] border-4 border-white/80 bg-[var(--cream)] p-5 shadow-[0_24px_60px_rgba(18,60,74,0.4)] sm:p-6">
            <div className="tc-results-heading flex items-center gap-3">
              <div
                className="tc-results-place tc-result-badge grid h-16 w-16 shrink-0 place-items-center rounded-2xl border-4 border-white font-display text-2xl font-bold text-white shadow-md"
                data-podium={win?"gold":place<=3?"silver":"bronze"}
                style={{background:raceSummary?medalColors[raceSummary.medal]:win?"#e5ad28":"#2ec9bd"}}
              >
                <span>{ordinal(place)}</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[var(--navy)]/40">
                  {win ? "Club champion" : "Race complete"}
                  {newBest && <span data-new-best="true" className="rounded-full bg-[var(--yellow)] px-2 py-0.5 text-[9px] tracking-widest text-[var(--navy)]">New best</span>}
                </div>
                <h2 className="font-display text-3xl font-bold leading-none">
                  {win ? "You win!" : place <= 3 ? "Podium!" : "Nice tumble!"}
                </h2>
                <p className="tc-results-subtitle mt-1 text-[12px] font-semibold text-[var(--navy)]/55">
                  {win ? "The crown is yours. Wear it proudly." : `You crossed the arch in ${ordinal(place)} place.`}
                </p>
              </div>
            </div>

            <div className="tc-results-stats mt-4 grid grid-cols-3 gap-2">
              {[
                { label: "Time", value: fmt(playerResult?.time || hud.playerTime) },
                { label: "Splashes", value: String(hud.splashes) },
                { label: "Zaps", value: String(hud.zaps) },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border-2 border-white bg-white/70 px-2 py-2 text-center">
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[var(--navy)]/40">{s.label}</div>
                  <div className="font-display text-lg font-bold leading-tight tabular-nums">{s.value}</div>
                </div>
              ))}
            </div>

            {raceSummary&&(
              <div className="tc-progress-summary mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-white bg-white/75 px-2.5 py-2">
                <div className="flex items-center gap-1.5" data-result-medal={raceSummary.medal}>
                  <span className="tc-medal-reveal"><MedalCoin medal={raceSummary.medal}/></span>
                  <div className="leading-tight">
                    <div className="font-display text-sm font-bold">{medalNames[raceSummary.medal]} medal</div>
                    <div className="text-[10px] font-extrabold text-[var(--navy)]/55">
                      {raceSummary.newMedal?"New medal!":`Best: ${medalNames[raceSummary.bestMedal]}`}
                      {raceSummary.clean?" · Clean run ✓":""}
                    </div>
                  </div>
                </div>
                <div className="text-right leading-tight">
                  <div className="text-[10px] font-extrabold text-[var(--navy)]/55" data-result-best>{bestLabel} {fmt(raceSummary.bestTime)}</div>
                  <div className="tc-split-delta-line">
                    <div className={`text-[11px] font-extrabold ${raceSummary.newBest?"text-[#258451]":"text-[var(--navy)]/75"}`} data-result-delta>{bestDelta}</div>
                    {splitResult&&splitResult.referenceTime!==null&&splitResult.compared>0&&(
                      <span className="tc-split-mini" data-split-compared={splitResult.compared}
                        title="Checkpoint splits ahead of the fastest prior completed race this session">{splitResult.ahead}/{splitResult.compared} ahead</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className={`tc-result-primary mt-4 grid gap-2 ${ghostAvailable&&!practice?"grid-cols-2":"grid-cols-1"}`}>
              <button onClick={play}
                className="tc-race-again flex w-full items-center justify-center gap-2 rounded-2xl border-b-[6px] border-[var(--coral-dark)] bg-[var(--coral)] px-3 py-3 font-display text-xl font-bold text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-1 active:border-b-2">
                <PlayIcon className="h-5 w-5" />
                Race again
                <span className="tc-enter-hint rounded-md bg-white/25 px-1.5 py-0.5 text-[10px] font-bold tracking-wider">ENTER</span>
              </button>
              {ghostAvailable&&(
                <button onClick={playGhost} title={`Race your fastest recorded session replay (${fmt(ghostTime??0)}); the visual ghost cannot collide with you.`}
                  className="tc-race-ghost rounded-2xl border-b-[6px] border-[#514091] bg-[#6e58b8] px-3 py-3 font-display text-xl font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-1 active:border-b-2">
                  Race ghost
                </button>
              )}
            </div>

            <div className="tc-result-actions mt-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => selectLevel((levelIdx + 1) % LEVELS.length)}
                className="rounded-xl border-2 border-white bg-white/70 px-3 py-2 font-display text-[13px] font-bold transition hover:bg-white"
              >
                Next: {LEVELS[(levelIdx + 1) % LEVELS.length].name.split(" ")[0]} →
              </button>
              <button
                onClick={() => selectLevel(levelIdx)}
                className="rounded-xl border-2 border-white bg-white/70 px-3 py-2 font-display text-[13px] font-bold transition hover:bg-white"
              >
                Course select
              </button>
            </div>

            {splitResult&&<SplitRecap result={splitResult} labels={route?.ticks.map(t=>t.label)??[]}/>}

            <div className="mt-4 overflow-hidden rounded-xl border-2 border-white bg-white/60">
              {results.map((r) => (
                <div
                  key={r.name}
                  className={`flex items-center gap-2 px-2.5 py-1.5 text-[12px] font-bold ${
                    r.isPlayer ? "bg-[var(--yellow)]/35" : ""
                  }`}
                >
                  <span className="w-5 text-center font-display text-[11px] text-[var(--navy)]/45">{r.place}</span>
                  <span className="h-3.5 w-3.5 rounded-full border border-white shadow-sm" style={{ background: hex(r.color) }} />
                  <span className="flex-1 truncate">
                    {r.name}
                    {r.isPlayer && <span className="ml-1 text-[9px] uppercase tracking-wider text-[var(--coral-dark)]">you</span>}
                  </span>
                  <span className="tabular-nums text-[var(--navy)]/55">{r.finished ? fmt(r.time) : "racing…"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Genuine crossing cue; never delay the real results or obscure driving. */}
      {!practice && hud.finished && hud.phase !== "finished" && (
        <div role="status" aria-live="polite" className="tc-finish-cue pointer-events-none absolute z-30">
          <div className="tc-finish-flag" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
          <div>
            <div className="font-display font-bold text-[var(--navy)]">FINISH!</div>
            <div className="tc-finish-detail font-extrabold">{ordinal(hud.playerPlace)} place · {fmt(hud.playerTime)}</div>
          </div>
          <MedalCoin medal={hud.playerPlace===1?"gold":hud.playerPlace<=3?"silver":"bronze"}/>
        </div>
      )}
      </>}
    </div>
  );
}
