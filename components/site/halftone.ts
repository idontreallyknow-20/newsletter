// The sky, printed live. Two inks, two screens of dots, no gradients: a press
// has none. Night is ink over nearly all of the paper, and morning is the ink
// letting go of it.
import { drawStreet, type Box, type Plan } from './street'

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform sampler2D uStreet;
uniform float uCell, uLight, uSoft, uLit, uFade, uLens, uSunset;
uniform vec3 uSun; // x, y (from the top), radius
uniform vec2 uPtr;
uniform vec3 uPaper, uInk, uHot, uLamp;
uniform vec4 uWords; // where the headline is: left, top, right, bottom
uniform float uRim, uTurn; // how far round it the dots grow back; the height where it changes ink

float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float cloud(vec2 p){ return .55*noise(p)+.28*noise(p*2.1+7.)+.17*noise(p*4.3+3.); }

// Behind the headline the press holds back: fine dots while it is night there, few once it is day. It ends like a cloud, not like a box.
float calm(vec2 q){ return 1.-smoothstep(0.,uRim,length(max(max(uWords.xy-q,q-uWords.zw),0.))*(.4+1.4*cloud(q/uRim*vec2(.7,1.6)))); }

mat2 turn(float a){ return mat2(cos(a),sin(a),-sin(a),cos(a)); }

