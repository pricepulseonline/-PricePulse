/* PricePulse V78.8.20 — GLOBAL outline brand-logo box system.
 * Scope: brand logos only.
 *
 * Audited surfaces:
 * - Shop by Brand carousel
 * - All Brands modal
 * - Home / Category product cards
 * - Compare Popup
 * - Wishlist
 * - Admin Global Live Preview
 * - Admin exact Compare Popup mirror
 *
 * The All Brands appearance is the visual reference.
 * Every brand now uses the same subtle fixed box per UI context.
 * No brand-specific sizing is used. Future brands automatically inherit the same box + whitespace trimming.
 * Source files and Admin logo_url values are never modified.
 */
(()=>{
  const SELECTOR=[
    'img.product-brand-logo',
    'img.pp-global-brand-logo',
    'img.pp-v78-product-brand',
    'img.pp-wish-brand-logo',
    '.brand-logo-panel img',
    '.pp-discovery-brand-logo img',
    'img[data-global-preview-brand]'
  ].join(',');

  const cache=new Map();
  const pending=new WeakMap();
  const GENERATED_PREFIX='data:image/png;base64,';

  /* One global box contract. No per-brand width/height tuning.
     The box is intentionally very light so it organizes logos without looking like a badge. */
  const BOXES={
    master:{w:140,h:58,px:12,py:8,r:12},
    home:{w:108,h:36,px:10,py:6,r:10},
    popup:{w:130,h:40,px:11,py:7,r:10},
    wishlist:{w:86,h:29,px:8,py:5,r:9},
    product:{w:112,h:40,px:10,py:6,r:10} /* V277: product page gallery - smaller, thin grey border */
  };

  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const isHttp=s=>/^https?:\/\//i.test(String(s||''));

  function canonicalFor(img){
    if(!img)return'';
    const attr=String(img.getAttribute('src')||'').trim();
    const saved=String(img.dataset.ppLogoCanonical||'').trim();
    if(attr && !attr.startsWith('data:image/')){
      if(saved!==attr){
        img.dataset.ppLogoCanonical=attr;
        img.dataset.ppLogoNormalizedFor='';
      }
      return attr;
    }
    return saved||attr;
  }

  function textKey(s){
    return String(s||'').toLowerCase()
      .replace(/&/g,' and ')
      .replace(/[^a-z0-9]+/g,' ')
      .trim()
      .replace(/\s+/g,' ');
  }

  function brandSlugFor(img){
    const explicit=String(img?.dataset?.ppBrand||'').trim();
    if(explicit)return explicit;

    const host=img?.closest?.('[data-brand],[data-discovery-brand]');
    const hostSlug=String(host?.dataset?.brand||host?.dataset?.discoveryBrand||'').trim();
    if(hostSlug)return hostSlug;

    const hay=textKey([
      img?.alt,
      img?.className,
      img?.dataset?.fallback,
      img?.dataset?.ppBrandFallback,
      canonicalFor(img)
    ].filter(Boolean).join(' '));

    const probes=[
      ['oneplus',['oneplus','one plus']],
      ['dell',['dell']],
      ['boat',['boat','bo at']],
      ['philips',['philips']],
      ['puma',['puma']],
      ['nutripro',['nutripro','nutri pro']],
      ['dotkey',['dotkey','dot key','dot and key']],
      ['samsung',['samsung']]
    ];
    for(const [slug,names] of probes){
      if(names.some(n=>hay.includes(n)))return slug;
    }
    return 'default';
  }

  function surfaceFor(img){
    if(img?.closest?.('.ppx-gallery .ppx-brand'))return'product';

    if(img?.matches?.('[data-global-preview-brand]')){
      if(img.closest('.global-preview-surface.is-home'))return'home';
      if(img.closest('.global-preview-surface.is-wishlist'))return'wishlist';
      return'popup';
    }

    if(img?.closest?.('.deal-card .product-media,.deal-card .card-top') || img?.matches?.('.pp-card-brand-box'))return'home';
    if(img?.closest?.('.pp-v787-brand-logo'))return'popup';

    if(img?.closest?.('.brand-logo-panel,.pp-discovery-brand-logo'))return'master';

    return'master';
  }

  function applyVisualContract(img){
    if(!img)return;
    const slug=brandSlugFor(img);
    const surface=surfaceFor(img);
    const box=BOXES[surface]||BOXES.master;
    img.dataset.ppBrand=slug;
    img.dataset.ppBrandSurface=surface;
    img.dataset.ppLogoBox='1';

    /* Fixed outer box + contain-fit artwork. The transparent/white-space trimmer below
       handles source files with excess canvas, so future brands need no manual CSS. */
    img.style.setProperty('display','block','important');
    img.style.setProperty('box-sizing','border-box','important');
    img.style.setProperty('width',`${box.w}px`,'important');
    img.style.setProperty('height',`${box.h}px`,'important');
    img.style.setProperty('max-width',`${box.w}px`,'important');
    img.style.setProperty('max-height',`${box.h}px`,'important');
    img.style.setProperty('padding',`${box.py}px ${box.px}px`,'important');
    img.style.setProperty('object-fit','contain','important');
    img.style.setProperty('object-position','center center','important');
    img.style.setProperty('background','#fff','important');
    img.style.setProperty('border',surface==='product'?'1px solid #E1E6E3':'1px solid rgba(24,212,157,.52)','important');
    img.style.setProperty('border-radius',`${box.r}px`,'important');
    img.style.setProperty('box-shadow',surface==='product'?'none':'0 2px 8px rgba(16,33,27,.055)','important');
    img.style.setProperty('margin','0','important');
    img.style.setProperty('transform','none','important');
    img.style.setProperty('filter','none','important');
  }

  function cornerBackground(data,w,h){
    const pts=[[1,1],[w-2,1],[1,h-2],[w-2,h-2],[Math.floor(w/2),1],[Math.floor(w/2),h-2]];
    const samples=[];
    for(const [x0,y0] of pts){
      const x=clamp(x0,0,w-1),y=clamp(y0,0,h-1),i=(y*w+x)*4;
      samples.push([data[i],data[i+1],data[i+2],data[i+3]]);
    }
    const transparent=samples.filter(p=>p[3]<28).length>=Math.ceil(samples.length*.6);
    if(transparent)return {transparent:true,r:255,g:255,b:255,a:0};
    const opaque=samples.filter(p=>p[3]>180);
    if(!opaque.length)return {transparent:true,r:255,g:255,b:255,a:0};
    const avg=k=>opaque.reduce((s,p)=>s+p[k],0)/opaque.length;
    return {transparent:false,r:avg(0),g:avg(1),b:avg(2),a:avg(3)};
  }

  function trimFromCanvas(canvas){
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)return'';
    const w=canvas.width,h=canvas.height;
    if(w<2||h<2)return'';

    const pixels=ctx.getImageData(0,0,w,h).data;
    const bg=cornerBackground(pixels,w,h);
    let minX=w,minY=h,maxX=-1,maxY=-1,count=0;
    const threshold=22,thresholdSq=threshold*threshold*3;

    for(let y=0;y<h;y++){
      for(let x=0;x<w;x++){
        const i=(y*w+x)*4,a=pixels[i+3];
        if(a<20)continue;
        let visible=true;
        if(!bg.transparent){
          const dr=pixels[i]-bg.r,dg=pixels[i+1]-bg.g,db=pixels[i+2]-bg.b;
          visible=(dr*dr+dg*dg+db*db)>thresholdSq || a<210;
        }
        if(!visible)continue;
        count++;
        if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
      }
    }

    if(!count||maxX<minX||maxY<minY)return'';
    let bw=maxX-minX+1,bh=maxY-minY+1;
    if(bw<Math.max(4,w*.03)||bh<Math.max(4,h*.08))return'';

    const padX=Math.max(2,Math.round(bw*.025));
    const padY=Math.max(2,Math.round(bh*.06));
    minX=Math.max(0,minX-padX);maxX=Math.min(w-1,maxX+padX);
    minY=Math.max(0,minY-padY);maxY=Math.min(h-1,maxY+padY);
    bw=maxX-minX+1;bh=maxY-minY+1;

    if(bw/w>.965 && bh/h>.94)return'';

    const out=document.createElement('canvas');
    out.width=bw;out.height=bh;
    const outCtx=out.getContext('2d');
    if(!outCtx)return'';
    outCtx.drawImage(canvas,minX,minY,bw,bh,0,0,bw,bh);
    return out.toDataURL('image/png');
  }

  function canvasFromDrawable(drawable,nw,nh){
    const maxDim=960,scale=Math.min(1,maxDim/Math.max(nw,nh));
    const w=Math.max(2,Math.round(nw*scale)),h=Math.max(2,Math.round(nh*scale));
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');
    if(!ctx)return null;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(drawable,0,0,w,h);
    return canvas;
  }

  async function computeFromLoadedImage(img){
    if(!img?.naturalWidth||!img?.naturalHeight)return'';
    const canvas=canvasFromDrawable(img,img.naturalWidth,img.naturalHeight);
    return canvas?trimFromCanvas(canvas):'';
  }

  async function computeFromFetch(src){
    if(!isHttp(src)||typeof fetch!=='function')return'';
    const res=await fetch(src,{mode:'cors',cache:'force-cache'});
    if(!res.ok)throw new Error('logo fetch failed');
    const blob=await res.blob();

    if(typeof createImageBitmap==='function'){
      const bmp=await createImageBitmap(blob);
      try{
        const canvas=canvasFromDrawable(bmp,bmp.width,bmp.height);
        return canvas?trimFromCanvas(canvas):'';
      }finally{try{bmp.close?.();}catch(_){}}
    }

    return await new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(blob),im=new Image();
      im.onload=()=>{
        try{
          const c=canvasFromDrawable(im,im.naturalWidth,im.naturalHeight);
          resolve(c?trimFromCanvas(c):'');
        }catch(e){reject(e);}
        finally{URL.revokeObjectURL(url);}
      };
      im.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('logo blob load failed'));};
      im.src=url;
    });
  }

  async function normalize(img){
    if(!img||!img.matches?.(SELECTOR))return;

    applyVisualContract(img);
    const canonical=canonicalFor(img);
    if(!canonical)return;

    const cached=cache.get(canonical);
    if(cached!==undefined){
      img.dataset.ppLogoNormalizedFor=canonical;
      if(cached && img.getAttribute('src')!==cached)img.src=cached;
      applyVisualContract(img);
      return;
    }

    if(pending.has(img))return pending.get(img);

    const task=(async()=>{
      try{
        let trimmed='';
        if(img.complete&&img.naturalWidth){
          try{trimmed=await computeFromLoadedImage(img);}catch(_){trimmed='';}
        }
        if(!trimmed && isHttp(canonical)){
          try{trimmed=await computeFromFetch(canonical);}catch(_){trimmed='';}
        }

        cache.set(canonical,trimmed||'');
        img.dataset.ppLogoNormalizedFor=canonical;

        if(trimmed && canonicalFor(img)===canonical && img.getAttribute('src')!==trimmed){
          img.src=trimmed;
        }
        applyVisualContract(img);
      }catch(_){
        cache.set(canonical,'');
        img.dataset.ppLogoNormalizedFor=canonical;
        applyVisualContract(img);
      }finally{
        pending.delete(img);
      }
    })();

    pending.set(img,task);
    return task;
  }

  function schedule(img){
    if(!img?.matches?.(SELECTOR))return;
    applyVisualContract(img);

    const raw=String(img.getAttribute('src')||'');
    const canonical=canonicalFor(img);
    if(!canonical)return;

    if(raw.startsWith(GENERATED_PREFIX) && img.dataset.ppLogoNormalizedFor===canonical){
      applyVisualContract(img);
      return;
    }

    if(img.complete&&img.naturalWidth)normalize(img);
    else img.addEventListener('load',()=>normalize(img),{once:true});
  }

  function hydrate(root=document){
    const list=[];
    if(root?.matches?.(SELECTOR))list.push(root);
    root?.querySelectorAll?.(SELECTOR).forEach(x=>list.push(x));
    list.forEach(schedule);
  }

  function start(){
    hydrate(document);
    if(typeof MutationObserver==='undefined'||!document.documentElement)return;

    const obs=new MutationObserver(records=>{
      for(const rec of records){
        if(rec.type==='attributes'){
          schedule(rec.target);
          continue;
        }
        for(const n of rec.addedNodes){
          if(n?.nodeType===1)hydrate(n);
        }
      }
    });

    obs.observe(document.documentElement,{
      childList:true,
      subtree:true,
      attributes:true,
      attributeFilter:['src','alt','data-brand','data-discovery-brand']
    });
  }

  window.PricePulseBrandLogo={normalize,hydrate,applyVisualContract};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();

