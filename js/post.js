// Finishing pass: contact shadows (ambient occlusion from depth), glow, and a warm, saturated grade.
import * as THREE from 'three';
import { L, SUN } from './coast.js';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const VS = 'varying vec2 uv0; void main(){ uv0 = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }';
const mat = (u, f) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: 'varying vec2 uv0;\n' + f, depthTest: false, depthWrite: false, toneMapped: false });
export class Post {
  constructor(renderer, scene, cam, lite) {
    Object.assign(this, { r: renderer, scene, cam, lite }); this.sc = new THREE.Scene(); this.q = new THREE.Mesh(tri, null); this.q.frustumCulled = false; this.sc.add(this.q); this.oc = new THREE.Camera();
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.ao = rt({ type: THREE.UnsignedByteType }); this.ao2 = rt({ type: THREE.UnsignedByteType });
    this.bl = [2, 4, 8, 16, 32].map(k => ({ k, a: rt(), b: rt() })); const V2 = () => new THREE.Vector2();
    this.mAO = mat({ d: null, P: new THREE.Matrix4(), I: new THREE.Matrix4(), px: V2() }, `uniform sampler2D d; uniform mat4 P, I; uniform vec2 px;
      vec3 vp(vec2 u){ float z = texture2D(d, u).x; vec4 p = I * vec4(vec3(u, z)*2.-1., 1.); return p.xyz/p.w; }
      void main(){ vec3 p = vp(uv0); if (-p.z > 90.) { gl_FragColor = vec4(1.); return; }
        vec3 l = p-vp(uv0-vec2(px.x,0.)), r = vp(uv0+vec2(px.x,0.))-p, b = p-vp(uv0-vec2(0.,px.y)), t = vp(uv0+vec2(0.,px.y))-p;
        vec3 n = normalize(cross(abs(l.z)<abs(r.z)?l:r, abs(b.z)<abs(t.z)?b:t));
        float R = .10 + .035*min(-p.z, 14.), ph = 6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))), o = 0.;
        const int K = ${lite ? 8 : 16};
        for (int i=0;i<K;i++){ float f = (float(i)+.5)/float(K), a = ph+f*6.2832*${lite ? '3.' : '5.'}; vec3 s = p+n*.02*R; float rr = R*(.12+.88*f*f)*(i%3==0?2.6:1.); vec4 c = P*vec4(p+vec3(cos(a),sin(a),0.)*rr, 1.);
          vec3 q = vp(c.xy/c.w*.5+.5)-s; float L = length(q); o += max(0., dot(q/L, n)-.10)*smoothstep(1., .25, L/(rr*2.2)); }
        o = clamp(1.-o/float(K)*2.7, 0., 1.); gl_FragColor = vec4(o, clamp(-p.z/90., 0., 1.), 0., 1.); }`);
    this.mBl = mat({ t: null, dir: V2() }, `uniform sampler2D t; uniform vec2 dir; void main(){ vec2 c = texture2D(t, uv0).xy; float s = c.x*.2, w = .2; for(int i=-4;i<=4;i++){ if(i==0) continue; vec2 q = texture2D(t, uv0+dir*float(i)).xy; float k = exp(-float(i*i)*.09)*step(abs(q.y-c.y)*90., .10+c.y*4.)*.2; s += q.x*k; w += k; } gl_FragColor = vec4(s/w, c.y, 0., 1.); }`);
    this.mDn = mat({ t: null, px: V2(), first: 0 }, `uniform sampler2D t; uniform vec2 px; uniform float first; vec3 g(vec2 o){ vec3 c = min(texture2D(t, uv0+o*px).rgb, vec3(6.)); if(first>.5){ float m = max(c.r,max(c.g,c.b)); c *= smoothstep(.95, 1.9, m); } return c; } void main(){ gl_FragColor = vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25, 1.); }`);
    this.mUp = mat({ t: null, u: null, px: V2() }, `uniform sampler2D t, u; uniform vec2 px; void main(){ vec3 s = texture2D(u, uv0).rgb*4.; for(int i=0;i<4;i++){ vec2 o = vec2(i<2?-1.:1., i%2==0?-1.:1.); s += texture2D(u, uv0+o*px).rgb*2.; s += texture2D(u, uv0+(i<2?vec2(i==0?-1.4:1.4,0.):vec2(0.,i==2?-1.4:1.4))*px).rgb; } gl_FragColor = vec4(texture2D(t, uv0).rgb + s/16., 1.); }`);
    // light shafts: walk each view ray through the sun's shadow map
    this.mRay = mat({ d: null, S: null, I: new THREE.Matrix4(), W: new THREE.Matrix4(), M: new THREE.Matrix4(), E: new THREE.Vector3(), sun: SUN }, `#include <packing>
      uniform sampler2D d, S; uniform mat4 I, W, M; uniform vec3 E, sun;
      void main(){ float z = texture2D(d, uv0).x; vec4 q = I * vec4(vec3(uv0, z)*2.-1., 1.); vec3 p = (W * vec4(q.xyz/q.w, 1.)).xyz, r = p-E; float T = length(r); r /= T; float far = min(T, 46.); const int K = ${lite ? 14 : 34};
        float j = fract(52.9829*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))), s = 0.;
        for (int i=0;i<K;i++){ float f = (float(i)+j)/float(K); f = f*(.35+.65*f); vec3 w = E+r*far*f; vec3 c = (M * vec4(w, 1.)).xyz; float lit = (c.x<0.||c.x>1.||c.y<0.||c.y>1.) ? 1. : step(c.z-.0008, unpackRGBAToDepth(texture2D(S, c.xy))); s += lit*(.35+1.3*f)*exp(-max(w.y-1., 0.)*.10); }
        float ph = .25+1.5*pow(max(dot(r, sun), 0.), 5.)+.25*max(dot(r, sun), 0.); gl_FragColor = vec4(clamp(s/float(K)*far/46.*ph, 0., 1.), clamp(-q.z/q.w/90., 0., 1.), 0., 1.); }`);
    // motion blur: where each point was one frame ago gives its streak; the rider travels with the camera, so the rider stays sharp
    this.mMB = mat({ t: null, d: null, IVP: new THREE.Matrix4(), PV: new THREE.Matrix4(), F: new THREE.Vector4(), D: new THREE.Vector4(), O: [0, 1, 2, 3].map(() => new THREE.Vector4()), amt: 0 }, `uniform sampler2D t, d; uniform mat4 IVP, PV; uniform vec4 F, D, O[4]; uniform float amt;
      vec3 wp(vec2 u){ vec4 q = IVP * vec4(vec3(u, texture2D(d, u).x)*2.-1., 1.); return q.xyz/q.w; }
      float rider(vec3 w){ vec3 e = w-F.xyz; float up = e.y-dot(e.xz, D.xy), k = step(length(e.xz), F.w)*step(.05, up)*step(up, D.z); for (int i=0;i<4;i++){ vec3 o = w-O[i].xyz; k = max(k, step(length(o.xz), O[i].w)*step(.06, o.y)*step(o.y, 2.4)); } return k; }
      void main(){ vec3 c0 = texture2D(t, uv0).rgb, w = wp(uv0); if (amt < .01 || rider(w) > .5) { gl_FragColor = vec4(c0, 1.); return; }
        vec4 p = PV * vec4(w, 1.); vec2 v = (uv0-(p.xy/p.w*.5+.5))*amt; if (p.w < .01) v = (uv0-.5)*.05; float l = length(v); v *= min(1., .055/max(l, 1e-5)); if (l < .0008) { gl_FragColor = vec4(c0, 1.); return; }
        float j = fract(52.9829*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))))-.5, W = 1.; vec3 s = min(c0, vec3(12.)); const int K = ${lite ? 7 : 14};
        for (int i=0;i<K;i++){ vec2 u = uv0+v*((float(i)+.5+j)/float(K)-.5); if (u.x<0.||u.x>1.||u.y<0.||u.y>1.) continue; float m = 1.-rider(wp(u)); s += min(texture2D(t, u).rgb, vec3(12.))*m; W += m; }
        gl_FragColor = vec4(s/W, 1.); }`);
    this.mb = rt(); this.prev = new THREE.Matrix4(); this.pp = new THREE.Vector3(1e9, 0, 0); this.focus = new THREE.Vector3(); this.gx = this.gz = this.up = 0; this.others = []; this.sdt = 1 / 60; this.blur = 1;
    this.mOut = mat({ t: null, a: null, b: null, g: null, d: null, sunP: new THREE.Vector3(), asp: 1, k: 0, flare: 1, px: V2(), ray: 1 }, `uniform sampler2D t, a, b, g, d; uniform float k, ray, asp, flare; uniform vec2 px; uniform vec3 sunP;
      const vec3 Y = vec3(.2126,.7152,.0722);
      vec3 at(vec2 o){ return min(texture2D(t, uv0+o*px).rgb, vec3(30.)); }
      vec3 paint(){                                                    // four-way brush filter: each pixel takes the calmest neighbourhood, so detail settles into strokes
        vec3 best = at(vec2(0.)); float bv = 1e9; vec3 raw = best;
        for (int q=0;q<4;q++){ vec2 d = vec2(q%2==0?-1.:1., q<2?-1.:1.); vec3 m = vec3(0.), s = vec3(0.); for (int i=0;i<3;i++) for (int j=0;j<3;j++){ vec3 c = at(d*vec2(float(i), float(j))*PR); c = c/(1.+c); m += c; s += c*c; } m /= 9.; s = abs(s/9.-m*m); float v = s.r+s.g+s.b; if (v < bv) { bv = v; best = m/(1.-min(m, vec3(.985))); } }
        return mix(raw, best, .62); }
      vec3 curve(vec3 x, float e){ x *= e; float l = dot(x, Y); x *= pow(max(l, 1e-4)/.30, .16); float p = max(x.r, max(x.g, x.b)); if (p < .66) return x; float d = .34, q = 1.-d*d/(p+d-.66); x *= q/p; return mix(vec3(q), x, 1./(.16*(p-q)+1.)); }
      void main(){ vec3 c = clamp(paint(), 0., 40.); float o = texture2D(a, uv0).x, lum = dot(c, Y);
        o = mix(o, 1., smoothstep(.9, 2.2, lum)*.6); c *= mix(mix(vec3(.46,.34,.46), vec3(.34,.28,.52), k), vec3(1.), o);
        float gr = texture2D(g, uv0).x*ray*(1.-k); c = c*(1.-.18*gr)+vec3(1.,.70,.40)*gr*.62;
        c += texture2D(b, uv0).rgb*mix(vec3(.060,.052,.046), vec3(.095,.085,.10), k);
        if (sunP.z > 0.) { float vis = 0.; for (int i=0;i<9;i++){ vec2 u = sunP.xy+vec2(cos(float(i)*2.4), sin(float(i)*2.4)*asp)*.0035*float(i)/2.; vis += step(.99993, texture2D(d, clamp(u, .001, .999)).x); } vis = smoothstep(0., 6., vis)*sunP.z;
          vec2 q = (uv0-sunP.xy)*vec2(asp, 1.); float R = length(q), an = atan(q.y, q.x), st = pow(abs(cos(an*3.+.35)), 60.)+.5*pow(abs(cos(an*5.+1.2)), 90.); c += vis*flare*(vec3(1.,.74,.42)*(.012/(R*R*9.+.012))*.95+vec3(1.,.82,.55)*st*exp(-R*8.5)*.55+vec3(1.,.55,.25)*exp(-R*2.6)*.20); }
        c = curve(c, mix(1.0, 1.25, k)); float l = dot(c, Y); c = max(mix(vec3(l), c, mix(1.14, 1.22, k)), 0.);
        c = mix(c, c*mix(vec3(.93,.92,1.14), vec3(.84,.90,1.22), k), (1.-smoothstep(0., .34, l))*.75)+mix(vec3(.004,.002,.010), vec3(.004,.004,.020), k)*(1.-smoothstep(0., .1, l)); c = mix(c, c*mix(vec3(1.03,1.,.95), vec3(1.05,1.,.94), k), smoothstep(.32, .85, l));
        vec2 v = uv0-.5; c *= 1.-dot(v,v)*.34; gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)-.5)/255.; }`.replaceAll('PR', lite ? '.8' : '1.0'));
    this.ray = rt({ type: THREE.HalfFloatType }); this.ray2 = rt({ type: THREE.HalfFloatType });
  }
  before(cam, dt) { cam.updateMatrixWorld(); this.prev.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.pp.setFromMatrixPosition(cam.matrixWorld); this.sdt = dt; }
  size(w, h) { this.main.setSize(w, h); this.mb.setSize(w, h); const a = this.lite ? 2 : 1.5; for (const t of [this.ao, this.ao2]) t.setSize(Math.ceil(w / a), Math.ceil(h / a)); for (const t of [this.ray, this.ray2]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); for (const l of this.bl) for (const t of [l.a, l.b]) t.setSize(Math.max(2, w / l.k | 0), Math.max(2, h / l.k | 0)); this.w = w; this.h = h; }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.oc); }
  render() {
    const r = this.r, u = m => m.uniforms; const s = r.getDrawingBufferSize(new THREE.Vector2()); if (s.x !== this.w || s.y !== this.h) this.size(s.x, s.y);
    r.setRenderTarget(this.main); r.render(this.scene, this.cam);
    u(this.mAO).d.value = this.main.depthTexture; u(this.mAO).P.value.copy(this.cam.projectionMatrix); u(this.mAO).I.value.copy(this.cam.projectionMatrixInverse); u(this.mAO).px.value.set(1 / s.x, 1 / s.y); this.pass(this.mAO, this.ao);
    u(this.mBl).t.value = this.ao.texture; u(this.mBl).dir.value.set(1 / this.ao.width, 0); this.pass(this.mBl, this.ao2); u(this.mBl).t.value = this.ao2.texture; u(this.mBl).dir.value.set(0, 1 / this.ao.height); this.pass(this.mBl, this.ao);
    const cm = this.cam, now = new THREE.Vector3().setFromMatrixPosition(cm.matrixWorld), hop = now.distanceTo(this.pp), B = u(this.mMB); B.amt.value = hop > 2.2 || hop < 1e-4 ? 0 : this.blur * Math.min(1.4, .85 / 60 / Math.max(this.sdt, .004)); B.t.value = this.main.texture; B.d.value = this.main.depthTexture; B.IVP.value.multiplyMatrices(cm.projectionMatrix, cm.matrixWorldInverse).invert(); B.PV.value.copy(this.prev); B.F.value.set(this.focus.x, this.focus.y, this.focus.z, 1.25); B.D.value.set(this.gx, this.gz, 2.4 + this.up, 0); B.O.value.forEach((o, i) => { const p = this.others[i]; p ? o.set(p.x, p.y, p.z, 1.1) : o.set(0, 0, 0, -1); });
    const col = B.amt.value > .01 ? this.mb : this.main; if (col === this.mb) this.pass(this.mMB, this.mb);
    { const p = SUN.clone().multiplyScalar(500).add(now).project(cm), f = new THREE.Vector3(); cm.getWorldDirection(f); u(this.mOut).sunP.value.set(p.x * .5 + .5, p.y * .5 + .5, f.dot(SUN) > .1 ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.y)) - .9) * 4) : 0); u(this.mOut).asp.value = s.x / s.y; u(this.mOut).d.value = this.main.depthTexture; }
    u(this.mOut).k.value = L.mood.value; u(this.mOut).flare.value = L.flare.value; const T = this.town, sm = T?.sun.shadow.map; u(this.mOut).ray.value = 0;
    if (sm && L.mood.value < .98) { const q = u(this.mRay); q.d.value = this.main.depthTexture; q.S.value = sm.texture; q.I.value.copy(this.cam.projectionMatrixInverse); q.W.value.copy(this.cam.matrixWorld); q.M.value.copy(T.sun.shadow.matrix); q.E.value.setFromMatrixPosition(this.cam.matrixWorld); this.pass(this.mRay, this.ray); u(this.mBl).t.value = this.ray.texture; u(this.mBl).dir.value.set(1.5 / this.ray.width, 0); this.pass(this.mBl, this.ray2); u(this.mBl).t.value = this.ray2.texture; u(this.mBl).dir.value.set(0, 1.5 / this.ray.height); this.pass(this.mBl, this.ray); u(this.mOut).g.value = this.ray.texture; u(this.mOut).ray.value = 1; }
    let src = col.texture, sw = s.x, sh = s.y; this.bl.forEach((l, i) => { u(this.mDn).t.value = src; u(this.mDn).first.value = i ? 0 : 1; u(this.mDn).px.value.set(.5 / sw * (i ? 1 : 1), .5 / sh); this.pass(this.mDn, l.a); src = l.a.texture; sw = l.a.width; sh = l.a.height; });
    for (let i = this.bl.length - 2; i >= 0; i--) { const lo = this.bl[i + 1], up = i === this.bl.length - 2 ? lo.a : lo.b; u(this.mUp).t.value = this.bl[i].a.texture; u(this.mUp).u.value = up.texture; u(this.mUp).px.value.set(1 / up.width, 1 / up.height); this.pass(this.mUp, this.bl[i].b); }
    u(this.mOut).t.value = col.texture; u(this.mOut).a.value = this.ao.texture; u(this.mOut).b.value = this.bl[0].b.texture; u(this.mOut).px.value.set(1 / s.x, 1 / s.y); this.pass(this.mOut, null);
  }
}