// How much blue ink the picture wants at this point.
float night(vec2 q, vec2 cell){
  float up=1.-q.y/uRes.y;
  float k=cloud(vec2(q.x/uRes.y*2.2,up*9.));
  float edge=uLight+(k-.5)*uSoft*1.1;
  float n=smoothstep(edge-uSoft,edge+uSoft,up);
  float cov=n*(.82+.13*up);
  cov-=n*smoothstep(.52,.86,k)*.2;                                   // thin cloud
  float s=hash(cell);
  cov-=n*step(.985,s)*step(.36,up)*(.2+.35*hash(cell+9.));           // stars are gaps in the ink
  float d=distance(q,uSun.xy)/uRes.y;
  cov-=uSunset*.5*exp(-pow(max(0.,d-uSun.z/uRes.y)*5.,1.4));
  float far=texture2D(uStreet,vec2(q.x/uRes.x,q.y/uRes.y)).b;
  cov=mix(cov,max(cov*.6+.42,.5),far*(.35+.65*n)*.96);
  return mix(clamp(cov,0.,.97),step(q.y,uTurn)*.94,calm(q));
}
float warm(vec2 q){
  float up=1.-q.y/uRes.y;
  float k=cloud(vec2(q.x/uRes.y*2.6+4.,up*11.));
  float band=exp(-pow((up-uLight*.62)/(.2+uSoft*.6),2.));
  float d=distance(q,uSun.xy)/uRes.y;
  float glow=.62*exp(-pow(max(0.,d-uSun.z/uRes.y)*4.2,1.2)); // thinner than the disc, or the sun is lost in its own light
  return clamp((band*(.28+.42*k)+glow)*uSunset,0.,.72)*(1.-.7*calm(q));
}
float dots(vec2 u,float cov,float aa){
  float f=.5+.25*(cos(6.28318*u.x)+cos(6.28318*u.y));
  float t=1.-cov;
  return cov<=.004?0.:smoothstep(t-aa,t+aa,f);
}
void main(){
  vec2 q=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  float cell=uCell;
  // The loupe: dots under the pointer print larger.
  float ld=distance(q,uPtr); float lens=smoothstep(1.,.0,ld/(uRes.y*.17))*uLens;
  vec2 qq=mix(q,uPtr+(q-uPtr)*.42,smoothstep(0.,.35,lens));
  float grow=mix(1.,1./.42,smoothstep(0.,.35,lens));
  float aa=1.6/cell/grow;

  mat2 A=turn(.7853); vec2 ga=A*qq/cell; vec2 ca=floor(ga)+.5;
  float cb=night(ca*A*cell,ca);
  float blue=dots(ga+.5,cb*uFade,aa);
  mat2 B=turn(.2618); vec2 gb=B*qq/cell; vec2 cc=floor(gb)+.5;
  float orange=dots(gb+.5,warm(cc*B*cell)*uFade,aa);

  vec3 col=uPaper;
  col=mix(col,uHot,orange);
  float disc=smoothstep(uSun.z+.8,uSun.z-.8,distance(q,uSun.xy));
  col=mix(col,uInk,blue);
  col=mix(col,uHot,disc);

  vec4 st=texture2D(uStreet,q/uRes);
  float pane=step(.06,st.g);
  float order=(st.g*255.-30.)/215.;
  float lit=pane*smoothstep(order-.015,order+.015,uLit);
  col=mix(col,uInk,st.r);
  col=mix(col,uLamp,lit);
  gl_FragColor=vec4(col,1.);
}`

export interface Sky { light: number; soft: number; lit: number; glow: number; sun: [number, number, number]; fade: number; lens: number; pointer: [number, number]; cell?: number; turn?: number }

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
export const INKS = { paper: '#E6E8E4', ink: '#101A38', hot: '#F0431E', lamp: '#FFCF70' }

/** Null when the browser cannot draw it. The still picture underneath is the answer then. */
export function printSky(canvas: HTMLCanvasElement, anyway = false) {
  // A computer with no graphics chip would draw this on its processor and stall the page.
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: !anyway })
  if (!gl) return null
  const chip = gl.getExtension('WEBGL_debug_renderer_info')
  const soft = !!chip && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(chip.UNMASKED_RENDERER_WEBGL)))
  if (!anyway && soft) return null
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const p = gl.createProgram()!
  gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('Sky did not compile:', gl.getProgramInfoLog(p)); return null }
  gl.useProgram(p)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const at: Record<string, WebGLUniformLocation | null> = {}
  const u = (n: string) => (at[n] ??= gl.getUniformLocation(p, n))
  gl.uniform3fv(u('uPaper'), rgb(INKS.paper)); gl.uniform3fv(u('uInk'), rgb(INKS.ink)); gl.uniform3fv(u('uHot'), rgb(INKS.hot)); gl.uniform3fv(u('uLamp'), rgb(INKS.lamp))
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  let dpr = 1, limit = 2
  const plan: Plan = { u: 1, floor: 0, houses: [], desk: [0, 0, 0, 0], quiet: [] }
  return {
    /** The street as drawn, in canvas pixels; `scale()` of them to a CSS pixel. */
    plan, scale: () => dpr,
    /** Drawn on the processor: good for one print, too slow for a moving one. */
    soft, gl,
    size(w: number, h: number, room = h * 0.32, ground = h * 0.12, quiet: Box[] = []) {
      // Two device pixels to a CSS pixel is as fine as a dot screen can show.
      dpr = Math.min(window.devicePixelRatio || 1, w * h > 1_600_000 ? 1.5 : 2, limit)
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, drawStreet(canvas.width, canvas.height, room * dpr, ground * dpr, plan, quiet.map(q => q.map(v => v * dpr) as Box)))
      gl.uniform2f(u('uRes'), canvas.width, canvas.height)
      const [x, y, a, b] = quiet[0] ?? [-1e4, -1e4, 0, 0]
      gl.uniform4f(u('uWords'), x * dpr, y * dpr, (x + a) * dpr, (y + b) * dpr); gl.uniform1f(u('uRim'), 90 * dpr)
    },
    draw(s: Sky) {
      gl.uniform1f(u('uCell'), (s.cell ?? 6.5) * dpr)
      gl.uniform1f(u('uLight'), s.light); gl.uniform1f(u('uSoft'), s.soft); gl.uniform1f(u('uLit'), s.lit); gl.uniform1f(u('uSunset'), s.glow)
      gl.uniform1f(u('uTurn'), (s.turn ?? 1e4) * dpr)
      gl.uniform1f(u('uFade'), s.fade); gl.uniform1f(u('uLens'), s.lens)
      gl.uniform3f(u('uSun'), s.sun[0] * dpr, s.sun[1] * dpr, s.sun[2] * dpr)
      gl.uniform2f(u('uPtr'), s.pointer[0] * dpr, s.pointer[1] * dpr)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    /** Coarser, for a chip that can't keep up. False when it is already as coarse as it gets. */
    ease() { if (dpr <= 1) return false; limit = 1; return true },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