/* ===== ppKit (4 Dec 2026, Admin G/H/I) — SHARED by the site (index.html) and Admin (admin-prices.html); this file is the one
   script both pages load. Linked to: price history (pp_retailer_price_history rows) -> lowest-price series -> Deal Score,
   and the price proof poster (site "Share" button = status/story; Admin "📣 Social posts" = Instagram post + story).
   One copy only: script.js ppHistorySnapshots, premium-v200.js lowestSeries / dealAnalysis / DX_COLOR / ppProof use this. */
window.ppKit=(()=>{
  const DAY=864e5,M=n=>'₹'+Math.round(Number(n)||0).toLocaleString('en-IN');
  /* store / brand logo colours (Deal radar tiles, poster spotlight) */
  const COLOR={samsung:'#1428A0',boat:'#E21B23',philips:'#0B5ED7',dell:'#007DB8',puma:'#1A1A1A',oneplus:'#EB0028',nutripro:'#2EA06E',dotkey:'#B8862B',amazon:'#FF9900',flipkart:'#2874F0',myntra:'#FF3F6C',ajio:'#314F44',croma:'#12A88A',meesho:'#9F2089',tatacliq:'#C2185B',reliance:'#0F5BA8',reliancedigital:'#0F5BA8',vijaysales:'#E31E24',jiomart:'#37765F',nykaa:'#E80071',purplle:'#7B2CBF',aosmith:'#C8102E',adidas:'#1A1A1A',apple:'#616663',asus:'#326955',atomberg:'#F26A1B',campus:'#E8402A',casio:'#C8102E',cetaphil:'#0072BC',hp:'#0096D6',hawkins:'#C8102E',jbl:'#F36F21',kent:'#1E4D9B',lg:'#A50034',minimalist:'#3B3B3B',noise:'#1A1A1A',nothing:'#1A1A1A',oppo:'#1D8F5A',pigeon:'#E1262C',prestige:'#C8102E',sony:'#1A1A1A',thedermaco:'#346D58',whirlpool:'#D99A00',xiaomi:'#FF6900',realme:'#D4A000',vivo:'#415FFF',shopsy:'#5B3FD9'};
  const colorOf=k=>COLOR[k]||COLOR[String(k||'').toLowerCase().replace(/[^a-z0-9]/g,'')]||'';
  /* price maths = engine.js E.kit (one copy for site, Admin and extension) */
  const K=()=>window.__ppEngine&&window.__ppEngine.kit;
  const snapshots=(l,a)=>K()?K().snapshots(l,a):[],lowest=s=>K()?K().lowest(s):[],deal=(s,c,n,v)=>K()?K().deal(s,c,n,v):null,lowDays=(s,p)=>K()?K().lowDays(s,p):0;

  /* ---------- POSTERS (R1 design, LOCKED look). One frame for every format: same green background, PricePulse header,
     verified footer, gold button and colour border, so the feed looks like one system.
     single (R1): d = {name,cat,store,price,priced,next,nextStore,img,tint,score,scoreLabel,series}; fmt 'story' 1080x1920 / 'post' 1080x1350.
     Social formats (Admin "📣 Social posts"): duo (2 picks), trio (3 in a category), cover + slide (top 5 carousel), chart (price drop),
     battle (which store was cheapest), store (one store's lowest-price day). Only verified prices; no store logos (names only). */
  const W=1080,GOLD='#E8B954',MINT='#18D49D',GINK='#2A1E05';
  const BODY='Manrope,system-ui,sans-serif',DISP='Sora,Manrope,system-ui,sans-serif';
  const LAY={
    story:{H:1920,kick:228,l1:366,hmax:136,sub:100,subF:34,CY:1190,R:320,ph:440,seal:[210,875,1],score:[632,1392],name:1580,nameF:46,row:1610,rowH:112,foot:1808,btn:1780},
    post:{H:1350,kick:206,l1:318,hmax:112,sub:78,subF:30,CY:790,R:225,ph:310,seal:[190,640,.78],score:[640,930],name:1098,nameF:42,row:1118,rowH:96,foot:1262,btn:1236}
  };
  const WORDS=[[/iphone|smartphone|\bphones?\b|\bmobiles?\b/,'phone'],[/laptop|macbook|notebook/,'laptop'],[/\btv\b|television/,'TV'],[/tablet|\bipad\b/,'tablet'],[/earbuds|\bbuds\b|earphone/,'earbuds'],[/headphone/,'headphones'],[/watch/,'watch'],[/shoe|sneaker|footwear/,'shoes']];
  const hx=h=>{const v=String(h||'').replace('#','');return v.length===6?[0,2,4].map(i=>parseInt(v.slice(i,i+2),16)):null;};
  const mix=(h,base,t)=>{const a=hx(h)||[46,160,110],b=hx(base);return `rgb(${a.map((x,i)=>Math.round(x*(1-t)+b[i]*t)).join(',')})`;};
  const load=src=>new Promise(r=>{if(!src)return r(null);const i=new Image();i.crossOrigin='anonymous';i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src;});
  const wordOf=d=>(WORDS.find(([re])=>re.test(`${d.cat||''} ${d.name||''}`.toLowerCase()))||[0,'product'])[1];
  const gapOf=d=>{const g=d.next>d.price?Math.round(d.next-d.price):0;return g>=Math.max(50,d.price*0.01)?g:0;};
  function facts(d){
    const gap=gapOf(d),days=lowDays(d.series,d.price);let f;
    if(gap)f={kick:'SMART BUY ALERT',gap,l1:[[`Same ${wordOf(d)}.`]],l2:[[M(gap),1],[' less.']],sub:[['Found the lowest price of '],[`${d.priced} stores`,1],[' on PricePulse.']],stk:[`-${M(gap)}`,`VS ${String(d.nextStore).toUpperCase()}`]};
    else if(days)f={kick:'PRICE DROP ALERT',days,l1:[['Lowest price']],l2:[['in '],[`${days} days`,1],['.']],sub:[['Lowest verified price on '],['PricePulse',1],['.']],stk:['LOWEST',`IN ${days} DAYS`]};
    else f={kick:'VERIFIED PRICE',l1:[['Best price.']],l2:[['Verified.',1]],sub:d.priced>1?[['Checked across '],[`${d.priced} stores`,1],[' on PricePulse.']]:[['Price checked by '],['PricePulse',1],['.']],stk:null};
    /* kicker follows the Deal Score (same bands as the product page); "Lowest price in N days" keeps PRICE DROP ALERT */
    if(d.score>0&&f.kick!=='PRICE DROP ALERT')f.kick=d.score>=80?'SMART BUY ALERT':d.score>=60?'GOOD PRICE ALERT':d.score>=40?'FAIR PRICE TODAY':'CHEAPEST STORE TODAY';
    return f;
  }
  /* one short fact for a small card: store gap > lowest in N days > Deal Score */
  const chipOf=d=>{const g=gapOf(d),n=lowDays(d.series,d.price);return g?`${M(g)} less vs ${d.nextStore}`:n?`Lowest in ${n} days`:d.score?`Deal Score ${d.score}`:'Verified price';};
  function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
  function foil(c,x0,y0,x1,y1){const g=c.createLinearGradient(x0,y0,x1,y1);[[0,'#E8B954'],[.3,'#8A6514'],[.52,'#F8E9C8'],[.76,'#E8B954'],[1,'#E8B954']].forEach(([o,k])=>g.addColorStop(o,k));return g;}
  function goldText(c,y,size){const g=c.createLinearGradient(0,y-size,0,y);g.addColorStop(0,'#FFF6DF');g.addColorStop(.45,'#E8B954');g.addColorStop(.8,'#E8B954');g.addColorStop(1,'#F8E9C8');return g;}
  /* parts = [[text, gold?]...] on one line; returns width */
  function parts(c,arr,x,y,font,white,gold){c.font=font;const w=arr.reduce((a,[t])=>a+c.measureText(t).width,0);let px=x;for(const [t,g] of arr){c.fillStyle=g?gold:white;c.fillText(t,px,y);px+=c.measureText(t).width;}return w;}
  function fit(c,arr,weight,size,fam,maxW,min){let s=size;c.font=`${weight} ${s}px ${fam}`;while(s>min&&arr.reduce((a,[t])=>a+c.measureText(t).width,0)>maxW){s-=4;c.font=`${weight} ${s}px ${fam}`;}return s;}
  const sp=(c,v)=>{try{c.letterSpacing=v;}catch(_){}};
  /* text cut to a width (with …) */
  function clip(c,t,maxW){let s=String(t||'');if(c.measureText(s).width<=maxW)return s;while(s.length>3&&c.measureText(s+'…').width>maxW)s=s.slice(0,-1);return s.trimEnd().replace(/\W+$/,'')+'…';}
  /* up to n lines in a width */
  function lines(c,t,maxW,n){const w=String(t||'').split(/\s+/),out=[];let ln='';for(const x of w){const tr=ln?ln+' '+x:x;if(c.measureText(tr).width>maxW&&ln){out.push(ln);ln=x;if(out.length===n)break;}else ln=tr;}if(out.length<n&&ln)out.push(ln);
    if(out.length===n&&out.join(' ').length<w.join(' ').length)out[n-1]=clip(c,out[n-1]+' …',maxW);return out;}
  async function fonts(){try{await Promise.all(['900 120px Sora','800 40px Sora','800 40px Manrope','700 40px Manrope','600 30px Manrope'].map(x=>document.fonts.load(x)));}catch(_){}}
  /* ---- the frame: background + light (+ rays around cx,cy), header, footer, border ---- */
  function bgPaint(c,HH,CX,CY,k){
    const rad=(x,y,r,col)=>{const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,W,HH);};
    const bg=c.createLinearGradient(0,0,W*.7,HH);bg.addColorStop(0,'#10211B');bg.addColorStop(.55,'#10211B');bg.addColorStop(1,'#10211B');c.fillStyle=bg;c.fillRect(0,0,W,HH);
    rad(1000,0,760,'rgba(24,212,157,.45)');rad(0,HH,860*HH/1920,'rgba(232,185,84,.24)');rad(CX,CY,720*k,'rgba(24,212,157,.28)');
    const rg=c.createRadialGradient(CX,CY,60,CX,CY,1150);rg.addColorStop(0,'rgba(24,212,157,.06)');rg.addColorStop(1,'rgba(24,212,157,0)');c.fillStyle=rg;
    for(let i=0;i<30;i++){const a=i*Math.PI/15;c.beginPath();c.moveTo(CX,CY);c.arc(CX,CY,1150,a,a+Math.PI/45);c.closePath();c.fill();}
    for(const [x,y,r,o] of [[880,700,4,.9],[930,820,2.5,.7],[180,1180,3,.7],[860,1080,2,.6],[240,1380,2.5,.8],[960,1300,3,.6],[140,640,2,.5]]){
      c.save();c.globalAlpha=o;c.shadowColor='rgba(232,185,84,.8)';c.shadowBlur=18;c.fillStyle='#E8B954';c.beginPath();c.arc(x,y*HH/1920,r,0,7);c.fill();c.restore();}
    c.textBaseline='alphabetic';
  }
  /* header: brand = site header (.brand-copy): "Price" white + "Pulse" #18D49D, tagline as wide as the wordmark */
  function header(c,logo){
    if(logo){c.fillStyle='#10211B';rr(c,72,72,56,56,14);c.fill();c.drawImage(logo,78,78,44,44);}
    const lx=logo?144:72;sp(c,'-2px');c.font=`800 44px ${DISP}`;c.fillStyle='#fff';c.fillText('Price',lx,108);
    const pw0=c.measureText('Price').width;c.fillStyle='#18D49D';c.fillText('Pulse',lx+pw0,108);
    const bw0=c.measureText('PricePulse').width-2;sp(c,'0px');
    const tl='RIGHT PRICE, RIGHT CHOICE';let ts=16;c.font=`800 ${ts}px ${BODY}`;while(c.measureText(tl).width>bw0&&ts>10){ts--;c.font=`800 ${ts}px ${BODY}`;}
    sp(c,`${Math.max(0,(bw0-c.measureText(tl).width)/(tl.length-1))}px`);c.fillStyle='rgba(255,255,255,.88)';c.fillText(tl,lx+1,134);sp(c,'0px');
    c.font=`800 24px ${BODY}`;const vt='✓ Verified price',vw=c.measureText(vt).width+48;
    c.fillStyle='rgba(24,212,157,.12)';rr(c,W-72-vw,74,vw,58,29);c.fill();c.strokeStyle='rgba(24,212,157,.5)';c.lineWidth=1.5;c.stroke();
    c.fillStyle=MINT;c.fillText(vt,W-72-vw+24,112);
  }
  function footer(c,foot,btn,note){
    const dt=new Date().toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
    c.font=`800 30px ${BODY}`;const ct='Find yours on price-pulse.in',cw=c.measureText(ct).width+68;
    c.fillStyle='#E1E6E3';c.font=`700 26px ${BODY}`;c.fillText(clip(c,note||'✓ Verified store prices',W-144-cw-24),72,foot);c.fillStyle='#B1B7B5';c.font=`600 24px ${BODY}`;c.fillText(`Checked ${dt}`,72,foot+34);
    c.font=`800 30px ${BODY}`;
    c.save();c.shadowColor='rgba(232,185,84,.35)';c.shadowBlur=30;c.shadowOffsetY=14;const cg=c.createLinearGradient(W-72-cw,0,W-72,0);cg.addColorStop(0,'#E8B954');cg.addColorStop(.5,'#E8B954');cg.addColorStop(1,GOLD);
    c.fillStyle=cg;rr(c,W-72-cw,btn,cw,76,38);c.fill();c.restore();c.fillStyle=GINK;c.fillText(ct,W-72-cw+34,btn+49);
  }
  /* frame = one line, same colours as the Compare tray border (.ppx-cmp-in) */
  function border(c,HH){const fg=c.createLinearGradient(0,0,W,0);[[0,'#E5484D'],[.25,'#E8B954'],[.5,'#E8B954'],[.75,'#18D49D'],[1,'#148362']].forEach(([o,kq])=>fg.addColorStop(o,kq));
    c.strokeStyle=fg;c.lineWidth=10;rr(c,5,5,W-10,HH-10,43);c.stroke();}
  /* kicker + 2-line headline (white + gold parts) + mint underline under the last word; returns y of line 2 */
  function headline(c,kick,l1,l2,y1,hmax,kickY){
    sp(c,'8px');c.fillStyle='#E8B954';c.font=`800 28px ${BODY}`;c.fillText(kick,72,kickY);sp(c,'0px');
    const hs=Math.min(fit(c,l1,900,hmax,DISP,936,60),fit(c,l2,900,hmax,DISP,936,60));
    sp(c,`${-hs*0.045}px`);parts(c,l1,68,y1,`900 ${hs}px ${DISP}`,'#fff',goldText(c,y1,hs));
    const y2=y1+Math.round(hs);const w2=parts(c,l2,68,y2,`900 ${hs}px ${DISP}`,'#fff',goldText(c,y2,hs));sp(c,'0px');
    const last=l2[l2.length-1][0].trim();
    if(last.length>2){c.font=`900 ${hs}px ${DISP}`;sp(c,`${-hs*0.045}px`);const lw=c.measureText(last).width;sp(c,'0px');
      const ug=c.createLinearGradient(68+w2-lw,0,68+w2,0);ug.addColorStop(0,'#18D49D');ug.addColorStop(1,MINT);c.fillStyle=ug;rr(c,68+w2-lw+4,y2+hs*.16,Math.max(40,lw-34),hs*.1,hs*.05);c.fill();}
    return y2;
  }
  /* spotlight circle + photo (multiply), tint = very light shade of a store colour (max 14%), else white */
  function spot(c,CX,CY,R,tint,photo,ph,glow){
    const k=R/320;
    c.save();c.shadowColor='rgba(0,0,0,.55)';c.shadowBlur=140*k;c.shadowOffsetY=70*k;c.fillStyle='#E1E6E3';c.beginPath();c.arc(CX,CY,R,0,7);c.fill();c.restore();
    if(glow!==false)for(const [w,a] of [[40,.05],[18,.10]]){c.strokeStyle=`rgba(24,212,157,${a})`;c.lineWidth=w*2*k;c.beginPath();c.arc(CX,CY,R+w*k/2+1,0,7);c.stroke();}
    const sw=t=>tint?mix(tint,'#FFFFFF',t):null;
    const sg=c.createRadialGradient(CX,CY-30*k,0,CX,CY,R);sg.addColorStop(0,sw(.97)||'#fff');sg.addColorStop(.58,sw(.94)||'#fff');sg.addColorStop(.78,sw(.9)||'#F6F8F7');sg.addColorStop(1,sw(.86)||'#E1E6E3');
    c.fillStyle=sg;c.beginPath();c.arc(CX,CY,R,0,7);c.fill();
    if(photo){c.save();c.beginPath();c.arc(CX,CY,R-6*Math.max(.5,k),0,7);c.clip();c.globalCompositeOperation='multiply';
      const s=Math.min(ph/photo.width,ph/photo.height),w=photo.width*s,h=photo.height*s;c.drawImage(photo,CX-w/2,CY-h/2,w,h);c.restore();}
    c.strokeStyle=foil(c,CX-R,CY-R,CX+R,CY+R);c.lineWidth=Math.max(2,3*k);c.beginPath();c.arc(CX,CY,R,0,7);c.stroke();
  }
  /* small Deal Score ring */
  function ring(c,x,y,r,score){c.lineWidth=Math.max(4,r*.2);c.strokeStyle='rgba(255,255,255,.14)';c.beginPath();c.arc(x,y,r,0,7);c.stroke();
    c.strokeStyle=score>=60?MINT:score>=40?'#E8B954':'#E5484D';c.beginPath();c.arc(x,y,r,-Math.PI/2,-Math.PI/2+Math.PI*2*score/100);c.stroke();
    c.fillStyle='#fff';c.font=`900 ${Math.round(r*.85)}px ${DISP}`;c.textAlign='center';c.fillText(String(score),x,y+r*.3);c.textAlign='left';}
  /* glass card */
  function glass(c,x,y,w,h,r){const gg=c.createLinearGradient(x,0,x+w,0);gg.addColorStop(0,'rgba(255,255,255,.10)');gg.addColorStop(1,'rgba(255,255,255,.04)');c.fillStyle=gg;rr(c,x,y,w,h,r);c.fill();c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=1;c.stroke();}
  /* gold pill with dark text */
  function goldPill(c,x,y,t,size,align){c.font=`900 ${size}px ${BODY}`;const w=c.measureText(t).width+size*1.3,h=size*1.9,x0=align==='right'?x-w:align==='center'?x-w/2:x;
    c.fillStyle=foil(c,x0,y,x0+w,y+h);rr(c,x0,y,w,h,h/2);c.fill();c.fillStyle=GINK;c.fillText(t,x0+size*.65,y+h*.68);return w;}
  function mintPill(c,x,y,t,size){c.font=`800 ${size}px ${BODY}`;const w=c.measureText(t).width+size*1.2,h=size*1.8;c.fillStyle='rgba(24,212,157,.14)';rr(c,x,y,w,h,h/2);c.fill();c.strokeStyle='rgba(24,212,157,.45)';c.lineWidth=1.5;c.stroke();c.fillStyle=MINT;c.fillText(t,x+size*.6,y+h*.68);return w;}
  /* start a canvas with the frame painted; returns {cv,c,end()} */
  async function frame(HH,cx,cy,k){
    await fonts();const logo=await load('logo-icon.png?v=22');
    const cv=document.createElement('canvas');cv.width=W;cv.height=HH;const c=cv.getContext('2d');sp(c,'0px');
    c.save();rr(c,0,0,W,HH,48);c.clip();bgPaint(c,HH,cx,cy,k);header(c,logo);
    return {cv,c,end(note){footer(c,HH-88,HH-114,note);border(c,HH);c.restore();return cv;}};
  }

  /* ===== 1. single product (R1, LOCKED) ===== */
  async function draw(d,fmt){
    const L=LAY[fmt]||LAY.story,HH=L.H,f=facts(d);
    const photo=await load(d.img);
    const {cv,c}=await frame(HH,540,L.CY,L.R/320);
    const CX=540,CY=L.CY,R=L.R;
    const y2=headline(c,f.kick,f.l1,f.l2,L.l1,L.hmax,L.kick);
    parts(c,f.sub,72,y2+L.sub,`600 ${L.subF}px ${BODY}`,'#E1E6E3','#FFFFFF');
    spot(c,CX,CY,R,d.tint,photo,L.ph);
    /* gold seal */
    if(f.stk){const [sx,sy,sc]=L.seal;c.save();c.translate(sx,sy);c.scale(sc,sc);c.rotate(-12*Math.PI/180);c.shadowColor='rgba(0,0,0,.4)';c.shadowBlur=30;c.shadowOffsetY=18;
      c.fillStyle=foil(c,-120,-120,120,120);c.beginPath();for(let i=0;i<48;i++){const a=Math.PI*2*i/48,r=i%2?117:130;c.lineTo(r*Math.cos(a),r*Math.sin(a));}c.closePath();c.fill();
      c.shadowColor='transparent';c.setLineDash([5,8]);c.strokeStyle='rgba(138,101,20,.35)';c.lineWidth=2;c.beginPath();c.arc(0,0,100,0,7);c.stroke();c.setLineDash([]);
      c.fillStyle=GINK;c.textAlign='center';let bs=52;c.font=`900 ${bs}px ${DISP}`;while(c.measureText(f.stk[0]).width>180&&bs>28){bs-=2;c.font=`900 ${bs}px ${DISP}`;}c.fillText(f.stk[0],0,8);
      sp(c,'1px');let ss=25;c.font=`900 ${ss}px ${BODY}`;while(c.measureText(f.stk[1]).width>176&&ss>16){ss--;c.font=`900 ${ss}px ${BODY}`;}c.fillText(f.stk[1],0,44);sp(c,'0px');c.textAlign='left';c.restore();}
    /* deal score (ring colour = site: 60+ mint, 40-59 amber, <40 red) */
    if(d.score>0){const [bx,by]=L.score,bw=376,bh=112;c.save();c.shadowColor='rgba(0,0,0,.4)';c.shadowBlur=36;c.shadowOffsetY=16;c.fillStyle='#10211B';rr(c,bx,by,bw,bh,56);c.fill();c.restore();
      c.strokeStyle=GOLD;c.lineWidth=2.5;rr(c,bx,by,bw,bh,56);c.stroke();ring(c,bx+56,by+56,38,d.score);
      sp(c,'3px');c.fillStyle='#C6CAC9';c.font=`800 19px ${BODY}`;c.fillText('DEAL SCORE',bx+112,by+46);sp(c,'0px');
      c.fillStyle='#fff';c.font=`800 29px ${BODY}`;c.fillText(d.scoreLabel||'',bx+112,by+82,bw-130);}
    /* name + price row */
    c.textAlign='center';let ns=L.nameF;c.font=`800 ${ns}px ${BODY}`;let nm=d.name;
    while(c.measureText(nm).width>936&&ns>L.nameF-12){ns-=2;c.font=`800 ${ns}px ${BODY}`;}
    while(c.measureText(nm).width>936&&nm.length>8)nm=nm.slice(0,-2).trimEnd();if(nm!==d.name)nm=nm.replace(/\W+$/,'')+'…';
    c.fillStyle='#fff';c.fillText(nm,CX,L.name);c.textAlign='left';
    const q=L.rowH/112;
    const row=[[d.store+'  ',0,`700 ${Math.round(34*q)}px ${BODY}`,'#E1E6E3'],[M(d.price),1,`900 ${Math.round(60*q)}px ${DISP}`,'#fff']];
    if(f.gap&&f.kick==='SMART BUY ALERT')row.push(['   '+d.nextStore+' '+M(d.next),2,`700 ${Math.round(30*q)}px ${BODY}`,'#BCC1BF']);
    let tw=0;for(const r of row){c.font=r[2];tw+=c.measureText(r[0]).width;}
    const rsc=tw>W-200?(W-200)/tw:1,pw=Math.min(W-144,Math.max(560,tw*rsc+80)),px0=CX-pw/2;
    glass(c,px0,L.row,pw,L.rowH,L.rowH/2);
    const base=L.row+L.rowH*.66;let rx2=CX-tw*rsc/2;
    for(const [t,kk,fnt,col] of row){c.font=fnt.replace(/(\d+)px/,(m0,n0)=>Math.round(n0*rsc)+'px');c.fillStyle=col;c.fillText(t,rx2,base);const tw2=c.measureText(t).width;
      if(kk===2){const lead=c.measureText('   ').width;c.fillRect(rx2+lead,base-8*q,tw2-lead,3);}rx2+=tw2;}
    footer(c,L.foot,L.btn);border(c,HH);c.restore();
    return cv;
  }

  /* small product card used by duo / store: photo circle, name (2 lines), store + price, one fact */
  function card(c,x,y,w,h,d,photo,opt={}){
    glass(c,x,y,w,h,32);if(opt.edge){c.strokeStyle=opt.edge;c.lineWidth=2;rr(c,x,y,w,h,32);c.stroke();}
    const nF=opt.nameF||32,pF=opt.priceF||52,sF=opt.storeF||26,nl=h>=420?2:1;
    const need=nF*1.22*nl+(opt.hideStore?0:sF+10)+pF+8+16+38+18,R=Math.max(40,Math.min(w*.27,(h-need-22)/2)),cx=x+w/2,cy=y+Math.max(22,(h-need-2*R)/2)+R;
    spot(c,cx,cy,R,d.tint,photo,R*1.38,false);
    if(d.score>=60)ring(c,x+w-48,y+48,24,d.score);
    c.textAlign='center';c.fillStyle='#fff';c.font=`800 ${nF}px ${BODY}`;
    let ny=cy+R+nF+12;for(const ln of lines(c,d.name,w-44,nl)){c.fillText(ln,cx,ny);ny+=nF*1.22;}ny-=nF*1.22;
    if(!opt.hideStore){ny+=sF+10;c.font=`700 ${sF}px ${BODY}`;c.fillStyle='#C6CAC9';c.fillText(d.store,cx,ny);}
    ny+=pF+8;c.fillStyle='#fff';c.font=`900 ${pF}px ${DISP}`;c.fillText(M(d.price),cx,ny);
    c.textAlign='left';c.font=`800 22px ${BODY}`;const ch=clip(c,opt.chip||chipOf(d),w-60);
    const cw=c.measureText(ch).width+32;c.fillStyle='rgba(232,185,84,.16)';rr(c,cx-cw/2,ny+16,cw,38,19);c.fill();c.fillStyle='#E8B954';c.fillText(ch,cx-cw/2+16,ny+42);
  }
  /* ===== 2. two picks ===== */
  async function duo(list,fmt){
    const L=LAY[fmt]||LAY.post,HH=L.H,[a,b]=list,cap=priceCap(Math.max(a.price,b.price)),sameW=wordOf(a)===wordOf(b)&&wordOf(a)!=='product';
    const ph=await Promise.all([load(a.img),load(b.img)]);
    const {cv,c,end}=await frame(HH,540,HH*.6,.8);
    const y2=headline(c,"TODAY'S 2 PICKS",[[`2 smart ${sameW?wordOf(a)+(wordOf(a).endsWith('s')?'':'s'):'buys'}`]],[['under '],[M(cap),1],['.']],L.l1,L.hmax,L.kick);
    parts(c,[['Verified prices, '],['side by side',1],['.']],72,y2+L.sub,`600 ${L.subF}px ${BODY}`,'#E1E6E3','#FFFFFF');
    const top=y2+L.sub+50,h=HH-200-top;card(c,72,top,456,h,a,ph[0]);card(c,552,top,456,h,b,ph[1]);
    c.save();c.font=`900 34px ${DISP}`;c.fillStyle=GINK;c.beginPath();c.arc(540,top+h*.38,40,0,7);c.fillStyle=foil(c,500,top,580,top+80);c.fill();c.fillStyle=GINK;c.textAlign='center';c.fillText('VS',540,top+h*.38+12);c.restore();
    return end();
  }
  /* ===== 3. three in a category ===== */
  async function trio(list,title,fmt){
    const L=LAY[fmt]||LAY.post,HH=L.H,ph=await Promise.all(list.map(x=>load(x.img)));
    const {cv,c,end}=await frame(HH,540,HH*.6,.8);
    const y2=headline(c,'3 DEALS TODAY',[[`3 ${title}`]],[['deals '],['today',1],['.']],L.l1,L.hmax,L.kick);
    const top=y2+70,gap=22,h=Math.min(fmt==='story'?330:250,(HH-200-top-gap*2)/3);
    list.slice(0,3).forEach((d,i)=>{const y=top+i*(h+gap);glass(c,72,y,936,h,32);
      const R=h*.36;spot(c,72+30+R,y+h/2,R,d.tint,ph[i],R*1.38,false);
      const tx=72+60+R*2+10,tw=936-(tx-72)-40;
      c.fillStyle='#E8B954';c.font=`900 26px ${DISP}`;c.fillText(`0${i+1}`,tx,y+h*.27);
      c.fillStyle='#fff';c.font=`800 30px ${BODY}`;let ny=y+h*.27+40;for(const ln of lines(c,d.name,tw-20,2)){c.fillText(ln,tx,ny);ny+=34;}
      c.font=`900 46px ${DISP}`;c.fillText(M(d.price),tx,y+h-24);const pw=c.measureText(M(d.price)).width;
      c.font=`700 26px ${BODY}`;c.fillStyle='#C6CAC9';c.fillText(' on '+d.store,tx+pw+6,y+h-26);
      c.font=`800 22px ${BODY}`;const ch=clip(c,chipOf(d),300),cw=c.measureText(ch).width+32;c.fillStyle='rgba(232,185,84,.16)';rr(c,1008-30-cw,y+22,cw,38,19);c.fill();c.fillStyle='#E8B954';c.fillText(ch,1008-30-cw+16,y+48);});
    return end();
  }
  /* ===== 4. top 5 carousel: cover + one slide per product (slide = single poster + "n/5" pill) ===== */
  async function cover(list,fmt){
    const L=LAY[fmt]||LAY.post,HH=L.H,n=list.length;
    const {cv,c,end}=await frame(HH,540,HH*.62,.8);
    const y2=headline(c,`TOP ${n} DEALS TODAY`,[[`${n} verified`]],[['deals '],['today',1],['.']],L.l1,L.hmax,L.kick);
    const top=y2+80,rowH=Math.min(fmt==='story'?170:118,(HH-230-top)/n);
    list.forEach((d,i)=>{const y=top+i*rowH;glass(c,72,y,936,rowH-16,(rowH-16)/2);
      c.fillStyle=foil(c,92,y,152,y+60);c.beginPath();c.arc(72+50,y+(rowH-16)/2,30,0,7);c.fill();c.fillStyle=GINK;c.font=`900 30px ${DISP}`;c.textAlign='center';c.fillText(String(i+1),122,y+(rowH-16)/2+11);c.textAlign='left';
      c.font=`900 40px ${DISP}`;const pt=M(d.price),pw=c.measureText(pt).width;c.fillStyle='#fff';c.fillText(pt,1008-36-pw,y+(rowH-16)/2+14);
      c.font=`800 30px ${BODY}`;c.fillStyle='#fff';c.fillText(clip(c,d.name,936-200-pw-40),180,y+(rowH-16)/2-2);
      c.font=`700 22px ${BODY}`;c.fillStyle='#C6CAC9';c.fillText(clip(c,`${d.store} · ${chipOf(d)}`,936-200-pw-40),180,y+(rowH-16)/2+30);});
    c.font=`800 28px ${BODY}`;c.fillStyle=MINT;c.textAlign='right';c.fillText('Swipe for each deal  →',1008,top+n*rowH+26);c.textAlign='left';
    return end();
  }
  async function slide(d,i,n,fmt){const cv=await draw(d,fmt),c=cv.getContext('2d');c.save();rr(c,0,0,W,cv.height,48);c.clip();
    c.font=`900 26px ${BODY}`;const t=`${i}/${n}`,w=c.measureText(t).width+36;c.fillStyle='rgba(16,33,27,.85)';rr(c,W-72-w,152,w,44,22);c.fill();c.strokeStyle=GOLD;c.lineWidth=2;c.stroke();c.fillStyle='#E8B954';c.fillText(t,W-72-w+18,182);c.restore();return cv;}
  /* ===== 5. price drop chart (lowest verified price per check) ===== */
  async function chart(d,fmt){
    const L=LAY[fmt]||LAY.post,HH=L.H,s=(d.series||[]).slice(-40),first=s[0]?.price||d.price,drop=Math.max(0,Math.round(first-d.price));
    const days=s.length?Math.max(1,Math.round((Date.now()-s[0].time)/864e5)):0,photo=await load(d.img);
    const {cv,c,end}=await frame(HH,540,HH*.55,.8);
    const y2=drop?headline(c,'PRICE DROP ALERT',[['Down '],[M(drop),1]],[['in '],[`${days} days`,1],['.']],L.l1,L.hmax,L.kick)
      :headline(c,'PRICE WATCH',[['Steady at']],[[M(d.price),1],['.']],L.l1,L.hmax,L.kick);
    parts(c,[[d.name.length>46?d.name.slice(0,44).trimEnd()+'…':d.name]],72,y2+L.sub,`700 ${L.subF}px ${BODY}`,'#E1E6E3','#fff');
    const gx=72,gy=y2+L.sub+50,gw=936,gh=fmt==='story'?760:Math.max(380,HH-200-gy-150);glass(c,gx,gy,gw,gh,32);
    const px0=gx+40,px1=gx+gw-40,py0=gy+70,py1=gy+gh-60,pts=[...s.map(x=>[x.time,x.price]),[Date.now(),d.price]];
    const t0=pts[0][0],t1=pts[pts.length-1][0]||t0+1,ps=pts.map(p=>p[1]),mn=Math.min(...ps),mx=Math.max(...ps),pad=(mx-mn)*.15||mx*.05;
    const X=t=>px0+(px1-px0)*((t-t0)/Math.max(1,t1-t0)),Y=v=>py1-(py1-py0)*((v-(mn-pad))/((mx+pad)-(mn-pad)));
    c.strokeStyle='rgba(255,255,255,.08)';c.lineWidth=1;for(let i=0;i<4;i++){const yy=py0+(py1-py0)*i/3;c.beginPath();c.moveTo(px0,yy);c.lineTo(px1,yy);c.stroke();}
    const ar=c.createLinearGradient(0,py0,0,py1);ar.addColorStop(0,'rgba(24,212,157,.30)');ar.addColorStop(1,'rgba(24,212,157,0)');
    c.beginPath();pts.forEach(([t,v],i)=>{const x=X(t),y=Y(v);if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.lineTo(X(t1),py1);c.lineTo(X(t0),py1);c.closePath();c.fillStyle=ar;c.fill();
    c.beginPath();pts.forEach(([t,v],i)=>{const x=X(t),y=Y(v);if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.strokeStyle=MINT;c.lineWidth=6;c.lineJoin='round';c.stroke();
    const lx=X(t1),ly=Y(d.price);c.save();c.shadowColor='rgba(232,185,84,.9)';c.shadowBlur=24;c.fillStyle='#E8B954';c.beginPath();c.arc(lx,ly,13,0,7);c.fill();c.restore();
    c.font=`900 30px ${DISP}`;c.fillStyle='#fff';c.textAlign='right';c.fillText(M(d.price),lx-6,ly-28);c.textAlign='left';
    c.font=`700 22px ${BODY}`;c.fillStyle='#B1B7B5';c.fillText(`High ${M(mx)}`,px0,py0-26);
    const fd=t=>new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'});c.fillText(fd(t0),px0,py1+40);c.textAlign='right';c.fillText('Today',px1,py1+40);c.textAlign='left';
    if(photo){const R=86;spot(c,gx+gw-R-26,gy-R*.35,R,d.tint,photo,R*1.38,false);}
    const ry=gy+gh+24;glass(c,72,ry,936,92,46);c.font=`700 30px ${BODY}`;c.fillStyle='#E1E6E3';const st=d.store+'  ',sw=c.measureText(st).width;c.font=`900 50px ${DISP}`;const pw=c.measureText(M(d.price)).width;
    let x=540-(sw+pw)/2;c.font=`700 30px ${BODY}`;c.fillText(st,x,ry+60);c.font=`900 50px ${DISP}`;c.fillStyle='#fff';c.fillText(M(d.price),x+sw,ry+63);
    return end('✓ Admin-verified price history');
  }
  /* ===== 6. store battle: which store was cheapest on how many products today ===== */
  async function battle(st,fmt){
    const L=LAY[fmt]||LAY.post,HH=L.H,top1=st.rows[0];
    const {cv,c,end}=await frame(HH,540,HH*.6,.8);
    const y2=headline(c,'STORE BATTLE TODAY',[[`${top1.store} won`]],[[`${top1.wins} of ${st.total}`,1],['.']],L.l1,L.hmax,L.kick);
    parts(c,[['Cheapest store on '],[`${st.total} products`,1],[' we checked today.']],72,y2+L.sub,`600 ${L.subF}px ${BODY}`,'#E1E6E3','#fff');
    const rows=st.rows.slice(0,5),top=y2+L.sub+60,rh=Math.min(fmt==='story'?170:128,(HH-220-top)/rows.length),mxw=Math.max(...rows.map(r=>r.wins));
    rows.forEach((r,i)=>{const y=top+i*rh;glass(c,72,y,936,rh-18,(rh-18)/2);const col=colorOf(r.store)||'#18D49D';
      c.fillStyle=i?'#C6CAC9':'#E8B954';c.font=`900 30px ${DISP}`;c.fillText(String(i+1),104,y+(rh-18)/2+11);
      c.fillStyle='#fff';c.font=`800 32px ${BODY}`;c.fillText(clip(c,r.store,250),150,y+(rh-18)/2+12);
      const bx=420,bw=440,bh=26,by=y+(rh-18)/2-bh/2;c.fillStyle='rgba(255,255,255,.08)';rr(c,bx,by,bw,bh,13);c.fill();
      const g=c.createLinearGradient(bx,0,bx+bw,0);g.addColorStop(0,mix(col,'#FFFFFF',.35));g.addColorStop(1,col);c.fillStyle=g;rr(c,bx,by,Math.max(bh,bw*r.wins/mxw),bh,13);c.fill();
      c.fillStyle='#fff';c.font=`900 34px ${DISP}`;c.textAlign='right';c.fillText(String(r.wins),1008-34,y+(rh-18)/2+12);c.textAlign='left';});
    return end(`✓ ${st.total} products, verified prices`);
  }
  /* ===== 7. one store's day: products where this store has the lowest verified price (store colour accent, name only) ===== */
  async function storeDay(store,list,fmt){
    const L=LAY[fmt]||LAY.post,HH=L.H,col=colorOf(store),n=Math.min(4,list.length),ph=await Promise.all(list.slice(0,n).map(x=>load(x.img)));
    const {cv,c,end}=await frame(HH,540,HH*.6,.8);
    const y2=headline(c,`${store.toUpperCase()} LOWEST TODAY`,[[`${list.length} deals where`]],[[store,1],[' wins.']],L.l1,L.hmax,L.kick);
    const top=y2+70,gap=24,cw=(936-gap)/2,ch=(HH-200-top-gap)/2;
    list.slice(0,n).forEach((d,i)=>card(c,72+(i%2)*(cw+gap),top+Math.floor(i/2)*(ch+gap),cw,ch,{...d,tint:col||d.tint},ph[i],{nameF:26,priceF:42,storeF:22,hideStore:true,edge:col?mix(col,'#10211B',.35):'',chip:gapOf(d)?`${M(gapOf(d))} less vs ${d.nextStore}`:chipOf(d)}));
    return end(`✓ Lowest on ${store}`);
  }
  const priceCap=p=>{const steps=[500,1000,1500,2000,2500,3000,5000,7500,10000,15000,20000,25000,30000,40000,50000,60000,75000,100000,150000,200000];return steps.find(s=>s>=p)||Math.ceil(p/50000)*50000;};
  return {DAY,M,COLOR,colorOf,snapshots,lowest,deal,lowDays,poster:{facts,draw,gapOf,wordOf,chipOf,priceCap,duo,trio,cover,slide,chart,battle,storeDay}};
})();

/* 6 Dec 2026 - ONE dropdown rule for the whole site + Admin (this file is loaded by both): the arrow sits inside the box with space
   on the right, never touching the border (Mac Chrome draws the native arrow on the edge). New dropdowns get it automatically.
   Dropdowns with their own arrow (.ppg-sortbox, .ppx-dl-selects) keep theirs. */
(function(){try{if(document.getElementById('ppSelectArrow'))return;const st=document.createElement('style');st.id='ppSelectArrow';
st.textContent=`select:not([multiple]):not([size]):not(.ppg-sortbox select):not(.ppx-dl-selects select){-webkit-appearance:none!important;appearance:none!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23364942' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 14px center!important;background-size:14px 14px!important;padding-right:40px!important;text-overflow:ellipsis}select::-ms-expand{display:none}`;
(document.head||document.documentElement).appendChild(st);}catch(_){}})();
