/* PricePulse V260 — "Product details" block on the product page and the Find page.
   Data: pp_ext_details_public(product_id) (extension-v4.sql). Only what store pages state; values two stores
   disagree on are left out by the database; a value approved in Admin always wins.
   Self-contained: adds its own small CSS, watches the page for a product / Find card, adds one block. */
(function(){
  if(window.__ppDetails)return;window.__ppDetails=true;
  const H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const LABEL={brand:'Brand',model:'Model',ram:'RAM',storage:'Storage',color:'Colour',colour:'Colour',size:'Size',gtin:'EAN / barcode',mpn:'Model number',qty:'Pack / quantity',gender:'For',network:'Network',material:'Material',type:'Type'};
  const ORDER=['brand','model','mpn','ram','storage','color','colour','size','qty','gender','network','material','type','gtin'];
  const STORE={flipkart:'Flipkart',amazon:'Amazon',croma:'Croma','vijay-sales':'Vijay Sales','reliance-digital':'Reliance Digital','tata-cliq':'Tata CLiQ',myntra:'Myntra',ajio:'AJIO',nykaa:'Nykaa','nykaa-fashion':'Nykaa Fashion',purplle:'Purplle',shopsy:'Shopsy',PricePulse:'PricePulse'};
  const nice=s=>STORE[s]||String(s).replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  const cap=s=>{s=String(s||'');return s.charAt(0).toUpperCase()+s.slice(1);};
  const cache=new Map();

  /* V1.5.14 (17 Nov): clean store details before they are shown or compared. Fixes broken characters ("lithiumâ€'ion"),
     hides page noise rows (Asin, Device "Details", Confirm "Exchange"), keeps ONE colour row, and drops TV-style size/type rows on phones. */
  const MOJI=/â€[\u0080-\u009f‘’“”•–—˜™šœžŸ]?/g;
  const fixMoji=s=>String(s).replace(MOJI,m=>{const c=m.charAt(2);if(!c)return '"';return '‘’“”•'.includes(c)?'-':(c==='˜'||c==='™')?"'":'"';});
  const JUNK_K=/^(asin|device|confirm|exchange|know more|view details)$/i,JUNK_V=/^(details?|exchange|know more|view|select|compare|none)$/i;
  function cleanDetails(d){
    if(!d||typeof d!=='object')return d;
    const cat=(Array.isArray(d.category)?d.category.join(' '):'').toLowerCase(),phone=/phone|mobile/.test(cat);
    const one=g=>{
      const out={};if(!g||typeof g!=='object')return out;
      for(const [k,x] of Object.entries(g)){
        if(!x||x.v==null)continue;
        const v=fixMoji(String(x.v)).trim();
        if(!v||JUNK_K.test(k)||JUNK_V.test(v))continue;
        if(phone){
          if(/^(size|screen size)$/i.test(k)){const m=v.match(/(\d+(?:\.\d+)?)\s*(?:"|''|inch|in\b)/i);if(m&&parseFloat(m[1])>=15)continue;}
          if(/^type$/i.test(k)&&/^(led|lcd|qled|smart tv|led tv)$/i.test(v))continue;
        }
        out[k]={...x,v};
      }
      if(out.color&&out.colour)delete out.colour;
      return out;
    };
    return {...d,fields:one(d.fields),specs:one(d.specs)};
  }
  window.ppDetailsClean=cleanDetails;

  if(!document.getElementById('ppDetStyle')){
    const st=document.createElement('style');st.id='ppDetStyle';
    st.textContent=`.ppd{margin:18px 0;padding:18px 20px;border:1px solid rgba(16,33,27,.1);border-radius:18px;background:#fff;color:#10211B}
.ppd h2{margin:0 0 4px;font-size:18px}.ppd .ppd-cat{margin:0 0 12px;font-size:12.5px;color:#64756e}
.ppd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.ppd-grid div{padding:10px 12px;border-radius:12px;background:#f4f7f6}.ppd-grid small{display:block;font-size:11px;letter-spacing:.04em;color:#64756e;text-transform:uppercase}
.ppd-grid b{display:block;margin-top:2px;font-size:14px;overflow-wrap:anywhere}
.ppd details{margin-top:12px}.ppd-tw{margin-top:8px;border-radius:12px}.ppd-tw.is-all{max-height:460px;overflow:auto;border:1px solid rgba(16,33,27,.08);padding:0 6px}.ppd-tw:not(.is-all) .ppd-x{display:none}.ppd-more{margin-top:10px;padding:8px 16px;border:1px solid #DAE0DC;border-radius:10px;background:#fff;font:800 13px Manrope,sans-serif;color:#152821;cursor:pointer}.ppd-more:hover{border-color:#E8B954;background:#F7F8F7}.ppd summary{cursor:pointer;font-weight:800;font-size:14px;display:inline-flex;align-items:center;gap:8px;list-style:none;padding:9px 16px;border:1px solid #DAE0DC;border-radius:12px;background:#fff;color:#152821}.ppd summary::-webkit-details-marker{display:none}.ppd summary::after{content:'';width:7px;height:7px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg) translateY(-2px);transition:transform .15s}.ppd summary:hover{border-color:#E8B954;background:#F7F8F7}.ppd details[open] summary::after{transform:rotate(-135deg) translateY(-2px)}.ppd details[open] .ppd-s-closed,.ppd details:not([open]) .ppd-s-open{display:none}
.ppd table{width:100%;margin-top:8px;border-collapse:collapse;font-size:13.5px}.ppd td{padding:7px 8px;border-top:1px solid rgba(16,33,27,.08);vertical-align:top}
.ppd td:first-child{width:38%;color:#64756e}.ppd .ppd-note{margin:12px 0 0;font-size:11.5px;color:#64756e}
@media (prefers-color-scheme:dark){html[data-theme="dark"] .ppd{background:#142921;color:#EAF2EF;border-color:rgba(255,255,255,.1)}}
.ppd-lbl{margin:14px 0 8px;font-size:12.5px;color:#64756e}.ppd-chips{display:flex;flex-wrap:wrap;gap:8px}
.ppd-chip{padding:7px 14px;border:1px solid #DAE0DC;border-radius:999px;background:#fff;color:#152821;font:700 13px Manrope,sans-serif;cursor:pointer}.ppd-chip:hover{border-color:#E8B954;background:#F7F8F7}.ppd-chip.is-on{background:#E9F5EF;border-color:#1f7a55;color:#14583c}
.ppd-pane{margin-top:10px;padding:10px 14px;border-radius:12px;background:#f4f7f6}.ppd-pane[hidden]{display:none}.ppd-ph{margin:0 0 4px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#64756e;font-weight:700}
.ppd-r{display:flex;justify-content:space-between;gap:14px;padding:7px 0;border-top:1px solid rgba(16,33,27,.08);font-size:13.5px}.ppd-r:first-of-type{border-top:0}.ppd-r span{color:#64756e}.ppd-r b{text-align:right;overflow-wrap:anywhere}
.ppd-m td{font-size:13.5px}.ppd-m td:first-child{width:34%}.ppd-m td:last-child{text-align:right;font-weight:700;overflow-wrap:anywhere}.ppd-src{margin:6px 0 0;font-size:11.5px;color:#64756e}
.ppd-ask{margin-top:14px;padding-top:12px;border-top:1px solid rgba(16,33,27,.08)}.ppd-ask>p{margin:0 0 8px;font-size:13px;color:#64756e}.ppd-ask form{display:flex;gap:8px}
.ppd-ask input{flex:1;min-width:0;font:inherit;font-size:16px;padding:9px 12px;border:1px solid #d5e2db;border-radius:10px;background:#fff;color:inherit}.ppd-ask button{border:0;border-radius:10px;background:#1f7a55;color:#fff;padding:9px 18px;font:800 13px Manrope,sans-serif;cursor:pointer}
.ppd-ask .ppd-err{margin:6px 0 0;font-size:12.5px;color:#b3261e}.ppd-ask .ppd-err:empty{display:none}
@media (prefers-color-scheme:dark){html[data-theme="dark"] .ppd-chip{background:#142921;color:#EAF2EF;border-color:rgba(255,255,255,.14)}html[data-theme="dark"] .ppd-chip.is-on{background:#1d3b30;color:#BFE9D3;border-color:#3f9c78}html[data-theme="dark"] .ppd-pane{background:rgba(255,255,255,.06)}html[data-theme="dark"] .ppd-ask input{background:#0f211b;color:#EAF2EF;border-color:rgba(255,255,255,.14)}html[data-theme="dark"] .ppd-r span,html[data-theme="dark"] .ppd-ph,html[data-theme="dark"] .ppd-lbl,html[data-theme="dark"] .ppd-ask>p,html[data-theme="dark"] .ppd-src{color:#9db3aa}}`;
    document.head.appendChild(st);
  }

  function blockHTML(d,mid){
    const f=d.fields||{},sp=d.specs||{};
    const keys=Object.keys(f).filter(k=>f[k]&&f[k].v!=null&&String(f[k].v).trim()!=='');
    keys.sort((a,b)=>{const x=ORDER.indexOf(a),y=ORDER.indexOf(b);return (x<0?99:x)-(y<0?99:y)||a.localeCompare(b);});
    const spKeys=Object.keys(sp).filter(k=>sp[k]&&sp[k].v!=null&&String(sp[k].v).trim()!=='');
    if(!keys.length&&!spKeys.length)return '';
    const cat=Array.isArray(d.category)&&d.category.length?`<p class="ppd-cat">${d.category.map(H).join(' › ')}</p>`:'';
    const grid=keys.length?`<div class="ppd-grid">${keys.map(k=>`<div><small>${H(LABEL[k]||cap(k))}</small><b>${H(f[k].v)}</b></div>`).join('')}</div>`:'';
    const rows=spKeys.length?`<details><summary><span class="ppd-s-closed">View all specifications (${spKeys.length})</span><span class="ppd-s-open">Hide specifications</span></summary><div class="ppd-tw"><table><tbody>${spKeys.map((k,i)=>`<tr${i>=10?' class="ppd-x"':''}><td>${H(cap(k))}</td><td>${H(sp[k].v)}</td></tr>`).join('')}</tbody></table></div>${spKeys.length>10?`<button type="button" class="ppd-more" data-ppd-more data-n="${spKeys.length-10}">Show ${spKeys.length-10} more</button>`:''}</details>`:'';
    const from=(d.stores||[]).map(nice);
    return `<h2>Product details</h2>${cat}${grid}${mid||''}${rows}<p class="ppd-note">${d.note!=null?`${from.length?`Read from ${from.map(H).join(', ')}. `:''}${H(d.note)}`:`${from.length?`Read from ${from.map(H).join(', ')}. `:''}Only values the stores state; details they disagree on are not shown.`}</p>`;
  }

  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-ppd-more]');if(!b)return;const det=b.closest('details');const tw=det&&det.querySelector('.ppd-tw');if(!tw)return;const all=tw.classList.toggle('is-all');b.textContent=all?'Show less':`Show ${b.dataset.n} more`;});
  /* V283 (19 Nov): on the PRODUCT page "Product details" and "Ask about this product" are ONE card.
     Brand / Model / RAM stay visible; topic chips (Battery, Camera ... chosen by the product category, and only topics this product has data for)
     show that topic's rows inside the card; a small question box covers the rest. Answers come only from the store details already in this card;
     nothing found -> "Not in our data". No AI, nothing guessed. The Find page and Compare keep the old block (blockHTML without a middle part). */
  const T=(l,k,no,q)=>({l,k,no:no||null,q:q||null});
  const T_BOX=T('In the box',/in the box|box content|package|sales package|what.?s included|included/,null,/in the box|include|come with|comes with|charger|adapter|cable|earphone|accessor/);
  const T_WAR=T('Warranty',/warranty|guarantee/);
  const T_COL=T('Colour',/colou?r|shade/);
  const T_SIZE=T('Size and weight',/weight|dimension|height|width|thickness|depth|length|size/,/screen|display|ram|storage|memory|pack|net /,/weight|size|dimension|thick|heavy|gram/);
  const T_BAT=T('Battery',/battery|mah|charging|playback|playtime|talk time/,null,/battery|mah|charg|backup|playtime/);
  const T_CAM=T('Camera',/camera|megapixel|\bmp\b|video|lens/);
  const T_DISP=T('Display',/display|screen|resolution|refresh|\bhz\b|panel|hdr/);
  const T_PERF=T('Performance',/processor|chipset|\bcpu\b|\bgpu\b|^ram|\bram\b|operating system|^os$|graphics/);
  const T_CONN=T('Connectivity',/network|bluetooth|wi-?fi|\bsim\b|\b5g\b|\bnfc\b|\busb\b|connectivity|port/);
  const T_SOUND=T('Sound',/sound|driver|output|audio|speaker|frequency|impedance|\bmic/);
  const T_NOISE=T('Noise cancellation',/noise|\banc\b/);
  const T_STO=T('Storage and RAM',/storage|\bssd\b|\bhdd\b|\bram\b|memory|\brom\b/);
  const T_SMART=T('Smart features',/smart|operating system|\bos$|apps|hdmi|wi-?fi|bluetooth|voice/);
  const T_CAP=T('Capacity',/capacity|volume|litre|liter|load|\bton/);
  const T_POW=T('Power and energy',/power|wattage|watt|energy|star|voltage|consumption/);
  const T_FEAT=T('Features',/feature|function|mode|control|technology|type/);
  const T_MAT=T('Material',/material|fabric|composition|care|wash/);
  const T_SKIN=T('Skin and hair type',/skin|hair|suitable|concern/);
  const T_ING=T('Ingredients',/ingredient/);
  const T_PACK=T('Pack size',/quantity|volume|weight|content|size/);
  const T_FIT=T('Size and fit',/size|fit/);
  const T_STYLE=T('Style',/pattern|style|occasion|neck|sleeve|closure|collar/);
  const PROFS=[
    {rx:/headphone|earphone|earbud|neckband|speaker|soundbar|audio|\btws\b/,topics:[T_BAT,T_SOUND,T_NOISE,T_CONN,T_SIZE,T_COL,T_BOX,T_WAR]},
    {rx:/laptop|notebook|macbook|chromebook/,topics:[T_PERF,T_DISP,T_BAT,T_STO,T_CONN,T_SIZE,T_COL,T_BOX,T_WAR]},
    {rx:/\btv\b|television|monitor/,topics:[T_DISP,T_SOUND,T_SMART,T_SIZE,T_COL,T_BOX,T_WAR]},
    {rx:/phone|mobile|smartwatch|tablet/,topics:[T_BAT,T_CAM,T_DISP,T_PERF,T_CONN,T_SIZE,T_COL,T_BOX,T_WAR]},
    {rx:/refrigerator|fridge|washing|air condition|\bac\b|microwave|air fryer|fan\b|heater|cooler|geyser|vacuum|mixer|grinder|oven|kettle|appliance|kitchen/,topics:[T_CAP,T_POW,T_FEAT,T_SIZE,T_COL,T_BOX,T_WAR]},
    {rx:/beauty|skin|hair|makeup|personal care|grooming|fragrance|perfume|cosmetic/,topics:[T_SKIN,T_ING,T_PACK,T_COL,T_BOX]},
    {rx:/fashion|clothing|apparel|shoe|footwear|\bbag\b|men|women|kids/,topics:[T_FIT,T_MAT,T_COL,T_STYLE]}
  ];
  const PROF_ANY=[T_BAT,T_SIZE,T_COL,T_MAT,T_WAR,T_BOX];
  const ALLT=[T_BOX,T_WAR,T_COL,T_SIZE,T_BAT,T_CAM,T_DISP,T_PERF,T_CONN,T_SOUND,T_NOISE,T_STO,T_SMART,T_CAP,T_POW,T_FEAT,T_MAT,T_SKIN,T_ING,T_PACK,T_FIT,T_STYLE];
  const profFor=d=>{const c=(Array.isArray(d&&d.category)?d.category.join(' '):'').toLowerCase();const p=PROFS.find(x=>x.rx.test(c));return p?p.topics:PROF_ANY;};
  const pairsOf=d=>{const out=[],seen=new Set();if(d)for(const g of [d.fields,d.specs])if(g&&typeof g==='object')for(const [k,x] of Object.entries(g)){const v=x&&typeof x==='object'?String(x.v??x.value??'').trim():String(x??'').trim();if(!v)continue;const kk=String(k).toLowerCase();if(seen.has(kk+'|'+v.toLowerCase()))continue;seen.add(kk+'|'+v.toLowerCase());out.push([String(k),v]);}return out;};
  const rowsOf=(pl,t)=>pl.filter(([k])=>{const kk=k.toLowerCase();return t.k.test(kk)&&!(t.no&&t.no.test(kk));}).slice(0,8);
  const STOPW=/^(is|are|does|do|it|this|the|a|an|have|has|with|of|in|kya|hai|me|ka|ki|ke|and|or|how|what|much|many|there|can|you|get|any)$/i;
  const topicFor=(st,q)=>{
    const qs=String(q||'').toLowerCase();if(qs.trim().length<3)return null;
    const order=[T_BOX,...st.topics.filter(t=>t!==T_BOX),...ALLT.filter(t=>t!==T_BOX&&!st.topics.includes(t))];
    return order.find(x=>(x.q||x.k).test(qs))||null;
  };
  function answerFor(st,q){
    const qs=String(q||'').toLowerCase();
    const t=topicFor(st,q);
    if(t){const r=rowsOf(st.pl,t);if(r.length)return {title:t.l,rows:r,t};}
    const words=qs.split(/[^a-z0-9]+/).filter(w=>w.length>2&&!STOPW.test(w));
    const hits=words.length?st.pl.filter(([k,v])=>words.some(w=>(k+' '+v).toLowerCase().includes(w))).slice(0,4):[];
    return hits.length?{title:'Answer',rows:hits,t:null}:null;
  }
  const rowsHTML=r=>r.map(([k,v])=>`<div class="ppd-r"><span>${H(LABEL[k.toLowerCase()]||cap(k))}</span><b>${H(v)}</b></div>`).join('');
  const DATA=new Map();
  function blockHTML2(d,id){
    const pl=pairsOf(d),topics=profFor(d).filter(t=>rowsOf(pl,t).length);
    DATA.set(String(id),{pl,topics:profFor(d)});
    const shown=topics;
    DATA.get(String(id)).shown=shown;
    const chips=shown.length?`<p class="ppd-lbl">Tap a topic to see it here</p><div class="ppd-chips">${shown.map((t,i)=>`<button type="button" class="ppd-chip" data-i="${i}" aria-pressed="false">${H(t.l)}</button>`).join('')}</div>`:'';
    const mid=`${chips}<div class="ppd-pane" aria-live="polite" hidden></div><div class="ppd-ask"><p>Can't find it? Ask about this product</p><form><input type="text" maxlength="120" placeholder="e.g. Is the charger in the box?" aria-label="Ask about this product"><button type="submit">Ask</button></form><p class="ppd-err" aria-live="polite"></p></div>`;
    return blockHTML(d,mid);
  }
  function fillPane(box,title,rows,src){
    const pane=box.querySelector('.ppd-pane');if(!pane)return;
    pane.innerHTML=`<p class="ppd-ph">${H(title)}</p>${rowsHTML(rows)}${src?'<p class="ppd-src">From the store page. Not checked by PricePulse.</p>':''}`;pane.hidden=false;
  }
  function chipsOff(box){box.querySelectorAll('.ppd-chip').forEach(x=>{x.classList.remove('is-on');x.setAttribute('aria-pressed','false');});}
  function chipOn(box,st,t){chipsOff(box);const i=t?st.shown.indexOf(t):-1;if(i<0)return false;const c=box.querySelector('.ppd-chip[data-i="'+i+'"]');if(!c)return false;c.classList.add('is-on');c.setAttribute('aria-pressed','true');return true;}
  document.addEventListener('click',e=>{
    const c=e.target.closest&&e.target.closest('.ppd-chip');if(!c)return;
    const box=c.closest('.ppd'),st=box&&DATA.get(box.dataset.for);if(!st)return;
    const was=c.classList.contains('is-on');chipsOff(box);
    const pane=box.querySelector('.ppd-pane'),inp=box.querySelector('.ppd-ask input'),er=box.querySelector('.ppd-err');
    if(er)er.textContent='';
    if(was){if(pane){pane.hidden=true;pane.innerHTML='';}if(inp&&st.shown.some(x=>x.l===inp.value))inp.value='';return;}
    const t=st.shown[+c.dataset.i];if(!t)return;
    c.classList.add('is-on');c.setAttribute('aria-pressed','true');fillPane(box,t.l,rowsOf(st.pl,t),false);
    if(inp)inp.value=t.l;   // the tapped topic is written into the Ask box
  });
  document.addEventListener('submit',e=>{
    const f=e.target.closest&&e.target.closest('.ppd-ask form');if(!f)return;e.preventDefault();
    const box=f.closest('.ppd'),st=box&&DATA.get(box.dataset.for);if(!st)return;
    const inp=f.querySelector('input'),err=box.querySelector('.ppd-err'),q=inp.value.trim();
    if(q.length<2){err.textContent='Type your question first';return;}
    err.textContent='';chipsOff(box);
    const a=answerFor(st,q);
    if(a){fillPane(box,a.title,a.rows,true);chipOn(box,st,a.t);}
    else{const pane=box.querySelector('.ppd-pane');pane.innerHTML='<p class="ppd-ph">Answer</p><p style="margin:0;font-size:13.5px">Not in our data. Please check the store page before you buy.</p>';pane.hidden=false;}
  });
  document.addEventListener('input',e=>{
    const i=e.target.closest&&e.target.closest('.ppd-ask input');if(!i)return;
    const box=i.closest('.ppd'),er=i.closest('.ppd-ask').querySelector('.ppd-err');if(er)er.textContent='';
    const st=box&&DATA.get(box.dataset.for);if(!st)return;
    // typing a topic word (display, battery, warranty ...) selects that topic's chip and shows its rows
    const t=topicFor(st,i.value),pane=box.querySelector('.ppd-pane');
    if(t&&st.shown.includes(t)){chipOn(box,st,t);fillPane(box,t.l,rowsOf(st.pl,t),false);}
    else{chipsOff(box);if(pane){pane.hidden=true;pane.innerHTML='';}}
  });
  window.ppDetailsBlockHTML=blockHTML;
  window.ppDetailsFullHTML=(d,id)=>blockHTML2(d,id);   // 30 Nov 2026: full block (topics + ask) for Find page products too; the section needs data-for=id   // the Find page uses the same block for products it does not track
  async function load(id){
    if(cache.has(id))return cache.get(id);
    const p=(async()=>{
      try{
        if(typeof supabaseClient==='undefined'||!supabaseClient)return null;
        const r=await supabaseClient.rpc('pp_ext_details_public',{p_product_id:id});
        return r.error||!r.data||r.data.ok===false?null:cleanDetails(r.data);
      }catch(_){return null;}
    })();
    cache.set(id,p);
    p.then(v=>{if(!v)setTimeout(()=>cache.delete(id),60000);});   // retry later if SQL v4 is not installed yet
    return p;
  }

  /* Store photos (links read by the extension, never Amazon), shown straight from the store's server.
     - Site has its own gallery (Admin Image 1-3): the other store photos are added after it.
     - Site has one picture or none: a small gallery is made from it + the store photos.
     A store photo that Admin Fill already auto-fitted into Image 1-3 is not shown twice. Hover or tap to swap. */
  const MAX_PICS=4;   // product page gallery: never more than 4 pictures in total
  const ukey=u=>String(u||'').replace(/[?#].*$/,'').replace(/\/image\/\d+\/\d+\//,'/image/').replace(/\/(?:[hwq]_\d+,?)+\//,'/').replace(/[-_]?\d{2,4}x\d{2,4}/g,'');
  const PLAIN={bg:'soft',fit:'contain',position:'center',scale:'100',rotate:'0',x:'0',y:'0'};
  function usedSources(id){
    const out=new Set();
    try{const c=typeof ppCatalogProduct==='function'?ppCatalogProduct(id):null;const si=c&&c.metadata&&c.metadata.site_images;
      if(si&&typeof si==='object')Object.values(si).forEach(v=>{if(v&&typeof v==='object'){const s=String(v.source||'');if(s.startsWith('store:'))out.add(ukey(s.slice(6)));if(v.url)out.add(ukey(v.url));}});}catch(_){}
    return out;
  }
  function showStore(main,u){main.referrerPolicy='no-referrer';main.src=u;
    try{if(typeof ppApplyGlobalImageToElement==='function')ppApplyGlobalImageToElement(main,{url:u,...PLAIN});else main.style.transform='';}catch(_){main.style.transform='';}}
  function thumb(u,i,onShow){
    const b=document.createElement('button');b.type='button';b.className='ppx-thumb ppd-x';b.setAttribute('aria-label','View store photo '+(i+1));
    const t=document.createElement('img');t.src=u;t.alt='';t.loading='lazy';t.referrerPolicy='no-referrer';t.onerror=()=>b.remove();b.appendChild(t);
    b.addEventListener('mouseenter',()=>onShow(b,u));b.addEventListener('click',()=>onShow(b,u));return b;
  }
  function ensureGallery(host,d,id){
    if(!d||!Array.isArray(d.images)||!d.images.length){host.dataset.ppdNoGal=id;return;}
    const stage=host.querySelector('.ppx-stage');if(!stage)return;
    const skip=usedSources(id);
    const keys=new Set();let imgs=d.images.filter(u=>{if(!/^https:\/\//.test(u))return false;const k=ukey(u);if(skip.has(k)||keys.has(k))return false;keys.add(k);return true;});
    const siteBar=host.querySelector('.ppx-thumbs:not(.ppd-thumbs)');
    if(siteBar){
      if(siteBar.dataset.ppdx===id)return;
      siteBar.dataset.ppdx=id;
      const have=new Set([...siteBar.querySelectorAll('img')].map(i=>ukey(i.getAttribute('src'))));
      const room=MAX_PICS-siteBar.querySelectorAll('.ppx-thumb').length;
      imgs=imgs.filter(u=>!have.has(ukey(u))).slice(0,Math.max(0,room));if(!imgs.length)return;
      const onShow=(b,u)=>{const main=stage.querySelector('img.ppx-main-image');if(!main)return;showStore(main,u);
        siteBar.querySelectorAll('.ppx-thumb').forEach(x=>{const on=x===b;x.classList.toggle('is-active',on);x.setAttribute('aria-pressed',String(on));});};
      imgs.forEach((u,i)=>siteBar.appendChild(thumb(u,i,onShow)));
      // the site's own buttons switch back: take the highlight off the store ones
      siteBar.addEventListener('click',e=>{if(e.target.closest('[data-ppx-thumb]'))siteBar.querySelectorAll('.ppd-x').forEach(x=>{x.classList.remove('is-active');x.setAttribute('aria-pressed','false');});});
      return;
    }
    if(host.querySelector('.ppd-thumbs'))return;
    if(!imgs.length){host.dataset.ppdNoGal=id;return;}
    let main=stage.querySelector('img.ppx-main-image');
    if(!main){stage.querySelector('.ppx-noimg')?.remove();main=document.createElement('img');main.className='pp-global-product-image ppx-main-image ppd-store-img';main.alt=host.dataset.productName||'';main.loading='eager';main.style.cssText='object-fit:contain;max-width:100%;max-height:100%';main.referrerPolicy='no-referrer';main.src=imgs[0];stage.appendChild(main);}
    const first=main.getAttribute('src')||'';
    const list=[first,...imgs.filter(u=>ukey(u)!==ukey(first))].filter(Boolean).slice(0,MAX_PICS);
    if(list.length<2){host.dataset.ppdNoGal=id;return;}
    const bar=document.createElement('div');bar.className='ppx-thumbs ppd-thumbs';bar.setAttribute('aria-label','Product pictures');
    const orig={src:first,style:main.getAttribute('style')||''};
    const onShow=(b,u)=>{if(u===orig.src){main.src=u;main.setAttribute('style',orig.style);}else showStore(main,u);
      bar.querySelectorAll('.ppx-thumb').forEach(x=>{const on=x===b;x.classList.toggle('is-active',on);x.setAttribute('aria-pressed',String(on));});};
    list.forEach((u,i)=>{const b=thumb(u,i,onShow);if(i===0)b.classList.add('is-active');bar.appendChild(b);});
    stage.insertAdjacentElement('afterend',bar);
  }
  function galleryDone(host,id){return host.dataset.ppdNoGal===id||!!host.querySelector('.ppd-thumbs')||host.querySelector('.ppx-thumbs')?.dataset.ppdx===id;}

  async function ensure(host,id,place){
    if(!id)return;
    // V277: on the Find page other blocks get inserted right after the card, so look for ANY sibling block for this product (was: only the next sibling -> block added twice)
    const sib=()=>{const par=host.parentElement;return !!(par&&[...par.children].some(c=>c!==host&&c.classList.contains('ppd')&&c.dataset.for===String(id)));};
    const has=place==='after'?sib():!!host.querySelector(':scope > .ppd');
    if(has&&(place==='after'||galleryDone(host,id)))return;
    if(host.dataset.ppdBusy===id)return;host.dataset.ppdBusy=id;
    const d=await load(id);
    delete host.dataset.ppdBusy;
    if(!d||!host.isConnected)return;
    if(place!=='after')try{ensureGallery(host,d,id);}catch(_){}
    const html=blockHTML2(d,id);if(!html)return;/* 30 Nov 2026: Price Check shows the same full block as the product page (topics + ask) */
    if(place==='after'?sib():host.querySelector(':scope > .ppd'))return;
    const el=document.createElement('section');el.className='ppd ppd-m';el.dataset.for=id;el.innerHTML=html;
    if(place==='after')host.insertAdjacentElement('afterend',el);else host.appendChild(el);
  }

  let t=0;
  function scan(){
    t=0;
    const pr=document.querySelector('.ppx-product[data-product-id]');
    if(pr)ensure(pr,pr.dataset.productId,'inside');
    const fd=document.querySelector('.ppf-main[data-product-id]');
    if(fd)ensure(fd,fd.dataset.productId,'after');
  }
  const mo=new MutationObserver(()=>{if(!t)t=setTimeout(scan,250);});
  const start=()=>{mo.observe(document.body,{childList:true,subtree:true});scan();};
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();
