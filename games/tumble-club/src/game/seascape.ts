import * as THREE from "three";
import type { LevelStyle, Theme } from "./levels";

/** Procedural art, generated locally. No environment texture or remote dependency. */
const WORLD_POSITION = 'varying vec3 tcSeaWorld;\n';
function worldPositionShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = WORLD_POSITION + shader.vertexShader.replace(
    '#include <worldpos_vertex>',
    '#include <worldpos_vertex>\n tcSeaWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
  );
  shader.fragmentShader = WORLD_POSITION + shader.fragmentShader;
}

export const lavaField = (size = 256, cells = 9) => {
  // Periodic, jittered Voronoi crust, with two-frequency domain warping.
  // Four channels: heat, coarse mineral variation, fine porous variation, alpha.
  const points = new Float32Array(cells * cells * 2);
  let seed = 78129;
  const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  for (let i = 0; i < points.length; i++) points[i] = .18 + random() * .64;
  const data = new Uint8Array(size * size * 4);
  const mod = (v: number) => ((v % cells) + cells) % cells;
  const tau = Math.PI * 2;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size;
    const x = u * cells + .25 * Math.sin(tau * (v * 3 + u * 2)) + .12 * Math.sin(tau * (v * 6 - u * 5));
    const y = v * cells + .27 * Math.sin(tau * (u * 3 - v * 2)) + .13 * Math.cos(tau * (u * 6 + v * 4));
    const cx = Math.floor(x), cy = Math.floor(y);
    let a = 100, b = 100, mineral = .5;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const ix = cx + ox, iy = cy + oy, k = (mod(iy) * cells + mod(ix)) * 2;
      const dx = ix + points[k] - x, dy = iy + points[k + 1] - y;
      const d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; mineral = points[k]; }
      else if (d < b) b = d;
    }
    const edge = Math.sqrt(b) - Math.sqrt(a);
    const variation = .06 + .025 * Math.sin(tau*(u*4 + v*3)) + .018 * Math.cos(tau*(u*7 - v*5));
    const heat = Math.exp(-Math.pow(edge / variation, 1.5)) * (.7 + .3 * Math.sin(tau * (u * 2 + v * 3)) ** 2);
    const grain = .5 + .24 * Math.sin(tau*(u*26 + v*19)) * Math.cos(tau*(u*31 - v*22)) + .16 * Math.sin(tau*(u*7 - v*9));
    const k = (j * size + i) * 4;
    data[k] = Math.round(255 * heat); data[k+1] = Math.round(mineral * 255);
    data[k+2] = Math.round(255 * grain); data[k+3] = 255;
  }
  return data;
};

export class Seascape {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshPhysicalMaterial>;
  readonly coastMaterial: THREE.ShaderMaterial;
  private readonly ocean: THREE.MeshPhysicalMaterial;
  private readonly lava: THREE.MeshPhysicalMaterial;
  private readonly time = { value: 0 };
  private readonly deep = { value: new THREE.Color(0x076b8e) };
  private readonly shallow = { value: new THREE.Color(0x30c7bd) };
  private readonly frost = { value: 0 };
  private readonly detail = { value: 1 };
  private readonly field: THREE.DataTexture;

