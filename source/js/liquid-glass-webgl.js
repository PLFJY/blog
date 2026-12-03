/* Liquid Glass v3 — PLFJY/blog. Native SVG/CSS, no runtime dependencies.
 * Historical filename kept so the existing Hexo injection need not change.
 */
(() => {
  'use strict';
  if (window.PLFLiquidGlass) return;
  const script = document.currentScript;
  let css = document.getElementById('plfjy-liquid-glass-css');
  if (!css) {
    const cssURL = new URL('../css/liquid-glass.css', script?.src || new URL('/js/liquid-glass-webgl.js', location.href));
    css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = cssURL.href; css.id = 'plfjy-liquid-glass-css';
    document.head.append(css);
  }

  const NS = 'http://www.w3.org/2000/svg';
  const XLINK = 'http://www.w3.org/1999/xlink';
  const presets = [
    { selector: '.home-banner-container .social-contacts', kind: 'social', bevel: 11, bend: 13, blur: 5, edgeBlur: 1.15, tint: .10, darkTint: .16 },
    { selector: '.search-pop-overlay .search-popup', kind: 'search', active: '.search-pop-overlay.active', bevel: 17, bend: 15, blur: 13, edgeBlur: 2.4, tint: .28, darkTint: .36 },
    { selector: '.plfjy-i18n-attribution', kind: 'toast', active: '.plfjy-i18n-attribution-active', bevel: 8, bend: 8, blur: 12, edgeBlur: 1.8, tint: .23, darkTint: .32 },
    { selector: '.plfjy-i18n-language-prompt-card', kind: 'prompt', active: '.plfjy-i18n-language-prompt-active', bevel: 14, bend: 12, blur: 14, edgeBlur: 2.3, tint: .34, darkTint: .44 },
  ];
  const selector = presets.map(p => p.selector).join(',');
  const surfaces = new Map();
  const dirty = new Set();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const coarse = matchMedia('(hover: none), (pointer: coarse)');
  const supports = (prop, val) => !!window.CSS?.supports(prop, val);
  // Parsing url() is not a reliable test for backdrop displacement. Gecko/WebKit
  // accept some SVG syntax without painting displacement. Use explicit capability paths.
  const gecko = supports('background-image', '-moz-element(#lg-probe)');
  const blink = !gecko && /(?:Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent) && !/\b(?:iPhone|iPad|iPod|CriOS|EdgiOS)\b/i.test(navigator.userAgent);
  const canBackdrop = blink && supports('backdrop-filter', 'url(#lg-probe)');
  // Native compositor reads the painted backdrop; JS only rasterizes icon glyphs.
  const canIconMask = (canBackdrop || gecko) &&
    (supports('mask-image', 'linear-gradient(black, black)') || supports('-webkit-mask-image', 'linear-gradient(black, black)'));
  let serial = 0, raf = 0, scanQueued = false, started = false, destroyed = false;
  let defsRoot, defs, mutation, themeObserver, intersection, resize, swupBound;
  let drawCount = 0, mapCount = 0, filterBuilds = 0;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { const t = clamp((x-a)/(b-a), 0, 1); return t*t*(3-2*t); };
  function svg(name, attrs = {}, parent) {
    const el = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    if (parent) parent.append(el);
    return el;
  }
  function initDefs() {
    defsRoot = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' });
    defsRoot.classList.add('lg-definitions');
    defsRoot.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    defs = svg('defs', {}, defsRoot); document.body.append(defsRoot);
  }
  function id() { return `plfjy-lg-${++serial}`; }
  function filterURL(value) {
    // Absolute document URL also works on nested Hexo routes and with <base>.
    const page = new URL(location.href); page.hash = value;
    return `url("${page.href.replace(/"/g, '%22')}")`;
  }
  function allowed() { return !forced.matches && !navigator.connection?.saveData; }
  function opticalAllowed() { return allowed() && !reduced.matches && document.documentElement.dataset.lgQuality !== 'css'; }
  function active(s) {
    return s.el.isConnected && (!s.p.active || !!s.el.closest(s.p.active)) && s.visible;
  }
  function radiusValue(el, w, h) {
    const r = getComputedStyle(el).borderTopLeftRadius.split(/[ /]+/)[0];
    return clamp(r.endsWith('%') ? parseFloat(r)*w/100 : parseFloat(r)||0, 0, Math.min(w,h)/2);
  }
  // Exact SDF for the rounded rectangle with analytic outward normal.
  function distanceNormal(x,y,w,h,r) {
    const qx = Math.abs(x-w/2)-w/2+r, qy = Math.abs(y-h/2)-h/2+r;
    const ax = Math.max(qx,0), ay = Math.max(qy,0), len = Math.hypot(ax,ay);
    const d = len + Math.min(Math.max(qx,qy),0)-r;
    const sx = x < w/2 ? -1 : 1, sy = y < h/2 ? -1 : 1;
    return len > .0001 ? [d, ax/len*sx, ay/len*sy] : qx>qy ? [d,sx,0] : [d,0,sy];
  }
  // A bounded cache of immutable displacement maps; no image source is read.
  const maps = new Map();
  const sourceIds = new WeakMap();
  function makeMap(w,h,r,p,pad) {
    const key = [w,h,r.toFixed(2),p.bevel,p.bend,pad,devicePixelRatio].join(':');
    if (maps.has(key)) { const m = maps.get(key); maps.delete(key); maps.set(key,m); return m; }
    const W=w+2*pad,H=h+2*pad;
    const ratio=Math.min(2.5, Math.max(1,devicePixelRatio), Math.sqrt(260000/(W*H)));
    const cw=Math.max(1,Math.ceil(W*ratio)), ch=Math.max(1,Math.ceil(H*ratio));
    const canvas=document.createElement('canvas'); canvas.width=cw; canvas.height=ch;
    const ctx=canvas.getContext('2d'); if (!ctx) throw Error('Canvas2D unavailable');
    const img=ctx.createImageData(cw,ch), a=img.data;
    // 128 is the nearest 8-bit representation of neutral; bias corrected in matrix.
    const bevel=Math.min(p.bevel,Math.min(w,h)*.42), scale=2*(p.bend+5);
    for(let iy=0,k=0;iy<ch;iy++) for(let ix=0;ix<cw;ix++,k+=4) {
      const x=(ix+.5)*W/cw-pad,y=(iy+.5)*H/ch-pad;
      const [d,nx,ny]=distanceNormal(x,y,w,h,r), depth=-d;
      const band=(1-smooth(bevel*.15,bevel,Math.max(0,depth)))*smooth(-bevel,-.2,depth);
      // Smooth convex bevel approximation. Offset is in CSS pixels, not UV space.
      const u=clamp(depth/bevel,0,1);
      const slope=1.8*(1-u)*(1-u);
      const normalAngle=Math.atan(slope);
      const refracted=normalAngle-Math.asin(Math.sin(normalAngle)/1.46);
      const offset=p.bend*Math.min(1,Math.tan(refracted)/.48)*band;
      a[k]=Math.round(clamp(128-nx*offset/scale*255,0,255));
      a[k+1]=Math.round(clamp(128-ny*offset/scale*255,0,255));
      a[k+2]=Math.round(255*band); a[k+3]=255;
    }
    ctx.putImageData(img,0,0);
    const result={url:canvas.toDataURL('image/png'),scale,W,H};
    canvas.width=canvas.height=1;
    maps.set(key,result); mapCount++;
    if(maps.size>16) maps.delete(maps.keys().next().value);
    return result;
  }
  function removeFilter(s) {
    s.filter?.remove(); s.filter=null; s.matrix=null; s.map=null; s.key='';
  }
  // Chromium backdrop filters cannot reliably consume feImage. Generate the field
  // inside the SVG filter graph: rounded mask -> blurred edge -> signed gradient.
  // The finite-difference kernels point toward the interior (inverse sampling).
  function transfer(f,input,result,slope,intercept,alpha=1) {
    const t=svg('feComponentTransfer',{in:input,result},f);
    for(const channel of ['R','G','B']) svg('feFunc'+channel,{type:'linear',slope,intercept},t);
    svg('feFuncA',{type:'linear',slope:0,intercept:alpha},t);
  }
  function proceduralField(f,w,h,r,p) {
    const sigma=Math.max(.8, Math.min(p.bevel*.48,Math.min(w,h)*.11));
    svg('feFlood',{'flood-color':'#000',result:'black'},f);
    // A rounded rectangle assembled from horizontal flood bands. Only corner
    // bands need approximation; the straight edges retain exact coordinates.
    const parts=[];
    const add=(x,y,width,height)=>{
      if(width<=0 || height<=0)return;
      const result='shape'+parts.length;
      svg('feFlood',{x,y,width,height,'flood-color':'#fff',result},f); parts.push(result);
    };
    const rr=Math.max(0,Math.min(r,w/2,h/2));
    if(rr<1) add(0,0,w,h);
    else {
      add(0,rr,w,h-2*rr);
      const n=Math.min(12,Math.max(4,Math.ceil(rr/2)));
      for(let i=0;i<n;i++) {
        const y=i*rr/n, dy=rr/n, mid=y+dy*.5;
        const inset=rr-Math.sqrt(Math.max(0,rr*rr-(rr-mid)**2));
        add(inset,y,w-2*inset,dy+.12);
        add(inset,h-y-dy,w-2*inset,dy+.12);
      }
    }
    const merge=svg('feMerge',{result:'shape'},f);
    for(const name of ['black',...parts])svg('feMergeNode',{in:name},merge);
    svg('feGaussianBlur',{in:'shape',stdDeviation:sigma,edgeMode:'duplicate',result:'soft'},f);
    transfer(f,'soft','edge',1,0);
    // Normalize for device-pixel kernels, and bias the signed derivatives to .5.
    const divisor=7.2/(sigma*Math.max(1,devicePixelRatio));
    for(const [axis,kernel] of [['x','1 0 -1 2 0 -2 1 0 -1'],['y','1 2 1 0 0 0 -1 -2 -1']]) {
      svg('feConvolveMatrix',{in:'edge',order:3,kernelMatrix:kernel,divisor,bias:.5,preserveAlpha:'true',edgeMode:'duplicate',result:'g'+axis},f);
    }
    svg('feColorMatrix',{in:'gx',values:'1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',result:'red'},f);
    svg('feColorMatrix',{in:'gy',values:'0 0 0 0 0  1 0 0 0 0  0 0 0 0 0  0 0 0 1 0',result:'green'},f);
    svg('feComposite',{in:'red',in2:'green',operator:'arithmetic',k2:1,k3:1,result:'field'},f);
    // Smooth edge band for sharper refraction than the frosted center.
    svg('feColorMatrix',{in:'edge',values:'0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0',result:'bandInput'},f);
    const t=svg('feComponentTransfer',{in:'bandInput',result:'rimMask'},f);
    svg('feFuncA',{type:'table',tableValues:'0 .30 .85 1 1 .90 .65 .25 0'},t);
    return {scale:2*p.bend, bias:0};
  }
  function buildFilter(s,w,h,r,pad,edgeOnly) {
    const key=[w,h,r.toFixed(2),pad,edgeOnly,devicePixelRatio].join(':');
    if (s.key===key && s.filter) return;
    removeFilter(s);
    const extra=edgeOnly?0:Math.ceil(s.p.blur*3+s.p.bend+4);
    const fid=id();
    const f=svg('filter',{id:fid,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',x:-extra,y:-extra,width:w+2*pad+2*extra,height:h+2*pad+2*extra,'color-interpolation-filters':'sRGB'},defs);
    let m;
    if(edgeOnly) {
      m=makeMap(w,h,r,s.p,pad); m={...m,bias:.5-128/255};
      const image=svg('feImage',{x:0,y:0,width:m.W,height:m.H,preserveAspectRatio:'none',href:m.url,result:'field'},f);
      image.setAttributeNS(XLINK,'xlink:href',m.url);
      svg('feColorMatrix',{in:'field',type:'matrix',values:'0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0.95 0 0',result:'rimMask'},f);
    } else m=proceduralField(f,w,h,r,s.p);
    const matrix=svg('feColorMatrix',{in:'field',type:'matrix',result:'tilted'},f);
    svg('feGaussianBlur',{in:'SourceGraphic',stdDeviation:s.p.edgeBlur,edgeMode:'duplicate',result:'edgeSource'},f);
    svg('feDisplacementMap',{in:'edgeSource',in2:'tilted',scale:m.scale,xChannelSelector:'R',yChannelSelector:'G',result:'bent'},f);
    svg('feComposite',{in:'bent',in2:'rimMask',operator:'in',result:'rim'},f);
    if(!edgeOnly) {
      svg('feGaussianBlur',{in:'SourceGraphic',stdDeviation:s.p.blur,edgeMode:'duplicate',result:'frost'},f);
      svg('feComposite',{in:'frost',in2:'rimMask',operator:'out',result:'center'},f);
      svg('feComposite',{in:'rim',in2:'center',operator:'arithmetic',k1:0,k2:1,k3:1,k4:0,result:'glass'},f);
      svg('feColorMatrix',{in:'glass',type:'saturate',values:1.12},f);
    }
    s.filter=f; s.matrix=matrix; s.map=m; s.key=key; filterBuilds++;
    updateMatrix(s,0,0);
  }
  // Near-identity anisotropic adjustment of the signed normal field. No constant
  // mouse-driven translation: neutral stays neutral for every pointer position.
  function updateMatrix(s,x,y) {
    if(!s.matrix || !s.map) return;
    const xx=1+.045*x, yy=1+.045*y, xy=.025*(x+y), neutral=.5-s.map.bias;
    const value=`${xx.toFixed(5)} ${xy.toFixed(5)} 0 0 ${(.5-neutral*(xx+xy)).toFixed(6)}  ${xy.toFixed(5)} ${yy.toFixed(5)} 0 0 ${(.5-neutral*(xy+yy)).toFixed(6)}  0 0 1 0 0  0 0 0 1 0`;
    if(s.matrix.getAttribute('values')!==value) s.matrix.setAttribute('values',value);
  }
  function setBackdrop(s,value) {
    const target=s.socialMaterial || s.el;
    if(value) {
      if(!s.savedBackdrop) s.savedBackdrop=['backdrop-filter','-webkit-backdrop-filter'].map(k=>[k,target.style.getPropertyValue(k),target.style.getPropertyPriority(k)]);
      target.style.setProperty('backdrop-filter',value,'important');
      target.style.setProperty('-webkit-backdrop-filter',value,'important');
    } else if(s.savedBackdrop) {
      for(const [k,v,p] of s.savedBackdrop) v?target.style.setProperty(k,v,p):target.style.removeProperty(k);
      s.savedBackdrop=null;
    }
  }
  function releaseSources(s) {
    for (const item of s.sources) {
      if(item.registered) { try { document.mozSetImageElement(item.ref,null); } catch {} }
      else {
        const record=sourceIds.get(item.el);
        if(record && --record.count===0) { if(record.owned && item.el.id===record.ref) item.el.removeAttribute('id'); sourceIds.delete(item.el); }
      }
    }
    s.sources=[]; s.sourceLayer.style.backgroundImage='none';
  }
  function setMode(s,mode) {
    if(s.mode===mode) return;
    setBackdrop(s,null); releaseSources(s); removeFilter(s);
    s.sourceLayer.style.removeProperty('filter');
    s.mode=mode; s.el.dataset.lgMode=mode;
  }
  function overlaps(a,b) { return a.right>b.left && a.left<b.right && a.bottom>b.top && a.top<b.bottom; }
  function candidates(s,rect) {
    const list=[];
    // Reference the actual banner wrapper with its two existing image elements.
    // No clone, no new Image(), no fetch, no modification of crossOrigin.
    const banner=document.querySelector('.home-banner-background');
    if(banner && !banner.contains(s.el) && [...banner.querySelectorAll('img')].some(i=>i.complete && i.naturalWidth && i.getClientRects().length && getComputedStyle(i).display!=='none')) list.push(banner);
    // Only the social capsule has a known unobstructed backdrop. Never substitute
    // a banner for an opaque article or an arbitrary DOM stack.
    if(s.p.kind!=='social') return [];
    return list.filter(e=>{const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && overlaps(b,rect);});
  }
  function syncGecko(s,rect,w,h,pad) {
    const list=candidates(s,rect);
    if(!list.length) { setMode(s,'css'); return false; }
    setMode(s,'gecko');
    if(list.length!==s.sources.length || list.some((el,i)=>s.sources[i]?.el!==el)) {
      releaseSources(s);
      s.sources=list.map(el=>{
        const ref=id();
        if(typeof document.mozSetImageElement==='function') {
          // Register an alias without modifying the existing DOM id.
          try { document.mozSetImageElement(ref,el); return {el,ref,registered:true}; } catch {}
        }
        let record=sourceIds.get(el);
        if(!record){const owned=!el.id;if(owned)el.id=ref;record={ref:el.id,owned,count:0};sourceIds.set(el,record);}
        record.count++;return {el,ref:record.ref,registered:false};
      });
    }
    const sx=rect.width/w,sy=rect.height/h;
    const layers=s.sources.slice().reverse().map(({el,ref})=>({b:el.getBoundingClientRect(),ref}));
    s.sourceLayer.style.backgroundImage=layers.map(({ref})=>`-moz-element(#${CSS.escape(ref)})`).join(',');
    s.sourceLayer.style.backgroundSize=layers.map(({b})=>`${b.width/sx}px ${b.height/sy}px`).join(',');
    s.sourceLayer.style.backgroundPosition=layers.map(({b})=>`${(b.left-rect.left)/sx+pad}px ${(b.top-rect.top)/sy+pad}px`).join(',');
    s.sourceLayer.style.left=`-${pad+s.el.clientLeft}px`; s.sourceLayer.style.top=`-${pad+s.el.clientTop}px`;
    s.sourceLayer.style.width=`${w+2*pad}px`; s.sourceLayer.style.height=`${h+2*pad}px`;
    return true;
  }
  // Font Awesome renders the glyph in ::before. Rasterize only that glyph,
  // not the remote image. A transparent alpha mask leaves the GPU in charge
  // of adapting the icon to the actual backdrop, including CORS images.
  const glyphMasks = new Map();
  function readGlyph(icon) {
    const st=getComputedStyle(icon,'::before');
    const content=st.content;
    if(!content || !/^(['"]).*\1$/s.test(content)) return null;
    const glyph=content.slice(1,-1).replace(/\\([0-9a-f]{1,6})\s?/gi,(_,hex)=>String.fromCodePoint(parseInt(hex,16))).replace(/\\([\\"'])/g,'$1');
    if(!glyph || glyph.length>8 || !/Font Awesome/i.test(st.fontFamily)) return null;
    const font=`${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    if(document.fonts && !document.fonts.check(font,glyph)) return null;
    return {glyph,font,size:parseFloat(st.fontSize)};
  }
  function glyphMask({glyph,font,size}) {
    if(!(size>0 && size<96)) return null;
    const dpr=Math.min(3,Math.max(2,devicePixelRatio||1));
    const key=[glyph,font,dpr].join('|');
    if(glyphMasks.has(key)) return glyphMasks.get(key);
    const c=document.createElement('canvas'), ctx=c.getContext('2d');
    if(!ctx) return null;
    ctx.font=font;
    const m=ctx.measureText(glyph);
    const l=m.actualBoundingBoxLeft,r=m.actualBoundingBoxRight,a=m.actualBoundingBoxAscent,b=m.actualBoundingBoxDescent;
    if(![l,r,a,b].every(Number.isFinite) || l+r<1 || a+b<1) return null;
    const pad=4, w=Math.ceil(l+r+2*pad),h=Math.ceil(a+b+2*pad);
    c.width=Math.ceil(w*dpr);c.height=Math.ceil(h*dpr);
    ctx.scale(dpr,dpr);ctx.font=font;ctx.textBaseline='alphabetic';ctx.fillStyle='#000';
    const x=pad+l,y=pad+a;
    ctx.fillText(glyph,x,y);
    const face=c.toDataURL('image/png');
    // A narrow, soft inverse-color halo, excluding the glyph interior.
    ctx.clearRect(0,0,w,h);ctx.shadowColor='#000';ctx.shadowBlur=2*dpr;
    ctx.shadowOffsetY=.65*dpr;
    ctx.fillText(glyph,x,y);ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ctx.globalCompositeOperation='destination-out';ctx.fillText(glyph,x,y);
    const halo=c.toDataURL('image/png');
    const mask={key,face,halo,w,h};
    glyphMasks.set(key,mask);if(glyphMasks.size>64)glyphMasks.delete(glyphMasks.keys().next().value);
    return mask;
  }
  // The filter samples the whole capsule once, not each glyph. The sample is
  // tiled before tone mapping so every visible glyph uses the same tone.
  function sharedFilter(w,h,inverse) {
    const f=svg('filter',{id:id(),filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',x:0,y:0,width:w,height:h,'color-interpolation-filters':'sRGB'},defs);
    const sampleSize=2;
    svg('feGaussianBlur',{in:'SourceGraphic',stdDeviation:`${w*.25} ${h*.25}`,edgeMode:'duplicate',result:'average'},f);
    svg('feColorMatrix',{in:'average',type:'matrix',values:'0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0',result:'gray'},f);
    // Approximate contrast crossover at sRGB .46. Both masks use the same
    // center-aligned sample; no image download or pixel read is involved.
    const transfer=svg('feComponentTransfer',{in:'gray',result:'thresholdInput'},f);
    for(const c of ['R','G','B'])svg(`feFunc${c}`,{type:'linear',slope:1.087,intercept:0},transfer);
    svg('feColorMatrix',{in:'thresholdInput',type:'saturate',values:0,x:Math.floor(w*.5)-1,y:Math.floor(h*.5)-1,width:sampleSize,height:sampleSize,result:'sample'},f);
    svg('feTile',{in:'sample',x:0,y:0,width:w,height:h,result:'tiled'},f);
    // Cover at least one full tile period at every location. This removes
    // fractional-DPR interpolation seams before the tone decision.
    svg('feMorphology',{in:'tiled',operator:'dilate',radius:2,result:'shared'},f);
    const t=svg('feComponentTransfer',{in:'shared'},f);
    // Filter output is compositor-owned, not a CSS color that can transition.
    // Smooth the shared contrast crossover instead of snapping at 0.5. This
    // makes the transition follow scrolling, without pixel readback or a RAF.
    // Endpoints remain pure black/white; the halo uses the complementary tone.
    const soft=!reduced.matches;
    const table=soft?Array.from({length:65},(_,i)=>{
      const tone=smooth(.42,.58,i/64);
      return (inverse?tone:1-tone).toFixed(5);
    }).join(' '):(inverse?'0 1':'1 0');
    for(const c of ['R','G','B'])svg(`feFunc${c}`,{type:soft?'table':'discrete',tableValues:table},t);
    svg('feFuncA',{type:'linear',slope:0,intercept:1},t);
    return f;
  }
  function clearSharedIcons(s) {
    delete s.el.dataset.lgSharedIcons;
    for(const icon of s.icons||[])delete icon.dataset.lgAdaptiveGlyph;
    for(const layer of s.sharedLayers||[]) {layer.style.removeProperty('mask-image');layer.style.removeProperty('-webkit-mask-image');}
    for(const f of s.sharedFilters||[])f.remove();
    s.sharedFilters=null;s.sharedKey='';s.maskKey='';
  }
  function setSharedMask(layer,parts) {
    if(!parts.length){layer.style.visibility='hidden';return;}
    layer.style.visibility='visible';
    const images=parts.map(p=>p.image).join(',');
    const positions=parts.map(p=>`${p.x.toFixed(3)}px ${p.y.toFixed(3)}px`).join(',');
    const sizes=parts.map(p=>`${p.w}px ${p.h}px`).join(',');
    for(const prefix of ['','-webkit-']) {
      layer.style.setProperty(`${prefix}mask-image`,images);
      layer.style.setProperty(`${prefix}mask-position`,positions);
      layer.style.setProperty(`${prefix}mask-size`,sizes);
    }
  }
  function updateSocialIcons(s) {
    if(!s.sharedLayers) return;
    const enabled=allowed() && document.documentElement.dataset.lgQuality!=='css' && (canBackdrop || (gecko && s.mode==='gecko' && s.sources.length));
    const [halo,face]=s.sharedLayers;
    const w=s.el.clientWidth,h=s.el.clientHeight;
    if(!enabled||w<2||h<2){clearSharedIcons(s);return;}
    const icons=[...s.el.querySelectorAll('.social-contact-item > a > i, .social-contact-item-qr > a > i')];
    const glyphs=icons.map(icon=>{try{const g=readGlyph(icon);return g&&glyphMask(g);}catch{return null;}});
    // Fail the whole group together: never mix masked glyphs with fixed-white
    // image icons or a glyph whose font has not finished loading.
    if(!icons.length || glyphs.some(g=>!g) || s.el.querySelector('a > img:not(.social-contacts-qr)')){clearSharedIcons(s);return;}
    for(const old of s.icons||[])if(!icons.includes(old))delete old.dataset.lgAdaptiveGlyph;
    s.icons=icons;
    const rect=s.el.getBoundingClientRect(),sx=rect.width/s.el.offsetWidth,sy=rect.height/s.el.offsetHeight;
    if(!(sx>0&&sy>0)){clearSharedIcons(s);return;}
    const key=[w,h,devicePixelRatio,canBackdrop?'backdrop':'gecko',reduced.matches?'hard':'soft',location.pathname,location.search].join(':');
    if(key!==s.sharedKey) {
      for(const f of s.sharedFilters||[])f.remove();
      s.sharedFilters=[sharedFilter(w,h,true),sharedFilter(w,h,false)];s.sharedKey=key;
      s.sharedLayers.forEach((layer,i)=>{
        const value=filterURL(s.sharedFilters[i].id);
        layer.style.setProperty('filter',canBackdrop?'none':value);
        layer.style.setProperty('backdrop-filter',canBackdrop?value:'none');
        layer.style.setProperty('-webkit-backdrop-filter',canBackdrop?value:'none');
      });
    }
    if(!canBackdrop) {
      // Reference the already-painted banner, reusing the existing registered
      // Gecko source; no random endpoint is called again. Match capsule coords.
      const layers=s.sources.slice().reverse().map(({el,ref})=>({b:el.getBoundingClientRect(),ref}));
      const originX=rect.left+s.el.clientLeft*sx, originY=rect.top+s.el.clientTop*sy;
      for(const layer of s.sharedLayers) {
        layer.style.backgroundImage=['linear-gradient(rgb(var(--lg-ink) / var(--lg-tint-current)),rgb(var(--lg-ink) / var(--lg-tint-current)))',...layers.map(({ref})=>`-moz-element(#${CSS.escape(ref)})`)].join(',');
        layer.style.backgroundSize=['100% 100%',...layers.map(({b})=>`${b.width/sx}px ${b.height/sy}px`)].join(',');
        layer.style.backgroundPosition=['0 0',...layers.map(({b})=>`${(b.left-originX)/sx}px ${(b.top-originY)/sy}px`)].join(',');
      }
    }
    const faceParts=[],haloParts=[];
    for(let i=0;i<icons.length;i++){
      const icon=icons[i],m=glyphs[i];icon.dataset.lgAdaptiveGlyph='true';
      const item=icon.closest('.social-contact-item,.social-contact-item-qr');
      if(item && (item===s.hoverItem || item.contains(document.activeElement)))continue;
      const b=icon.getBoundingClientRect();
      const x=(b.left+b.width/2-rect.left)/sx-s.el.clientLeft-m.w/2;
      const y=(b.top+b.height/2-rect.top)/sy-s.el.clientTop-m.h/2;
      faceParts.push({image:`url("${m.face}")`,x,y,w:m.w,h:m.h});
      haloParts.push({image:`url("${m.halo}")`,x,y,w:m.w,h:m.h});
    }
    const divider=s.el.querySelector('.social-links-divider');
    if(divider){const b=divider.getBoundingClientRect();faceParts.push({image:'linear-gradient(rgb(0 0 0 / .55),rgb(0 0 0 / .55))',x:(b.left-rect.left)/sx-s.el.clientLeft,y:(b.top-rect.top)/sy-s.el.clientTop,w:b.width/sx,h:b.height/sy});}
    const maskKey=JSON.stringify([faceParts,haloParts]);
    if(maskKey!==s.maskKey){setSharedMask(halo,haloParts);setSharedMask(face,faceParts);s.maskKey=maskKey;}
    s.el.dataset.lgSharedIcons='true';
  }
  function updateGeometry(s) {
    const el=s.el,rect=el.getBoundingClientRect();
    s.rect=rect;
    if(rect.width<2 || rect.height<2) return false;
    const w=el.offsetWidth,h=el.offsetHeight;
    if(!w||!h) return false;
    buildRim(s,el.clientWidth,el.clientHeight,Math.max(0,radiusValue(el,w,h)-el.clientLeft));
    // During scale-in animations use the CSS material until the final geometry.
    if(Math.abs(rect.width/w-1)>.035 || Math.abs(rect.height/h-1)>.035) { setMode(s,'css'); return true; }
    if(!opticalAllowed() || s.failed || w*h>650000 || w*h*Math.max(1,devicePixelRatio)**2>2400000) { setMode(s,'css'); return true; }
    const r=radiusValue(el,w,h);
    try {
      if(canBackdrop) {
        setMode(s,'backdrop');
        const bw=s.socialMaterial?.offsetWidth || w,bh=s.socialMaterial?.offsetHeight || h;
        buildFilter(s,bw,bh,Math.min(r,Math.min(bw,bh)/2),0,false);
        setBackdrop(s,filterURL(s.filter.id));
      } else if(gecko) {
        const pad=Math.ceil(s.p.bend+12);
        if(syncGecko(s,rect,w,h,pad)) {
          buildFilter(s,w,h,r,pad,true);
          s.sourceLayer.style.filter=filterURL(s.filter.id);
        }
      } else setMode(s,'css');
    } catch(e) {
      console.warn('[LiquidGlass] Optical backend unavailable:',e); s.failed=true; setMode(s,'css');
    }
    return true;
  }
  // The rim is real geometry. Straight sides have constant surface normals;
  // circular corners have a continuously changing normal. A directional linear
  // gradient per corner evaluates that normal's projection onto the half-vector.
  const lightStops=Array.from({length:17},(_,i)=>i/8-1);
  function rimColor(dot) {
    const spec=Math.pow(Math.max(0,.34+.66*dot),4);
    const bounce=Math.pow(Math.max(0,-dot),5)*.20;
    const shade=Math.pow(Math.max(0,-dot),1.6)*.23;
    const light=.075+.82*spec+bounce;
    const alpha=light+shade*(1-light);
    const v=Math.round(255*light/Math.max(.001,alpha));
    return {color:`rgb(${v},${v},${v})`,alpha};
  }
  function buildRim(s,w,h,r) {
    if(w<2||h<2)return;
    const key=[w,h,r.toFixed(2)].join(':'); if(s.rimKey===key)return;
    s.rimKey=key; s.shine.replaceChildren();
    const root=svg('svg',{viewBox:`0 0 ${w} ${h}`,width:'100%',height:'100%','aria-hidden':'true'},s.shine);
    root.style.filter='none'; root.style.display='block';
    const defs=svg('defs',{},root), inset=1.6;
    const l=inset,t=inset,R=Math.max(inset,w-inset),B=Math.max(inset,h-inset),rad=clamp(r-inset,0,Math.min(R-l,B-t)/2);
    svg('rect',{x:l,y:t,width:Math.max(0,R-l),height:Math.max(0,B-t),rx:rad,fill:'none',stroke:'#101827','stroke-opacity':'.28','stroke-width':2.8},root);
    s.rimSegments=[];
    function path(d,normal,center) {
      let g,stroke;
      if(center && rad>.1) {
        g=svg('linearGradient',{id:id(),gradientUnits:'userSpaceOnUse'},defs);
        lightStops.forEach((dot,i)=>{const c=rimColor(dot);svg('stop',{offset:i/(lightStops.length-1),'stop-color':c.color,'stop-opacity':c.alpha},g);});
        stroke=`url(#${g.id})`;
      }
      const broad=svg('path',{d,fill:'none',stroke:stroke||'#fff','stroke-width':3.1,'stroke-opacity':.30},root);
      const narrow=svg('path',{d,fill:'none',stroke:stroke||'#fff','stroke-width':1.15},root);
      s.rimSegments.push({g,normal,center,rad,broad,narrow});
    }
    if(R-l-2*rad>.01){path(`M${l+rad} ${t} H${R-rad}`,[0,-1]);path(`M${R-rad} ${B} H${l+rad}`,[0,1]);}
    if(B-t-2*rad>.01){path(`M${R} ${t+rad} V${B-rad}`,[1,0]);path(`M${l} ${B-rad} V${t+rad}`,[-1,0]);}
    if(rad>.1){
      path(`M${R-rad} ${t} A${rad} ${rad} 0 0 1 ${R} ${t+rad}`,null,[R-rad,t+rad]);
      path(`M${R} ${B-rad} A${rad} ${rad} 0 0 1 ${R-rad} ${B}`,null,[R-rad,B-rad]);
      path(`M${l+rad} ${B} A${rad} ${rad} 0 0 1 ${l} ${B-rad}`,null,[l+rad,B-rad]);
      path(`M${l} ${t+rad} A${rad} ${rad} 0 0 1 ${l+rad} ${t}`,null,[l+rad,t+rad]);
    }
    s.lastLight='';
  }
  function paint(s) {
    const r=s.rect; if(!r || !r.width || !r.height) return;
    let x=0,y=0;
    if(s.pointer && !coarse.matches && !reduced.matches) {
      const d=Math.max(40,Math.hypot(r.width,r.height)/2);
      x=clamp((s.pointer[0]-r.left-r.width/2)/d,-1,1);
      y=clamp((s.pointer[1]-r.top-r.height/2)/d,-1,1);
    }
    // Fixed ambient direction with bounded deflection. It can never cross zero.
    const lx=-.60+.32*x,ly=-.80+.32*y, len=Math.hypot(lx,ly);
    const ux=lx/len,uy=ly/len;
    const lightKey=`${ux.toFixed(3)},${uy.toFixed(3)}`;
    if(s.lastLight!==lightKey) {
      for(const seg of s.rimSegments||[]) {
        if(seg.g) {
          const [cx,cy]=seg.center, a=seg.rad;
          for(const [k,v] of Object.entries({x1:cx-ux*a,y1:cy-uy*a,x2:cx+ux*a,y2:cy+uy*a}))seg.g.setAttribute(k,v.toFixed(3));
        } else {
          const c=rimColor(seg.normal[0]*ux+seg.normal[1]*uy);
          seg.broad.setAttribute('stroke',c.color);seg.broad.setAttribute('stroke-opacity',(c.alpha*.30).toFixed(3));
          seg.narrow.setAttribute('stroke',c.color);seg.narrow.setAttribute('stroke-opacity',c.alpha.toFixed(3));
        }
      }
      s.lastLight=lightKey;
    }
    // Large dialogs keep a static displacement field; moving the rim is cheap.
    // The capsule gets only a subtle, quantized change of viewing direction.
    const moving=s.p.kind==='social' && r.width*r.height<80000;
    updateMatrix(s,moving?Math.round(x*12)/12:0,moving?Math.round(y*12)/12:0);
    drawCount++;
  }
  function invalidate(s,geometry=false) {
    if(destroyed) return;
    if(geometry) s.geometry=true;
    dirty.add(s);
    if(!raf && !document.hidden) raf=requestAnimationFrame(flush);
  }
  function flush() {
    raf=0;
    const batch=[...dirty]; dirty.clear();
    for(const s of batch) {
      if(!s.el.isConnected) { unbind(s); continue; }
      if(!active(s) || !allowed()) {
        setMode(s,'css'); clearSharedIcons(s); s.el.dataset.lgActive='false'; s.geometry=true; s.pointer=null; continue;
      }
      s.el.dataset.lgActive='true';
      const geometry=s.geometry;
      if(geometry) { s.geometry=false; if(!updateGeometry(s)) {clearSharedIcons(s);continue;} }
      if(geometry||s.iconsDirty){s.iconsDirty=false;updateSocialIcons(s);}
      paint(s);
    }
  }
  function bind(el,p) {
    if(surfaces.has(el)) return;
    const wrap=document.createElement('div'); wrap.className='lg-source-clip'; wrap.setAttribute('aria-hidden','true');
    const sourceLayer=document.createElement('div'); sourceLayer.className='lg-source'; wrap.append(sourceLayer);
    const shine=document.createElement('div'); shine.className='lg-shine'; shine.setAttribute('aria-hidden','true');
    el.prepend(wrap,shine); el.dataset.lgSurface=p.kind; el.dataset.lgMode='css'; el.dataset.lgActive='false';
    el.style.setProperty('--lg-blur',`${p.blur}px`); el.style.setProperty('--lg-tint',p.tint); el.style.setProperty('--lg-dark-tint',p.darkTint);
    const s={el,p,wrap,shine,sourceLayer,sources:[],mode:'css',visible:true,geometry:true,pointer:null,filter:null,key:'',failed:false};
    surfaces.set(el,s);
    // A parent's backdrop-filter establishes a Backdrop Root. Put the social
    // glass filter on a sibling below the glyphs, so their backdrop filters
    // can sample the actual composited glass, not an empty isolated backdrop.
    if(p.kind==='social' && canIconMask) {
      s.socialMaterial=document.createElement('div');s.socialMaterial.className='lg-social-material';
      s.socialMaterial.setAttribute('aria-hidden','true');el.prepend(s.socialMaterial);
      el.dataset.lgIconBackdrop='true';
      s.sharedLayers=['halo','face'].map(name=>{const layer=document.createElement('div');layer.className=`lg-shared-glyph lg-shared-${name}`;layer.setAttribute('aria-hidden','true');el.append(layer);return layer;});
    }
    s.abort=new AbortController(); const opts={passive:true,signal:s.abort.signal};
    if(s.sharedLayers) {
      const trackHover=node=>{
        const item=node instanceof Element?node.closest('.social-contact-item,.social-contact-item-qr'):null;
        const next=item&&el.contains(item)?item:null;
        if(next!==s.hoverItem){s.hoverItem=next;s.iconsDirty=true;invalidate(s);}
      };
      el.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')trackHover(e.target);},opts);
      el.addEventListener('pointerout',e=>trackHover(e.relatedTarget),opts);
      el.addEventListener('pointerleave',()=>trackHover(null),opts);
      for(const event of ['focusin','focusout'])el.addEventListener(event,()=>{s.iconsDirty=true;invalidate(s);},opts);
    }
    el.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||coarse.matches||reduced.matches||!active(s))return;s.pointer=[e.clientX,e.clientY];invalidate(s);},opts);
    el.addEventListener('pointerleave',()=>{s.pointer=null;invalidate(s);},opts);
    el.addEventListener('transitionend',e=>{if(e.target===el && ['transform','opacity','visibility'].includes(e.propertyName)) invalidate(s,true);},opts);
    const root=p.active ? (p.kind==='search'?el.closest('.search-pop-overlay'):p.kind==='prompt'?el.closest('.plfjy-i18n-language-prompt'):el) : el;
    s.activation=new MutationObserver(()=>invalidate(s,true));
    if(root) s.activation.observe(root,{attributes:true,attributeFilter:['class','hidden']});
    if(root!==el) s.activation.observe(el,{attributes:true,attributeFilter:['class','hidden']});
    resize?.observe(el); intersection?.observe(el); invalidate(s,true);
  }
  function unbind(s) {
    dirty.delete(s); surfaces.delete(s.el); resize?.unobserve(s.el); intersection?.unobserve(s.el);
    s.abort.abort(); s.activation.disconnect(); setBackdrop(s,null); releaseSources(s); removeFilter(s);
    s.wrap.remove(); s.shine.remove();
    clearSharedIcons(s);s.socialMaterial?.remove();for(const layer of s.sharedLayers||[])layer.remove();
    delete s.el.dataset.lgIconBackdrop;
    for(const key of ['lgSurface','lgMode','lgActive']) delete s.el.dataset[key];
    for(const key of ['--lg-blur','--lg-tint','--lg-dark-tint']) s.el.style.removeProperty(key);
  }
  function scan() {
    scanQueued=false; if(destroyed||!started) return;
    for(const s of surfaces.values()) if(!s.el.isConnected) unbind(s);
    for(const p of presets) document.querySelectorAll(p.selector).forEach(el=>bind(el,p));
    for(const s of surfaces.values()) invalidate(s,true);
  }
  function queueScan() { if(!scanQueued&&!destroyed){scanQueued=true;queueMicrotask(scan);} }
  const globalAbort=new AbortController();
  const on=(target,event,fn,opts={})=>target.addEventListener(event,fn,{...opts,signal:globalAbort.signal});
  function invalidateAll() { for(const s of surfaces.values()) invalidate(s,true); }
  function boot() {
    if(started||destroyed) return; started=true;
    initDefs();
    if('ResizeObserver' in window) resize=new ResizeObserver(entries=>{for(const entry of entries){const s=surfaces.get(entry.target);if(s)invalidate(s,true);}});
    if('IntersectionObserver' in window) intersection=new IntersectionObserver(entries=>{for(const entry of entries){const s=surfaces.get(entry.target);if(s){s.visible=entry.isIntersecting;invalidate(s,true);}}});
    mutation=new MutationObserver(records=>{
      for(const record of records) {
        for(const node of [...record.addedNodes,...record.removedNodes]) {
          if(node.nodeType!==1) continue;
          if(node.matches(selector+', .home-banner-background, #swup') || node.querySelector(selector+', .home-banner-background')) { queueScan();return; }
        }
      }
    });
    mutation.observe(document.body,{childList:true,subtree:true});
    themeObserver=new MutationObserver(invalidateAll);
    themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme','data-lg-quality']});
    themeObserver.observe(document.body,{attributes:true,attributeFilter:['class','data-theme']});
    on(window,'resize',invalidateAll,{passive:true});
    if(document.fonts) {
      document.fonts.ready.then(()=>{if(!destroyed)invalidateAll();});
      on(document.fonts,'loadingdone',invalidateAll);
    }
    on(window,'scroll',e=>{for(const s of surfaces.values()) if(active(s) && (gecko || s.pointer) && (!(e.target instanceof Node) || !s.el.contains(e.target))) invalidate(s,true);},{passive:true,capture:true});
    on(document,'load',e=>{if(e.target instanceof HTMLImageElement && e.target.closest('.home-banner-background')) invalidateAll();},{capture:true});
    on(document,'visibilitychange',()=>{if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=0;}else invalidateAll();});
    on(document,'swup:contentReplaced',queueScan);
    on(document,'plfjy:i18n-language-prompt-mounted',queueScan);
    const hook=()=>{const swup=window.swup;if(swup?.hooks?.on && swup!==swupBound){swupBound?.hooks?.off?.('page:view',queueScan);swupBound=swup;swup.hooks.on('page:view',queueScan);}};
    on(window,'redefine:swup:ready',hook);hook();
    for(const m of [reduced,forced,coarse]) if(m.addEventListener) on(m,'change',invalidateAll);
    if(navigator.connection?.addEventListener) on(navigator.connection,'change',invalidateAll);
    scan();
  }
  window.PLFLiquidGlass=Object.freeze({
    refresh:queueScan,
    stats:()=>({backend:canBackdrop?'backdrop':gecko?'gecko':'css',surfaces:[...surfaces.values()].map(s=>({kind:s.p.kind,mode:s.mode,active:active(s),...(s.p.kind==='social'?{foreground:s.el.dataset.lgSharedIcons?(canBackdrop?'shared-backdrop':'shared-gecko'):'fixed-white'}:{})})),pendingFrame:!!raf,updates:drawCount,mapBuilds:mapCount,filterBuilds,cachedMaps:maps.size}),
    destroy:()=>{destroyed=true;globalAbort.abort();swupBound?.hooks?.off?.('page:view',queueScan);if(raf)cancelAnimationFrame(raf);raf=0;mutation?.disconnect();themeObserver?.disconnect();resize?.disconnect();intersection?.disconnect();for(const s of [...surfaces.values()])unbind(s);maps.clear();glyphMasks.clear();defsRoot?.remove();dirty.clear();delete window.PLFLiquidGlass;}
  });
  const ready=()=>{
    if(document.readyState==='loading') on(document,'DOMContentLoaded',boot,{once:true});else boot();
  };
  if(css.sheet) ready(); else {
    on(css,'load',ready,{once:true});
    on(css,'error',()=>console.warn('[LiquidGlass] CSS unavailable; preserving theme fallback.'),{once:true});
  }
})();
