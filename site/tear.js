// A picture you can tear with the pointer to see the one behind it. The paper heals by itself.
const MAX = 16, FRAG = `precision highp float;
varying vec2 uv;uniform sampler2D front,back;uniform vec2 size,look,hole;uniform vec3 rip[${MAX}];uniform float flat_;uniform float frontAr,backAr,open,wide,side;uniform vec2 backAt,fit;
float r(vec2 p){p=fract(p*vec2(.10313,.11369)+.1371);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*1.7);}
float noise(vec2 p){p+=vec2(17.137,9.371);vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);return mix(mix(r(i),r(i+vec2(1,0)),f.x),mix(r(i+vec2(0,1)),r(i+1.),f.x),f.y);}
float cloud(vec2 p){return noise(p)*.53+noise(p*2.1+4.)*.27+noise(p*4.3+9.)*.13+noise(p*8.9+2.)*.07;}
vec2 cover(vec2 q,float img,float box,vec2 at){vec2 s=box>img?vec2(1.,img/box):vec2(box/img,1.);return q*s+(1.-s)*at;}
float join(float a,float b){float k=.05,h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
void main(){float ar=size.x/size.y;vec2 p=(uv-.5)*vec2(ar,1.);
 float d=open*wide-length((p-hole)*vec2(flat_,1.))+(cloud(p*2.4+3.)-.5)*.2*open;if(wide<=0.)d=-1.;
 if(side>0.)d=join(d,p.x-(.5-side*open)*ar+(cloud(vec2(p.y*1.9,7.))-.5)*.36+p.y*.16);
 for(int i=0;i<${MAX};i++)if(rip[i].z>0.)d=join(d,rip[i].z-length(p-rip[i].xy));
 if(d<-.1){gl_FragColor=vec4(texture2D(front,cover((uv-.5)*.95+.5+look*.006,frontAr,ar,vec2(.5))).rgb,1.);return;}
 if(d<.13)d+=(cloud(p*11.)-.5)*.055+(cloud(p*38.)-.5)*.02+(noise(p*130.)-.5)*.005;
 float rim=.006+.02*cloud(p*7.+5.);
 vec2 fq=cover((uv-.5)*.95+.5+look*.006,frontAr,ar,vec2(.5));vec3 a=texture2D(front,fq).rgb;
 vec2 bq=cover((uv-.5)*.97+.5-look*.012,backAr,ar,backAt);bq=(bq-.5)*fit.x+.5+vec2(0.,fit.y);vec3 b=texture2D(back,bq).rgb*mix(.4,1.,smoothstep(0.,.07,d-.35*(p.x-p.y)*.02));
 a*=1.-.16*smoothstep(-.045,-rim,d);
 float fibre=d<.01?cloud(p*95.):0.;vec3 torn=vec3(.985,.978,.96)*(.84+.22*fibre)*(1.-.2*smoothstep(-rim*.4,0.,d));
 vec3 c=mix(a,torn,smoothstep(-rim-.0012,-rim+.0012,d));c=mix(c,b,smoothstep(-.0014,.0014,d));
 gl_FragColor=vec4(c+(r(uv*size)-.5)*.014,1.);}`;
export function tear(canvas, o) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false }); if (!gl) return null;
  const prog = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(x)); return null; } gl.attachShader(prog, x); }
  gl.linkProgram(prog); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const at = {}, u = (n) => (at[n] ??= gl.getUniformLocation(prog, n)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, rips = [], buf = new Float32Array(MAX * 3);
  let ready = 0, ar = 1, raf = 0, seen = false, begun = 0, look = [0, 0], want = [0, 0], here = null, last = null, idle = 0, lost = false;
  [[o.front, 'front'], [o.back, 'back']].forEach(([url, name], unit) => { const im = new Image(); im.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.uniform1i(u(name), unit); gl.uniform1f(u(name + 'Ar'), im.naturalWidth / im.naturalHeight); if (++ready === 2) wake(); }; im.src = url; });
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return [((e.clientX - b.left) / b.width - .5) * ar, .5 - (e.clientY - b.top) / b.height]; };
  const rip = (x, y, r, life = 3000) => { rips.push({ x, y, r, life, born: performance.now() }); if (rips.length > MAX - 1) rips.shift(); wake(); };
  canvas.addEventListener('pointermove', (e) => { const p = spot(e); here = e.pointerType === 'mouse' ? p : null; want = [p[0] / ar * 2, p[1] * 2]; idle = performance.now(); if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > .06) { rip(...p, .085 + Math.random() * .035); last = p; } });
  canvas.addEventListener('pointerdown', (e) => { idle = performance.now(); rip(...spot(e), .17, 4500); }); canvas.addEventListener('pointerleave', () => { here = null; want = [0, 0]; });
  if (o.self && !calm) setInterval(() => { if (seen && !document.hidden && performance.now() - idle > 7000) rip(...o.self(ar), .07 + Math.random() * .05, 3000); }, 9000);
  canvas.addEventListener('webglcontextlost', () => { lost = true; canvas.hidden = true; });
  function draw(now) {
    raf = 0; if (ready < 2 || lost) return; begun ||= now; const t = (now - begun) / 1000, k = Math.min(1, Math.max(0, (t - .3) / 1.5)), open = calm ? 1 : 1 - (1 - k) ** 4 + Math.sin(k * Math.PI) * .07, q = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(1.1e6 / (canvas.clientWidth * canvas.clientHeight || 1))), w = Math.round(canvas.clientWidth * q), h = Math.round(canvas.clientHeight * q); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } ar = w / h; gl.viewport(0, 0, w, h);
    look = look.map((v, i) => v + (want[i] - v) * .07); o.look?.(...look);
    buf.fill(0); let n = 0; for (let i = rips.length - 1; i >= 0; i--) { const p = rips[i], a = (now - p.born) / p.life; if (a >= 1) { rips.splice(i, 1); continue; } const f = 1 - a; buf.set([p.x, p.y, p.r * Math.min(1, a * 16) * f * f * (3 - 2 * f)], n++ * 3); } if (here) buf.set([here[0], here[1], .07], n * 3);
    const s = o.shape(ar); gl.uniform3fv(u('rip'), buf); gl.uniform2f(u('size'), w, h); gl.uniform2f(u('look'), ...look); gl.uniform1f(u('open'), open); gl.uniform2f(u('hole'), ...(s.hole || [0, 0])); gl.uniform1f(u('wide'), s.wide || 0); gl.uniform1f(u('flat_'), s.flat || .8); gl.uniform1f(u('side'), s.side || 0); gl.uniform2f(u('fit'), ...(s.fit || [1, 0])); gl.uniform2f(u('backAt'), ...(s.at || [.5, .5])); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const moving = Math.abs(want[0] - look[0]) + Math.abs(want[1] - look[1]) > .004; if (seen && (k < 1 && !calm || rips.length || moving)) raf = requestAnimationFrame(draw);
  }
  const wake = () => { if (!raf && seen) raf = requestAnimationFrame(draw); };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(canvas); addEventListener('resize', wake); return { rip };
}
