/* PricePulse AI-PLAN E (v4, 17 Nov 2026) - Compare page: "Which is better for you?"
   The shopper picks what matters for THIS kind of product (chips come from the product category: phones, laptops, TVs, appliances,
   beauty, fashion ...), one or more. We show the product that is ahead on those things, with the reason, plus a feature table where the
   chosen rows come first. A category with no profile below still works: Budget + the details its products have in common.
   To support a new category: add one PROFILES entry (and a SP entry if it needs a new spec). Nothing else changes.
   Answers ONLY from numbers we have: product details read from store pages (pp_ext_details_public, cleaned by details-v260.js),
   our verified price and Deal Score. No AI call, no cost. A winner is named only when at least TWO products have the number;
   a missing number is said plainly ("Not in our data"). Chips are never ranked. Nothing is "tested by PricePulse". */
(function(){
  'use strict';
  if(window.__ppBetterV1)return;window.__ppBetterV1=true;
  const H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const M=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const K=()=>window.ppLinkKit;
  const cache=new Map();
  function details(id){
    if(cache.has(id))return cache.get(id);
    const p=(async()=>{try{if(typeof supabaseClient==='undefined'||!supabaseClient)return null;const r=await supabaseClient.rpc('pp_ext_details_public',{p_product_id:id});return r.error||!r.data||r.data.ok===false?null:(window.ppDetailsClean?window.ppDetailsClean(r.data):r.data);}catch(_){return null;}})();
    cache.set(id,p);return p;
  }
  const U=v=>String(v??'');
  const valOf=v=>v&&typeof v==='object'?U(v.v??v.value):U(v);
  const pairs=d=>{const o=[];if(d)for(const g of [d.fields,d.specs])if(g&&typeof g==='object')for(const [k,v] of Object.entries(g))o.push([U(k).toLowerCase(),valOf(v)]);return o;};
  const maxNum=(t,re)=>{let m=0;for(const x of String(t).matchAll(re)){const n=parseFloat(x[1]);if(n>m)m=n;}return m||null;};
  /* ---- parsers: a value -> {n: number or null, t: text for the table, s: short text for the sentence} ---- */
  const pn=(rx,unit,mult)=>v=>{const m=U(v).match(rx);if(!m)return null;const x=parseFloat(String(m[1]).replace(/,/g,''));if(!Number.isFinite(x))return null;const s=(m[1]+(unit?' '+unit:'')).trim();return {n:x*(mult||1),t:s,s};};
  const pt=max=>v=>{v=U(v).trim();return v&&v.length<=(max||48)&&!/^(yes|no|na|n\/a|-)$/i.test(v)?{n:null,t:v,s:v}:null;};
  const pm=rx=>v=>{const m=U(v).match(rx);return m?{n:null,t:m[0].trim(),s:m[0].trim()}:null;};
  /* camera: rear and selfie are different cameras of the SAME phone, so they are read apart ("48MP Main + 48MP Ultra Wide | 18MP Center Stage camera") */
  const SELFIE=/front|selfie|center stage|truedepth|self[- ]?portrait/i;
  function readCamera(pr){
    const rear=[],selfie=[];
    for(const [k,v] of pr){
      if(!/camera|megapixel|\bmp\b/.test(k)||!v)continue;
      const keySelfie=SELFIE.test(k),keyRear=/rear|back|primary|main/.test(k);
      for(const seg of v.split(/\s*[|;&]\s*/)){
        if(!/\d\s?MP\b/i.test(seg))continue;
        (keySelfie||(!keyRear&&SELFIE.test(seg))?selfie:rear).push(seg.trim());
      }
    }
    const mp=a=>maxNum(a.join(' '),/(\d{1,3}(?:\.\d)?)\s?MP\b/gi);
    return {rearText:rear.join(' + '),rear:mp(rear),selfie:mp(selfie)};
  }
  /* ---- spec catalogue: id -> label, which spec keys to look in (key), how to read it (parse), who wins (dir 1 = higher, -1 = lower, 0 = nobody) ---- */
  const SP={
    rear:{l:'Rear camera',dir:1,ph:'the higher rear camera',read:pr=>{const c=readCamera(pr);return c.rear?{n:c.rear,t:c.rearText||c.rear+' MP',s:c.rear+' MP'}:null;}},
    selfie:{l:'Selfie camera',dir:1,ph:'the higher selfie camera',read:pr=>{const c=readCamera(pr);return c.selfie?{n:c.selfie,t:c.selfie+' MP',s:c.selfie+' MP'}:null;}},
    cpu:{l:'Processor',dir:0,key:[/^(processor name|chipset|processor type|cpu model|processor|soc)$/,/processor|chipset|\bcpu\b/],no:/speed|count|cache|brand|series|specs|generation|manufacturer/,parse:v=>/:|^[\d., ]+ghz/i.test(U(v))?null:pt(40)(v)},
    ram:{l:'RAM',dir:1,ph:'more RAM',key:/^ram|ram size|memory size|system memory|installed memory/,parse:v=>{const r=pn(/(\d{1,3}(?:\.\d+)?)\s?GB/i,'GB')(v);return r&&r.n>=2&&r.n<=128?r:null;}},
    storage:{l:'Storage',dir:1,ph:'more storage',key:/storage|\brom\b|ssd|hard disk|hdd/,parse:v=>{const m=U(v).match(/(\d{2,4})\s?(GB|TB)/i);return m?{n:parseFloat(m[1])*(/tb/i.test(m[2])?1000:1),t:m[0],s:m[0]}:null;}},
    inch:{l:'Screen size',dir:0,key:/size|display|screen/,parse:pn(/(\d{1,2}(?:\.\d{1,2})?)\s?(?:inch|in\b|")/i,'inch')},
    hz:{l:'Refresh rate',dir:1,ph:'the smoother screen',key:/refresh|display|screen/,parse:pn(/(\d{2,3})\s?Hz\b/i,'Hz')},
    panel:{l:'Display type',dir:0,key:/display type|panel|screen type|display technology/,parse:pt(30)},
    res:{l:'Resolution',dir:0,key:/resolution|display/,parse:pm(/\b(8K|4K|QHD\+?|Full HD|FHD|HD Ready|\d{3,4}\s?x\s?\d{3,4})\b/i)},
    mah:{l:'Battery',dir:1,ph:'the bigger battery',key:/battery|capacity/,no:/charg|life|type|cell/,parse:pn(/(\d{4,5})\s?mAh\b/i,'mAh')},
    batH:{l:'Battery life',dir:1,ph:'the longer battery life',key:/battery|playback|playtime|talk time|working time/,no:/charg/,parse:pn(/(\d{1,3}(?:\.\d)?)\s?(?:hours?|hrs?)\b/i,'hours')},
    batD:{l:'Battery life',dir:1,ph:'the longer battery life',key:/battery/,no:/charg/,parse:pn(/(\d{1,2})\s?days?\b/i,'days')},
    weight:{l:'Weight',dir:-1,ph:'the lighter one',read:pr=>{let best=null;for(const [k,v] of pr){if(!/weight/.test(k)||/net weight|unit|maximum|capacity|size and/.test(k)||!v)continue;const m=U(v).match(/(\d{1,4}(?:\.\d+)?)\s?(kg|g|gm|grams?)\b/i);if(!m)continue;const g=Math.round(/kg/i.test(m[2])?parseFloat(m[1])*1000:parseFloat(m[1]));if(g<20||g>60000)continue;const prec=(m[1].split('.')[1]||'').length+(/kg/i.test(m[2])?0:1);if(!best||prec>best.prec)best={prec,g};}if(!best)return null;const t=best.g>=1000?(best.g/1000)+' kg':best.g+' g';return {n:best.g,t,s:t};}},
    soundW:{l:'Sound output',dir:1,ph:'the higher sound output',key:/sound|speaker|output|audio/,parse:pn(/(\d{1,4})\s?(?:W|watts?)\b/i,'W')},
    driver:{l:'Driver size',dir:1,ph:'the bigger driver',key:/driver/,parse:pn(/(\d{1,2}(?:\.\d)?)\s?mm\b/i,'mm')},
    anc:{l:'Noise cancellation',dir:0,key:/noise|\banc\b/,parse:pt(30)},
    bt:{l:'Bluetooth',dir:0,key:/bluetooth/,parse:pt(20)},
    ip:{l:'Water resistance',dir:0,key:/water|\bip\b|resistan|ingress/,parse:pm(/\b(IP\s?\d{2}|\d+\s?ATM)\b/i)},
    health:{l:'Health tracking',dir:0,key:/health|sensor|fitness/,parse:pt(60)},
    capL:{l:'Capacity',dir:1,ph:'the bigger capacity',key:[/net capacity|total capacity|refrigerator capacity|storage capacity|^capacity$/,/capacity|volume/],no:/freezer|fresh food|power|cooling|input/,parse:pn(/(\d{1,4})\s?(?:l|ltr|litres?|liters?)\b/i,'L')},
    capKg:{l:'Capacity',dir:1,ph:'the bigger capacity',key:/capacity|load/,no:/battery|tank/,parse:pn(/(\d{1,2}(?:\.\d)?)\s?kg\b/i,'kg')},
    ton:{l:'Capacity',dir:0,key:/capacity|tonnage|\bton/,parse:pn(/(\d(?:\.\d)?)\s?ton/i,'ton')},
    star:{l:'Energy rating',dir:1,ph:'the better energy rating',key:/star|energy|bee/,parse:pn(/(\d)\s?star/i,'star')},
    power:{l:'Power',dir:0,key:/power|wattage|watt/,parse:pn(/(\d{2,5})\s?(?:W|watts?)\b/i,'W')},
    warranty:{l:'Warranty',dir:1,ph:'the longer warranty',key:/warranty/,parse:v=>{const y=U(v).match(/(\d{1,2})\s?(?:years?|yrs?)/i);if(y){const t=y[1]+(+y[1]===1?' year':' years');return {n:+y[1],t,s:t};}const m=U(v).match(/(\d{1,3})\s?months?/i);return m?{n:+m[1]/12,t:m[1]+' months',s:m[1]+' months'}:null;}},
    size:{l:'Pack size',dir:0,key:/net (quantity|content|volume|weight)|quantity|volume|size|weight/,parse:v=>{const m=U(v).match(/(\d+(?:\.\d+)?)\s?(ml|l|g|gm|kg)\b/i);if(!m)return null;const u=m[2].toLowerCase(),x=parseFloat(m[1]),n=(u==='l'||u==='kg')?x*1000:x;return {n,u:(u==='ml'||u==='l')?'ml':'g',t:m[0],s:m[0]};}},
    per100:{l:'Price per 100',dir:-1,ph:'the lower price for the same quantity',derive:i=>{const z=i.vals.size;if(!(z&&z.n&&Number.isFinite(i.price)))return null;const n=i.price/z.n*100,t=M(n)+' per 100 '+z.u;return {n,t,s:t};}},
    skin:{l:'Skin and hair type',dir:0,key:[/skin type|hair type/,/suitable|concern|skin/],parse:pt(50)},
    ingred:{l:'Key ingredients',dir:0,key:/ingredient/,parse:pt(70)},
    spf:{l:'SPF',dir:1,ph:'the higher SPF',key:/spf|sun/,parse:pn(/SPF\s?(\d{1,3})/i,'')},
    material:{l:'Material',dir:0,key:/material|fabric|composition/,parse:pt(40)},
    fit:{l:'Fit',dir:0,key:/^fit$|fit type|fit style/,parse:pt(30)},
    os:{l:'Operating system',dir:0,key:/operating system|^os$/,parse:pt(30)}
  };
  /* ---- category profiles: what matters to a shopper in that category. A topic = a chip: lead = the spec that decides who is ahead
     (null = we only list the values), show = the table rows. Budget is added to every profile. ---- */
  const IC={money:'<path d="M6 5h12M6 9h12M9 5c5 0 6 5 0 5H8l8 9"/>',camera:'<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',bolt:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',screen:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',tv:'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6"/>',battery:'<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M21 11v3"/>',feather:'<path d="M20 4c-8 0-14 5-14 12v4M20 4c0 8-5 12-12 12M9 15l6-6"/>',box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',leaf:'<path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15M5 19l8-8"/>',shirt:'<path d="M8 4l-5 4 3 3 2-1v10h8V10l2 1 3-3-5-4a4 4 0 01-8 0z"/>',sound:'<path d="M4 10v4h4l5 4V6l-5 4zM16 9a4 4 0 010 6"/>',star:'<path d="M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.5-.8z"/>'};
  const T=(k,l,ic,lead,show,note)=>({k,l,ic,lead,show,note});
  const CHIPNOTE='We show chip names, we do not rank them.';
  const PROFILES=[
    {id:'tv',rx:/\btv\b|television|qled|\boled\b|bravia/,topics:[T('picture','Picture','tv','hz',['inch','res','panel','hz']),T('sound','Sound','sound','soundW',['soundW']),T('smart','Smart features','bolt',null,['os'])]},
    {id:'audio',rx:/headphone|earbud|earphone|neckband|speaker|soundbar|audio|\btws\b|\bbuds\b|airpods|airdopes|bullets|\bjbl\b|\bwh-/,topics:[T('battery','Battery','battery','batH',['batH']),T('sound','Sound','sound','driver',['driver','soundW','anc']),T('connect','Connection','bolt',null,['bt','ip'])]},
    {id:'watches',rx:/watch|smartwatch|\bband\b/,topics:[T('battery','Battery','battery','batD',['batD','batH']),T('display','Display','screen',null,['inch','panel','res']),T('fitness','Health and fitness','leaf',null,['health','ip'])]},
    {id:'laptops',rx:/laptop|notebook|macbook/,topics:[T('perf','Performance','bolt',null,['cpu','ram','storage'],CHIPNOTE),T('display','Display','screen','hz',['inch','hz','res','panel']),T('battery','Battery','battery','batH',['batH']),T('portable','Portability','feather','weight',['weight','inch'])]},
    {id:'tablets',rx:/tablet|ipad/,topics:[T('display','Display','screen','hz',['inch','hz','res']),T('storage','Storage','box','storage',['storage','ram']),T('battery','Battery','battery','mah',['mah','batH']),T('perf','Performance','bolt',null,['cpu','os'],CHIPNOTE)]},
    {id:'mobiles',rx:/mobile|smart ?phone|\biphone\b|\bphone\b|5g\b/,topics:[T('camera','Camera','camera','rear',['rear','selfie'],'Megapixels are only one part of photo quality.'),T('gaming','Speed and gaming','bolt',null,['cpu','ram','storage'],CHIPNOTE),T('display','Display','screen','hz',['inch','hz','panel']),T('battery','Battery','battery','mah',['mah','weight'])]},
    {id:'fridge',rx:/refrigerator|fridge|door/,topics:[T('capacity','Capacity','box','capL',['capL']),T('saving','Power saving','leaf','star',['star','power']),T('warranty','Warranty','shield','warranty',['warranty'])]},
    {id:'washing',rx:/washing|washer|front.?load|top.?load/,topics:[T('capacity','Capacity','box','capKg',['capKg']),T('saving','Power saving','leaf','star',['star','power']),T('warranty','Warranty','shield','warranty',['warranty'])]},
    {id:'ac',rx:/air.?condition|\bacs?\b|split|\bton\b/,topics:[T('cooling','Cooling capacity','box',null,['ton']),T('saving','Power saving','leaf','star',['star','power']),T('warranty','Warranty','shield','warranty',['warranty'])]},
    {id:'appliances',rx:/appliance|kitchen|purifier|geyser|heater|\bfan\b|cooler|vacuum|microwave|mixer|grinder|kettle|induction|cooker|\biron\b|air ?fryer|nutri|\bro\b/,topics:[T('capacity','Capacity','box','capL',['capL','capKg','ton']),T('saving','Power saving','leaf','star',['star','power']),T('warranty','Warranty','shield','warranty',['warranty']),T('build','Build','feather',null,['material','weight'])]},
    {id:'beauty',rx:/beauty|skin|hair|makeup|cosmetic|personal.?care|fragrance|perfume|groom|trimmer|serum|sunscreen|moisturi/,topics:[T('value','Value for quantity','money','per100',['size','per100']),T('skin','Skin and hair type','leaf',null,['skin']),T('ingred','Ingredients','leaf',null,['ingred']),T('spf','Sun protection','star','spf',['spf'])]},
    {id:'fashion',rx:/fashion|cloth|apparel|shoe|footwear|\bwear\b|\bbag\b|jeans|shirt|dress/,topics:[T('material','Material','shirt',null,['material']),T('fit','Fit','shirt',null,['fit'])]}
  ];
  const GENERIC={id:'generic',topics:[]};
  const profileFor=cat=>PROFILES.find(p=>p.rx.test(U(cat).toLowerCase()))||GENERIC;
  const BUDGET=T('budget','Budget','money',null,[]);
  const topicsOf=pf=>[BUDGET,...pf.topics];
  const EXCL=/asin|model|mpn|\bean|gtin|sku|brand|colou?r|country|manufactur|import|packer|dimension|depth|width|height|device|confirm|exchange|item|generic name|seller|date|net quantity/;
  /* read every spec of the profile for one product; `used` = the page keys a chosen row already shows */
  function readItem(pr,pf,price,name){
    const vals={},used=new Set(),ids=new Set();
    pf.topics.forEach(t=>t.show.forEach(id=>ids.add(id)));
    ids.forEach(id=>{const sp=SP[id];if(!sp||sp.derive)return;
      if(sp.read){const r=sp.read(pr);if(r){vals[id]=r;pr.forEach(([k])=>{if(/camera|megapixel/.test(k)||(id==='weight'&&/weight/.test(k)))used.add(k);});}return;}
      for(const kr of [].concat(sp.key)){let hit=false;for(const [k,v] of pr){if(!kr.test(k)||(sp.no&&sp.no.test(k))||!v)continue;const r=sp.parse(v);if(r){vals[id]=r;used.add(k);hit=true;break;}}if(hit)break;}});
    if(name){
      if(!vals.size&&ids.has('size')){const r=SP.size.parse(name);if(r)vals.size=r;}
      /* the product title is checked by us, so for these it wins over a store's side numbers (freezer litres etc.) */
      [['capL',/(\d{2,4})\s?(?:l|ltr|litres?)\b/i,'L'],['capKg',/(\d{1,2}(?:\.\d)?)\s?kg\b/i,'kg'],['ton',/(\d(?:\.\d)?)\s?ton/i,'ton'],['star',/(\d)\s?star/i,'star']].forEach(([id,rx,u])=>{if(!ids.has(id))return;const m=name.match(rx);if(m)vals[id]={n:parseFloat(m[1]),t:m[1]+' '+u,s:m[1]+' '+u};});
      ['storage','res','power'].forEach(id=>{if(ids.has(id)&&!vals[id]&&SP[id].parse){const r=SP[id].parse(name);if(r)vals[id]=r;}});
    }
    const it={vals,price};
    ids.forEach(id=>{const sp=SP[id];if(sp&&sp.derive){const r=sp.derive(it);if(r)vals[id]=r;}});
    return {vals,used,pr};
  }
  const spVal=(i,id)=>(i.vals&&i.vals[id])||null;
  /* who is ahead on one spec: needs >=2 products with the number, one clear best value */
  function leadSpec(items,id){
    const sp=SP[id],have=items.filter(i=>spVal(i,id)&&spVal(i,id).n!=null);
    if(have.length<2)return {w:null,have,tie:false,sp};
    const sc=i=>sp.dir<0?-spVal(i,id).n:spVal(i,id).n,top=Math.max(...have.map(sc)),tops=have.filter(i=>sc(i)===top);
    return {w:tops.length===1?tops[0]:null,have,tie:tops.length>1,sp};
  }
  const sn=n=>{const t=U(n).replace(/\s*[(\[].*$/,'').replace(/\s+[-\u2013|,]\s.*$/,'').replace(/[\s,.-]+$/,'').trim();return t.length>=4?t:U(n);};
  const nm=i=>`<b>${H(sn(i.name))}</b>`;
  /* one reason per chosen topic: {w: winning item or null, t: sentence} */
  function reason(topic,items){
    if(topic.k==='budget'){
      const p=items.filter(i=>Number.isFinite(i.price)).sort((a,b)=>a.price-b.price);
      if(p.length<2)return {w:null,t:'Verified prices are missing for some of these products.'};
      if(p[0].price===p[1].price)return {w:null,t:'The best verified price is the same.'};
      return {w:p[0],t:`${nm(p[0])} costs ${M(p[1].price-p[0].price)} less than ${nm(p[1])}.`};
    }
    if(topic.lead){
      const L=leadSpec(items,topic.lead),sp=L.sp,lab=sp.l,extra=topic.note?' '+topic.note:'';
      if(L.w){const w=spVal(L.w,topic.lead);return {w:L.w,t:`${nm(L.w)} has ${sp.ph||('the '+(sp.dir<0?'lower':'higher')+' '+lab.toLowerCase())} in our data (${H(w.s)} vs ${L.have.filter(i=>i!==L.w).map(i=>H(spVal(i,topic.lead).s)).join(', ')}).${extra}`};}
      if(L.tie)return {w:null,t:`${lab} is the same in our data (${H(spVal(L.have[0],topic.lead).s)}).`};
      if(L.have.length===1)return {w:null,t:`${lab} is in our data only for ${nm(L.have[0])} (${H(spVal(L.have[0],topic.lead).s)}).`};
      return {w:null,t:`${lab} is not in our data yet.`};
    }
    const id=topic.show.find(x=>items.some(i=>spVal(i,x)));
    if(!id)return {w:null,t:`${SP[topic.show[0]]?SP[topic.show[0]].l:topic.l} is not in our data yet.`};
    return {w:null,t:`${items.filter(i=>spVal(i,id)).map(i=>`${H(spVal(i,id).s)} (${H(sn(i.name))})`).join(', ')}.${topic.note?' '+topic.note:''}`};
  }
  const nd='<span class="ppb-nd">Not in our data</span>';
  function tableRows(topic,items,pick,seen){
    if(topic.k==='budget'){
      const defs=[['Best price',i=>Number.isFinite(i.price)?M(i.price):null,i=>Number.isFinite(i.price)?-i.price:null,'Lower'],['Deal Score',i=>i.score!=null?i.score+'/100':null,i=>i.score,'Higher']];
      return defs.map(([label,cell,num,tag])=>{
        const c=items.map(cell);if(c.every(x=>x==null))return '';
        const have=items.filter(i=>num(i)!=null);let w=null;
        if(have.length>1){const top=Math.max(...have.map(num)),tops=have.filter(i=>num(i)===top);if(tops.length===1)w=tops[0];}
        return `<tr${pick?' class="ppb-pick"':''}><td>${label}</td>${items.map((i,x)=>`<td>${c[x]==null?nd:c[x]}${w===i?`<span class="ppb-win">${tag}</span>`:''}</td>`).join('')}</tr>`;
      }).join('');
    }
    return topic.show.map(id=>{
      const sp=SP[id];if(!sp)return '';
      if(seen){if(seen.has(id))return '';seen.add(id);}
      if(!pick&&!items.some(i=>spVal(i,id)))return '';
      const L=sp.dir?leadSpec(items,id):{w:null};
      const un=(items.find(i=>spVal(i,'size'))||{vals:{}}).vals.size,lab=id==='per100'?'Price per 100 '+(un?un.u:'ml'):sp.l;
      return `<tr${pick?' class="ppb-pick"':''}><td>${H(lab)}</td>${items.map(i=>{const v=spVal(i,id);return `<td>${v?H(v.t):nd}${L.w===i?`<span class="ppb-win">${sp.dir<0?'Lower':'Higher'}</span>`:''}</td>`;}).join('')}</tr>`;
    }).join('');
  }
  /* any category: details that at least two products share and no chosen row already shows */
  function commonRows(items,cap){
    const maps=items.map(i=>{const m=new Map();for(const [k,v] of i.pr){if(!v||v.length>60||EXCL.test(k)||i.used.has(k)||m.has(k))continue;m.set(k,v);}return m;});
    const count=new Map();maps.forEach(m=>m.forEach((v,k)=>count.set(k,(count.get(k)||0)+1)));
    const keys=[...count].filter(x=>x[1]>=2).map(x=>x[0]).slice(0,cap||5);
    return keys.map(k=>`<tr><td>${H(k.charAt(0).toUpperCase()+k.slice(1))}</td>${maps.map(m=>`<td>${m.has(k)?H(m.get(k)):nd}</td>`).join('')}</tr>`).join('');
  }
  const ICO=p=>`<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const OK=ICO('<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'),INFO=ICO('<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>');
  const TROPHY='<path d="M8 4h8v5a4 4 0 01-8 0z"/><path d="M8 6H5v2a3 3 0 003 3M16 6h3v2a3 3 0 01-3 3M12 13v4M9 20h6"/>';
  function css(){if(document.getElementById('ppBetterCss'))return;const st=document.createElement('style');st.id='ppBetterCss';
    st.textContent=`.ppb-wrap{display:flex;flex-direction:column;gap:14px;margin:16px 0}
.ppb-card{background:#fff;border:1px solid rgba(16,33,27,.1);border-radius:16px;padding:20px 22px;color:#10211B}
.ppb-card h2{margin:0;font-size:18px}.ppb-sub{margin:3px 0 0;font-size:13px;color:#64756e}
.ppb-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.ppb-tabs button{display:inline-flex;align-items:center;gap:7px;border:1px solid #d5ddd9;background:#fff;border-radius:99px;padding:8px 15px 8px 12px;font:inherit;font-size:14px;cursor:pointer;color:#10211B}
.ppb-tabs button svg{color:#64756e}.ppb-tabs button.on{background:#10211B;border-color:#10211B;color:#fff}.ppb-tabs button.on svg{color:#E8B954}
.ppb-hero{background:#10211B;border-radius:16px;padding:20px 22px;color:#fff}
.ppb-lab{display:inline-flex;align-items:center;gap:6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#E8B954}
.ppb-name{font-size:22px;font-weight:700;margin:6px 0 10px;color:#fff}.ppb-name.sm{font-size:16px;font-weight:500;color:#D6E4DE}
.ppb-why{display:flex;gap:9px;align-items:flex-start;font-size:14px;line-height:1.5;color:#D6E4DE;margin-top:7px}.ppb-why svg{color:#5DCAA5;flex:none;margin-top:2px}
.ppb-why.mute{color:#9FB3AB}.ppb-why.mute svg{color:#8FA39B}.ppb-why b{color:#fff;font-weight:600}
.ppb-card table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:14px}
.ppb-card th{text-align:left;font-weight:700;padding:0 10px 12px;font-size:15px;vertical-align:bottom;overflow-wrap:anywhere}
.ppb-card td{padding:12px 10px;border-top:1px solid rgba(16,33,27,.08);vertical-align:top;line-height:1.45;overflow-wrap:anywhere}
.ppb-card td:first-child{width:27%;color:#64756e}
.ppb-sec td{border-top:none!important;padding:18px 10px 6px!important;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#7d8d86!important}
.ppb-sec.first td{padding-top:4px!important}
.ppb-pick td{background:#EEF6F1}.ppb-pick td:first-child{box-shadow:inset 3px 0 0 #1D9E75;color:#0F6E56;font-weight:600;border-radius:8px 0 0 8px}.ppb-pick td:last-child{border-radius:0 8px 8px 0}
.ppb-nd{color:#8a9a93}.ppb-win{display:inline-block;margin-left:8px;font-size:11px;padding:2px 8px;border-radius:99px;background:#10211B;color:#E8B954;font-weight:600}
.ppb-note{margin:14px 0 0;font-size:11.5px;color:#64756e}
@media (max-width:640px){.ppb-card,.ppb-hero{padding:16px}.ppb-card table{font-size:13px}.ppb-name{font-size:19px}}
html[data-theme="dark"] .ppb-card{background:#142921;color:#EAF2EF;border-color:rgba(255,255,255,.1)}html[data-theme="dark"] .ppb-tabs button{background:#142921;color:#EAF2EF;border-color:rgba(255,255,255,.18)}html[data-theme="dark"] .ppb-tabs button.on{background:#EAF2EF;color:#10211B}html[data-theme="dark"] .ppb-pick td{background:rgba(93,202,165,.12)}html[data-theme="dark"] .ppb-card td{border-color:rgba(255,255,255,.1)}`;
    document.head.appendChild(st);}
  function build(items,on,pf){
    const all=topicsOf(pf),sel=all.filter(t=>on.has(t.k));
    let hero;
    if(!sel.length)hero=`<div class="ppb-lab">${ICO(TROPHY)}Best for you</div><div class="ppb-name sm">Choose at least one thing that matters to you</div>`;
    else{
      const rs=sel.map(t=>[t,reason(t,items)]),wins=new Map();
      rs.forEach(([t,r])=>{if(r.w)wins.set(r.w,(wins.get(r.w)||0)+1);});
      const top=Math.max(0,...wins.values()),leaders=[...wins].filter(x=>x[1]===top).map(x=>x[0]);
      const head=!wins.size?'Not enough data yet to pick one':leaders.length===1?H(leaders[0].name):'Too close to call from our data';
      hero=`<div class="ppb-lab">${ICO(TROPHY)}Best for you</div><div class="ppb-name">${head}</div>`+
        rs.map(([t,r])=>`<div class="ppb-why${r.w?'':' mute'}">${r.w?OK:INFO}<span><b>${H(t.l)}:</b> ${r.t}</span></div>`).join('');
    }
    const cols=items.length+1,sec=(t,first)=>`<tr class="ppb-sec${first?' first':''}"><td colspan="${cols}">${t}</td></tr>`;
    let body='';
    if(sel.length)body+=sec('What matters to you',true)+(()=>{const seen=new Set();return sel.map(t=>tableRows(t,items,true,seen)).join('');})();
    if(pf.id==='generic'){const more=commonRows(items,5);if(more)body+=sec('Key details',!body)+more;}
    return {hero,body};
  }
  let busy=false;
  async function paint(){
    const m=/^#\/compare\/([^?]+)/.exec(location.hash);if(!m||busy)return;
    const grid=document.querySelector('.ppx-cmpx');if(!grid)return;
    const ids=decodeURIComponent(m[1]).split(',').map(s=>s.trim()).filter(Boolean).slice(0,3);
    if(ids.length<2)return;
    const sig=ids.join(',');const old=document.getElementById('ppbBox');if(old&&old.dataset.sig===sig&&old.isConnected)return;
    busy=true;
    try{
      const k=K();const idx=k?k.productIndex():[];
      const raw=await Promise.all(ids.map(async id=>{const p=idx.find(x=>x.id===id);const d=await details(id);return {id,p,d};}));
      const cat=(raw[0].p&&raw[0].p.name||'')+' '+(raw[0].p&&raw[0].p.category||'')+' '+((raw[0].d&&raw[0].d.category)||[]).join(' ');
      const pf=profileFor(cat);
      const items=raw.map(({id,p,d})=>{
        const name=p?p.name:id;let price=null,score=null;
        try{const b=k.bestPrice(p);price=b.price;const a=k.dealAnalysis(id,b.price,null,b.stores);score=a?a.score:null;}catch(_){}
        return Object.assign({id,name,price,score,hasDet:!!d},readItem(pairs(d),pf,price,name));});
      if(!document.querySelector('.ppx-cmpx'))return;
      css();
      const tops=topicsOf(pf),on=new Set(tops.slice(0,2).map(t=>t.k));
      const box=old||document.createElement('section');box.id='ppbBox';box.className='ppb-wrap';box.dataset.sig=sig;
      box.innerHTML=`<div class="ppb-card"><h2>Which is better for you?</h2><p class="ppb-sub">Pick what matters most. You can choose more than one.</p><div class="ppb-tabs">${tops.map(t=>`<button type="button" data-ppb="${t.k}">${ICO(IC[t.ic]||IC.star)}${H(t.l)}</button>`).join('')}</div></div><div class="ppb-hero" data-ppb-hero></div><div class="ppb-card"><table><thead><tr><th></th>${items.map(i=>`<th>${H(i.name)}</th>`).join('')}</tr></thead><tbody data-ppb-body></tbody></table><p class="ppb-note">From the details stores show on their pages${items.some(i=>!i.hasDet)?' and the product names':''}. Not tested by PricePulse.</p></div>`;
      const draw=()=>{const o=build(items,on,pf);box.querySelector('[data-ppb-hero]').innerHTML=o.hero;box.querySelector('[data-ppb-body]').innerHTML=o.body;box.querySelectorAll('[data-ppb]').forEach(b=>b.classList.toggle('on',on.has(b.dataset.ppb)));};
      box.querySelector('.ppb-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-ppb]');if(!b)return;const t=b.dataset.ppb;if(on.has(t))on.delete(t);else on.add(t);draw();});
      draw();
      if(!old)document.querySelector('.ppx-cmpx').insertAdjacentElement('afterend',box);
    }finally{busy=false;}
  }
  let t=0;const later=()=>{clearTimeout(t);t=setTimeout(paint,200);};
  new MutationObserver(later).observe(document.documentElement,{childList:true,subtree:true});
  window.addEventListener('hashchange',later);later();
  window.ppBetter={profileFor,readItem,reason,build,pairs,topicsOf,PROFILES,SP};
})();
