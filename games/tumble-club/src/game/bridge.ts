/** OpenGameHub v1 lifecycle notifications. Strict sandbox origin is opaque;
 * use parent's WindowProxy identity plus schema and optional MessagePort.
 * Only send fixed lifecycle text, never game saves, user data or credentials. */
export const BRIDGE_NAMESPACE = "opengamehub:bridge:v1";
export const GRAPHICS_ERROR = "Tumble Club could not initialize WebGL graphics. Enable hardware acceleration, use a WebGL 2 compatible browser, or restart the game.";
export const CONTEXT_ERROR = "Tumble Club's graphics context was interrupted. Please restart the game.";
type State = {type:"GAME_READY"} | {type:"GAME_ERROR";payload:{message:string}};
interface PortLike { postMessage(data:unknown):void; start():void; close():void; }
interface BridgeEvent { source:unknown; data:unknown; ports?: readonly PortLike[]; }
interface BridgeWindow { parent:unknown; addEventListener(type:"message",handler:(e:BridgeEvent)=>void):void; removeEventListener(type:"message",handler:(e:BridgeEvent)=>void):void; }

export class GameLifecycleBridge {
  private port:PortLike|null=null;
  private state:State|null=null;
  private onMessage=(event:BridgeEvent)=>{
    if(!this.host||event.source!==this.host.parent||event.source===this.host)return;
    const d=event.data;
    if(!d||typeof d!=="object"||Array.isArray(d))return;
    const data=d as Record<string,unknown>;
    if(data.namespace!==BRIDGE_NAMESPACE||data.type!=="BRIDGE_INIT")return;
    const port=event.ports?.[0];
    if(!port||typeof port.postMessage!=="function"||typeof port.start!=="function"||typeof port.close!=="function")return;
    this.port?.close();this.port=port;
    try{this.port.start();}catch{this.port=null;}
    // Load can finish (including graphics failure) before the host sends
    // BRIDGE_INIT. Replay its latest lifecycle state to the authentic port.
    if(this.state)this.send(this.state);
  };
  private host:BridgeWindow|null;
  constructor(host:BridgeWindow|null){
    this.host=host;
    this.host?.addEventListener("message",this.onMessage);
  }
  private send(state:State){
    if(!this.host)return;
    const msg={namespace:BRIDGE_NAMESPACE,...state};
    if(this.port){
      try{this.port.postMessage(msg);return;}catch{this.port.close();this.port=null;}
    }
    const parent=this.host.parent as {postMessage?:(data:unknown,targetOrigin:string)=>void}|null;
    if(parent&&parent!==this.host&&typeof parent.postMessage==="function"){
      // The destination may itself be opaque. The hub validates event.source;
      // the only outbound values are bounded static lifecycle messages.
      try{parent.postMessage(msg,"*");}catch{/* standalone iframe context unavailable */}
    }
  }
  ready(){if(this.state)return;this.state={type:"GAME_READY"};this.send(this.state);}
  error(contextLost=false){
    if(this.state?.type==="GAME_ERROR")return;
    this.state={type:"GAME_ERROR",payload:{message:contextLost?CONTEXT_ERROR:GRAPHICS_ERROR}};
    this.send(this.state);
  }
  dispose(){this.host?.removeEventListener("message",this.onMessage);this.port?.close();this.port=null;}
}
export const gameBridge=new GameLifecycleBridge(typeof window!=="undefined"?window as unknown as BridgeWindow:null);