  constructor() {
    // Single opaque surface: no reflection render target, second blended ocean,
    // or translucent double-lighting. Keep Three's actual PBR sky IBL, fog,
    // shadow and tone mapping; change only the diffuse, normal and roughness terms.
    this.ocean = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: .19, metalness: 0, ior: 1.333,
      specularIntensity: .78, envMapIntensity: .43,
    });
    this.ocean.name = "Filtered ocean · single dielectric";
    this.ocean.customProgramCacheKey = () => 'tc-ocean-v3-filtered-lagoon';
    this.ocean.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { tcSeaTime: this.time, tcSeaDeep: this.deep, tcSeaShallow: this.shallow, tcSeaFrost: this.frost, tcSeaDetail: this.detail });
      worldPositionShader(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float tcSeaTime, tcSeaFrost, tcSeaDetail;
        uniform vec3 tcSeaDeep, tcSeaShallow;
        // Analytic height derivatives, filtered at pixel footprint. Each wave
        // has independent direction, wavelength, phase and propagation speed.
        float tcWave(vec2 p, vec2 dir, float k, float a, float speed, float warp, inout vec2 slope) {
          float phase = dot(p, dir) * k + tcSeaTime * speed + warp;
          float coverage = 1.0 - smoothstep(.65, 2.3, fwidth(phase));
          float w = sin(phase) * coverage;
          slope += dir * cos(phase) * (k * a * coverage);
          return w * a;
        }`
      ).replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 seaP = tcSeaWorld.xz;
        float broad = .5 + .5 * sin(seaP.x*.082 + sin(seaP.y*.044) * 1.6) * cos(seaP.y*.076 - seaP.x*.021);
        float lagoon = 1.0 - smoothstep(12.0, 76.0, abs(seaP.x));
        vec2 seaSlope = vec2(0.0);
        float seaWarp = sin(dot(seaP, vec2(.071,.037)) + tcSeaTime*.12) * 1.3;
        float seaHeight = tcWave(seaP, vec2(.809,.588), .39, .115, -.64, seaWarp, seaSlope);
        seaHeight += tcWave(seaP, vec2(-.588,.809), .72, .084, .92, seaWarp*.8, seaSlope);
        if(tcSeaDetail > .5) {
          seaHeight += tcWave(seaP, vec2(.669,-.743), 1.42, .024, -1.25, -seaWarp, seaSlope);
          seaHeight += tcWave(seaP, vec2(.973,.231), 2.8, .013, -1.8, seaWarp*1.6, seaSlope);
        }
        // Soft shoal colors near the obstacle park; depths run into blue.
        diffuseColor.rgb = mix(tcSeaDeep, tcSeaShallow, .16 + lagoon * .60 + broad*.19);
        diffuseColor.rgb *= .93 + seaHeight*.29 + broad*.12;
        // Subtle, broken crest glints, not a second translucent sheet.
        float crest = smoothstep(.15,.24, seaHeight) * smoothstep(.44,.8,broad);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.30,.72,.74),vec3(.63,.80,.85),tcSeaFrost), crest*.13);
        `
      ).replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + broad*.06 + length(fwidth(seaP))*.016, .12, .43);'
      ).replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float waveScale = mix(.92,.57,tcSeaFrost);
        normal = normalize(mat3(viewMatrix) * normalize(vec3(-seaSlope.x*waveScale,1.0,-seaSlope.y*waveScale)));
        `
      );
    };

    this.field = new THREE.DataTexture(lavaField(512), 512, 512, THREE.RGBAFormat);
    this.field.wrapS = this.field.wrapT = THREE.RepeatWrapping;
    this.field.magFilter = THREE.LinearFilter;
    this.field.minFilter = THREE.LinearMipmapLinearFilter;
    this.field.generateMipmaps = true;
    this.field.anisotropy = 4;
    this.field.needsUpdate = true;
    this.lava = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .86, metalness: .08, envMapIntensity: .42 });
    this.lava.name = "Magma · animated mineral crust and emission";
    this.lava.customProgramCacheKey = () => 'tc-magma-v2-crust';
    this.lava.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { tcSeaTime: this.time, tcLavaField: { value: this.field }, tcSeaDetail: this.detail });
      worldPositionShader(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\n uniform float tcSeaTime, tcSeaDetail; uniform sampler2D tcLavaField;'
      ).replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 lavaP = tcSeaWorld.xz;
        float warp = sin(dot(lavaP,vec2(.035,.041))) * .07;
        vec2 uvA = lavaP*.038 + vec2(warp, -warp) + vec2(tcSeaTime*.005,tcSeaTime*.003);
        vec3 crustA = texture2D(tcLavaField, uvA).rgb;
        vec3 crustB = vec3(0.0,crustA.g,crustA.b);
        if(tcSeaDetail > .5) crustB = texture2D(tcLavaField, mat2(.80,-.6,.6,.8)*lavaP*.069 + vec2(.27,.49)).rgb;
        float heat = crustA.r * (.78 + crustB.g*.28);
        heat = max(heat,crustB.r*.16*crustA.b);
        float mineral = crustA.g*.65 + crustB.b*.35;
        float crust = smoothstep(.12,.48,heat);
        vec3 stone = mix(vec3(.018,.008,.009),vec3(.086,.037,.025),mineral);
        diffuseColor.rgb = mix(stone,vec3(.50,.055,.004),crust);
        `
      ).replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor = mix(.88,.62,smoothstep(.15,.85,heat));'
      ).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float pulse = .88 + .12 * sin(tcSeaTime*1.2 + lavaP.x*.14 + lavaP.y*.18);
        vec3 lavaGlow = mix(vec3(.55,.018,.001),vec3(3.5,.38,.012),smoothstep(.16,.65,heat));
        lavaGlow = mix(lavaGlow,vec3(4.2,1.65,.16),smoothstep(.76,.98,heat));
        totalEmissiveRadiance += lavaGlow * pow(heat,1.45) * pulse;
        `
      );
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), this.ocean);
    this.mesh.name = "Sea surface";
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.receiveShadow = true;

    // Small transparent bands near islands only, not another full-size
    // blended ocean. The underlying sand and lighting remain visible.
    this.coastMaterial = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tcSeaTime: this.time },
      fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 coastUV;
        #include <fog_pars_vertex>
        void main(){
          coastUV = uv;
          vec4 mvPosition = modelViewMatrix * vec4(position,1.);
          gl_Position = projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float tcSeaTime;
        varying vec2 coastUV;
        #include <fog_pars_fragment>
        void main(){
          float around = coastUV.x*6.2831853;
          float ripples = sin(around*17. + tcSeaTime*1.3)*.055+cos(around*31.-tcSeaTime*.7)*.035;
          float phase = coastUV.y + ripples;
          float line = (1.-smoothstep(.045,.105,abs(phase-.35-sin(tcSeaTime*.8+around*6.)*.12)));
          float wash = sin(3.14159*clamp(coastUV.y,0.,1.))*.13;
          float mask = smoothstep(.08,.3,coastUV.y)*(1.-smoothstep(.65,.99,coastUV.y));
          gl_FragColor=vec4(vec3(.69,.91,.88),(line*.62+wash)*mask);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }

  apply(theme: Theme, style: LevelStyle, env: THREE.Texture) {
    this.frost.value = style === "frost" ? 1 : 0;
    this.deep.value.setHex(theme.waterDeep);
    this.shallow.value.setHex(theme.waterColor);
    this.ocean.roughness = style === "frost" ? .28 : .21;
    this.ocean.envMapIntensity = style === "frost" ? .53 : .41;
    this.ocean.envMap = env;
    this.lava.envMap = env;
    this.mesh.material = style === "forge" ? this.lava : this.ocean;
    this.mesh.material.needsUpdate = true;
  }
  update(t: number) { this.time.value = t % 10000; }
  /** Sustained low-quality tiers reduce fine waves/texture work, not physics.
   * A uniform branch preserves the compiled WebGL program on recovery. */
  setQuality(tier: number) { this.detail.value = tier >= 2 ? 0 : 1; }
  /** Ring's radial UV is independent of its nonuniform coastline. */
  coast(radius: number, seed: number) {
    const segments = 80;
    const pos: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let i=0; i<=segments; i++) {
      const a=i/segments*Math.PI*2;
      const wobble=.012*Math.sin(a*6+seed)+.01*Math.cos(a*11-seed);
      for(let j=0;j<2;j++){
        const r=radius*(.972+wobble+j*.091);
        pos.push(Math.cos(a)*r, .035, Math.sin(a)*r*.82);
        uv.push(i/segments,j);
      }
      if(i<segments) ix.push(i*2,i*2+1,i*2+2,i*2+2,i*2+1,i*2+3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(ix); g.computeVertexNormals(); g.userData.own = true;
    const mesh = new THREE.Mesh(g,this.coastMaterial);
    mesh.renderOrder = 1;
    return mesh;
  }
  dispose() {
    this.mesh.geometry.dispose(); this.ocean.dispose(); this.lava.dispose();
    this.field.dispose(); this.coastMaterial.dispose();
  }
}
