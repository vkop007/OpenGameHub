import type { BootView } from "@/game/bootLifecycle";

/** Same noninteractive system-font panel as the static pre-module shell.
 * No fake percentage or control appears until actual Game READY. */
export function BootPanel({state}:{state:BootView}){
  const failed=state.phase==="error";
  return (
    <main className="tc-boot-frame" data-boot-state={failed?"error":"loading"} aria-label="Tumble Club">
      <div className="tc-boot-card" role={failed?"alert":"status"} aria-live={failed?"assertive":"polite"} aria-atomic="true">
        <div className="tc-boot-icon" aria-hidden="true"><i/><i/><i/></div>
        <h1>{failed?(state.contextLost?"Graphics interrupted":"Tumble Club couldn't start"):"Preparing Tumble Club"}</h1>
        <p>{failed?(state.contextLost?"Please restart Tumble Club.":"Enable hardware acceleration, use a recent WebGL 2 compatible browser, or restart the game."):"Loading the course and graphics…"}</p>
      </div>
    </main>
  );
}
