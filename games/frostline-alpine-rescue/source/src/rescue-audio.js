/** Original non-musical synthesized vehicle/environment effects. Standard
 * Web Audio nodes, no recordings/music, network, worklet or new permissions. */
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const UPSHIFT=[7.3,13.5,20.5,26],DOWNSHIFT=[0,5.5,10.9,17.5,22.8],RATIOS=[425,265,178,130,105];
export function createPowertrainDynamics(){
 let gear=1,rpm=850,shift=0,initialized=false;
 function update(dt,state={}){
  dt=clamp(Number.isFinite(dt)?dt:0,0,.25);const speed=Math.abs(Number.isFinite(state.speed)?state.speed:0),throttle=clamp(state.throttle||0,0,1),brake=clamp(state.brake||0,0,1);
  const reverse=state.speed<-.8;const previous=gear;
  if(reverse)gear=-1;else if(gear<1)gear=1;
  if(!reverse){if(gear<5&&speed>UPSHIFT[gear-1]+(1-throttle)*.8)gear++;else if(gear>1&&speed<DOWNSHIFT[gear-1])gear--;}
  if(gear!==previous&&initialized)shift=.24;initialized=true;shift=Math.max(0,shift-dt);
  const ratio=gear<0?410:RATIOS[gear-1],target=clamp(810+speed*ratio+throttle*(420+150*(1-speed/30))-(brake*180),780,4550);
  rpm=damp(rpm,target,shift>0?13:6,dt);
  const load=clamp(.18+throttle*.76+speed*.007,0,1),velocity=clamp(speed/29,0,1.05),snow=clamp(state.offRoad?1:state.snow||0,0,1),slip=clamp(Math.abs(state.slip||0)/6,0,1),whiteout=state.profile==='whiteout';
  return {gear,rpm,firingHz:rpm/30,shift,engineLevel:(.032+.055*load+.020*velocity)*(shift>0?.55:1),engineCutoff:180+rpm*.19+load*260,turboLevel:throttle*.012*clamp((rpm-1300)/2800,0,1),turboHz:250+rpm*.16,
    roadLevel:velocity*(.010+.032*velocity)*(1-.62*snow),roadHz:640+velocity*1050,
    snowLevel:velocity*snow*(.026+.025*load),snowRate:.62+velocity*1.15,iceLevel:velocity*(state.hazard ? .008 : 0)+slip*.034+brake*clamp(slip+.06,0,1)*.019,iceHz:1100+slip*1300,
    windLevel:(whiteout?.030:.011)+velocity*(whiteout?.038:.025),windHz:(whiteout?750:480)+velocity*620};
 }
 return {update,stats:()=>({gear,rpm,shift})};
}
function seeded(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
/** Deterministic loop PCM: low-pitched filtered noise and snow grains, with
 * cyclic crossfade at boundaries to avoid obvious audio-loop clicks. */
export function generateVehicleNoise(sampleRate=48000,seconds=3,kind='wind',seed=721){
 const n=Math.max(512,Math.floor(sampleRate*seconds)),a=new Float32Array(n),rng=seeded(seed),rnd=()=>rng()*2-1;let brown=0,grain=0,grainRemain=0,grainLength=0,last=0;
 for(let i=0;i<n;i++){
  const w=rnd();brown=(brown+w*.065)/1.065;
  if(kind==='snow'){
    if(grainRemain<=0&&rng()<.013){grainLength=Math.round(sampleRate*(.006+.032*rng()));grainRemain=grainLength;grain=.28+.72*rng();}
    const env=grainRemain>0?Math.sin(Math.PI*(1-grainRemain/grainLength))*grain:0;grainRemain=Math.max(0,grainRemain-1);
    const crack=w*.57+brown*.57;last=last*.40+crack*.60;a[i]=clamp(last*(.16+.85*env),-1,1);
  }else if(kind==='road')a[i]=clamp(w*.24+brown*.67,-1,1);
  else if(kind==='ice')a[i]=clamp(w*.44+brown*.14,-1,1);
  else a[i]=clamp(w*.09+brown*2.1,-1,1);
 }
 const fade=Math.min(Math.floor(sampleRate*.065),Math.floor(n/6));
 // Blend both ends toward the very same seam, keeping continuity without
 // adding an unrelated transient or a distinguishable repetitive click.
 for(let i=0;i<fade;i++){const t=i/Math.max(1,fade-1),w=.5-.5*Math.cos(Math.PI*t),j=n-1-i,avg=(a[i]+a[j])*.5;a[i]=avg*(1-w)+a[i]*w;a[j]=avg*(1-w)+a[j]*w;}
 return a;
}
function noiseNode(ctx,kind,seed,bus,type,frequency,Q=.6){
 const pcm=generateVehicleNoise(ctx.sampleRate,3,kind,seed),buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);buffer.getChannelData(0).set(pcm);
 const node=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();node.buffer=buffer;node.loop=true;filter.type=type;filter.frequency.value=frequency;filter.Q.value=Q;gain.gain.value=0;node.connect(filter).connect(gain).connect(bus);node.start();return {node,filter,gain};
}
export function createRescueAudio(ctx){
 const master=ctx.createGain(),motion=ctx.createGain(),effects=ctx.createGain();master.gain.value=0;motion.gain.value=0;effects.gain.value=.7;motion.connect(master);effects.connect(master);master.connect(ctx.destination);
 const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-16;compressor.knee.value=20;compressor.ratio.value=3.5;compressor.attack.value=.012;compressor.release.value=.14;const engineFilter=ctx.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=350;engineFilter.Q.value=.72;const engineGain=ctx.createGain();engineGain.gain.value=0;engineFilter.connect(engineGain).connect(compressor).connect(motion);
 const engine=ctx.createOscillator(),sub=ctx.createOscillator(),subGain=ctx.createGain(),turbo=ctx.createOscillator(),turboGain=ctx.createGain();
 // A diesel-like firing harmonic bank with rounded harmonic falloff, not a
 // single synthetic sawtooth. Engine pitch follows virtual gear RPM only.
 const real=new Float32Array(10),imag=new Float32Array([0,1,.54,.35,.24,.15,.10,.072,.045,.025]);engine.setPeriodicWave(ctx.createPeriodicWave(real,imag));engine.frequency.value=28;engine.connect(engineFilter);sub.type='sine';sub.frequency.value=14;subGain.gain.value=.28;sub.connect(subGain).connect(engineFilter);turbo.type='sine';turbo.frequency.value=350;turboGain.gain.value=0;turbo.connect(turboGain).connect(motion);engine.start();sub.start();turbo.start();
 const road=noiseNode(ctx,'road',1801,motion,'bandpass',1100,.48),snow=noiseNode(ctx,'snow',2203,motion,'lowpass',1700,.52),ice=noiseNode(ctx,'ice',4481,motion,'bandpass',1550,.65),wind=noiseNode(ctx,'wind',7901,motion,'lowpass',650,.57);
 const dynamics=createPowertrainDynamics();let last=ctx.currentTime,enabled=true,previousHold=false,playing=false,disposed=false,cues=0;
 const clampFrequency=(v)=>Math.min(ctx.sampleRate*.42,Math.max(20,v));const target=(param,value,time=.10)=>param.setTargetAtTime(value,ctx.currentTime,time);
 function cue(kind){
  if(disposed||!enabled||ctx.state!=='running')return;
  const params={relay:[760,540,.14,.10],transfer:[520,410,.10,.065],crew:[500,670,.16,.085],cargo:[430,580,.16,.085],hazard:[390,320,.20,.085],recover:[420,220,.19,.085],deliver:[640,820,.22,.095],fail:[260,170,.23,.07],impact:[110,47,.18,.15]};
  const p=params[kind];if(!p)return;try{
    const now=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type=kind==='impact'?'triangle':'sine';o.frequency.setValueAtTime(p[0],now);o.frequency.exponentialRampToValueAtTime(p[1],now+p[2]*.82);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(p[3],now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+p[2]);o.connect(g).connect(effects);o.start(now);o.stop(now+p[2]+.035);o.onended=()=>{o.disconnect();g.disconnect();};cues++;
  }catch{};
 }
 function update(state={}){
  if(disposed)return;const now=ctx.currentTime,dt=clamp(now-last,.012,.25);last=now;enabled=state.enabled!==false;playing=!!state.playing;const d=dynamics.update(dt,state);
  target(master.gain,enabled ? .82 : 0,.075);target(motion.gain,playing&&enabled?1:0,.10);
  target(engine.frequency,clampFrequency(d.firingHz),.085);target(sub.frequency,clampFrequency(d.firingHz*.50),.10);target(engineGain.gain,d.engineLevel,.08);target(engineFilter.frequency,clampFrequency(d.engineCutoff),.10);
  target(turbo.frequency,clampFrequency(d.turboHz),.14);target(turboGain.gain,d.turboLevel,.14);
  target(road.gain.gain,d.roadLevel,.12);target(road.filter.frequency,clampFrequency(d.roadHz),.16);target(snow.gain.gain,d.snowLevel,.09);target(snow.node.playbackRate,d.snowRate,.12);target(ice.gain.gain,d.iceLevel,.09);target(ice.filter.frequency,clampFrequency(d.iceHz),.10);target(wind.gain.gain,d.windLevel,.15);target(wind.filter.frequency,clampFrequency(d.windHz),.21);
  const hold=playing&&(state.hold||0)>1e-6;if(hold&&!previousHold)cue('transfer');previousHold=hold;
 }
 function dispose(){if(disposed)return;disposed=true;for(const o of [engine,sub,turbo,road.node,snow.node,ice.node,wind.node]){try{o.stop();}catch{}o.disconnect();}master.disconnect();}
 return {ctx,update,cue,dispose,stats:()=>({...dynamics.stats(),enabled,playing,cues,state:ctx.state,continuousSources:7})};
}
