/* Audience: what visitors look at, search and order. No name, no phone, no cookie; a visitor who asks not to be tracked is not.
   Alone in the page it keeps the visits of this browser. On the shop's own hosting, TRACK_URL sends them to the server, which adds the town. */
const TRACK_URL=window.SHOP_TRACK||'';
const LOG={max:800,off:navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'};
try{const x=localStorage.getItem('mag-nolog');if(x)LOG.off=x==='1'}catch(e){}
/* the visitor's own choice, on the terms page */
function optOut(x){LOG.off=x;try{localStorage.setItem('mag-nolog',x?'1':'0');if(x){localStorage.removeItem('mag-v');localStorage.removeItem('mag-log');VID=''}else if(!VID){VID=rid();localStorage.setItem('mag-v',VID)}}catch(e){}}
const logGet=()=>{try{const x=JSON.parse(localStorage.getItem('mag-log'));return Array.isArray(x)?x:[]}catch(e){return[]}};
const rid=()=>Math.random().toString(36).slice(2,10);
let VID=(()=>{try{let v=localStorage.getItem('mag-v');if(!v&&!LOG.off){v=rid();localStorage.setItem('mag-v',v)}return v||''}catch(e){return''}})();
/* a visit ends after 30 minutes without activity */
let SES=(()=>{try{return JSON.parse(sessionStorage.getItem('mag-s'))||null}catch(e){return null}})();
const srcOf=()=>{const u=new URLSearchParams(location.search).get('utm_source');if(u)return u.slice(0,40);let h='';try{h=new URL(document.referrer).hostname.replace(/^(www|m|l|lm)\./,'')}catch(e){}
 return!h||h===location.hostname||/claude(usercontent)?\.(ai|com)$/.test(h)?'direct':/google\./.test(h)?'Google':/bing\./.test(h)?'Bing':/facebook|fb\./.test(h)?'Facebook':/instagram/.test(h)?'Instagram':/whatsapp|wa\.me/.test(h)?'WhatsApp':/linkedin/.test(h)?'LinkedIn':/tiktok/.test(h)?'TikTok':h};
const devOf=()=>innerWidth<700?'Téléphone':innerWidth<1100&&matchMedia('(pointer:coarse)').matches?'Tablette':'Ordinateur';
let sendQ=[],sendT=0;
function flush(){if(!sendQ.length||!TRACK_URL)return;const b=JSON.stringify(sendQ.splice(0,50));if(!navigator.sendBeacon?.(TRACK_URL,b))fetch(TRACK_URL,{method:'POST',body:b,keepalive:true}).catch(()=>{})}
/* e: page, search, none (search without result), product, add, quote, order, contact, service, find */
function hit(e,d=''){
 if(LOG.off||document.body.dataset.v==='admin')return;
 window.shopEvent?.(e,d);
 const n=Date.now();if(!SES||n-SES.t>18e5)SES={id:rid(),src:srcOf(),dev:devOf()};SES.t=n;try{sessionStorage.setItem('mag-s',JSON.stringify(SES))}catch(x){}
 const ev={t:n,v:VID,s:SES.id,e,d:String(d).slice(0,80),src:SES.src,dev:SES.dev,lg:document.documentElement.lang};
 if(TRACK_URL){sendQ.push(ev);clearTimeout(sendT);sendT=setTimeout(flush,1500)}
 else{const l=logGet();l.push(ev);try{localStorage.setItem('mag-log',JSON.stringify(l.slice(-LOG.max)))}catch(x){}}
}
addEventListener('pagehide',flush);
