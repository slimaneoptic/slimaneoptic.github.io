/* The shop: catalogue, search, motor selector, replacement finder, list, product, cart, order, quote. The back office is in admin.js. */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};
const ic=(n,c='')=>`<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const strip=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[’']/g,' ').replace(/[–—]/g,'-').replace(/\s*×\s*/g,'x');
const cmp=s=>strip(s).replace(/[^a-z0-9\u0621-\u064a]/g,'');
const slug=s=>strip(s).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const num=s=>parseFloat(String(s).replace(',','.'));
const r2=n=>Math.round((n+Number.EPSILON)*100)/100;

/* ---------- the shop's own details, set in the back office ---------- */
const SHOP={...SHOP0,...store.get('mag-shop')};
const telNum=x=>{let d=String(x||'').replace(/[^\d+]/g,'').replace(/^\+|^00/,'').replace(/^212 ?0/,'212');if(/^0[5-8]\d{8}$/.test(d))d='212'+d.slice(1);else if(/^[5-8]\d{8}$/.test(d))d='212'+d;return d};
/* a Moroccan number, or a foreign one written with its country code */
const telOk=x=>{const s=String(x||'').replace(/[\s.\-()/]/g,'');return /^(?:0|\+?212|00212)[5-8]\d{8}$/.test(s)||/^(?:\+|00)(?!212)\d{8,15}$/.test(s)};
/* without a number yet, WhatsApp opens on the choice of a contact */
const waLink=x=>`https://wa.me/${telNum(SHOP.wa)}${x?`?text=${encodeURIComponent(x.replace(/[\u2060\u2066\u2069]/g,''))}`:''}`;

/* ---------- catalogue (base list + changes made in the back office) ---------- */
const CM=Object.fromEntries(CATS.map(c=>[c.id,c]));
const SM={};CATS.forEach(c=>c.subs.forEach(([k,fr,ar])=>SM[`${c.id}-${k}`]={id:`${c.id}-${k}`,cat:c.id,fr,ar}));
let cs=store.get('mag-cat');if(!cs||typeof cs!=='object')cs={};cs.over=cs.over||{};cs.added=Array.isArray(cs.added)?cs.added:[];
const stState=(s0,q)=>s0==='r'?(q>0?'r':'o'):q<=0?'o':q<=2?'l':'s';
function subOf(p){const n=strip(p.name),a=p.art;switch(p.cat){
 case'variateurs':return/mono/.test(n)?'mono':'tri';
 case'automates':return a==='hmi'||/ecran|ihm|pupitre/.test(n)?'ihm':p.s0==='r'?'recond':a==='io'||/^module/.test(n)?'es':/s7-1200/.test(n)?'s71200':'autres';
 case'capteurs':return a==='encoder'||/codeur/.test(n)?'cod':a==='photo'||a==='fibre'||/photo|fibre/.test(n)?'photo':/ultrason/.test(n)?'us':a==='float'||/niveau|flotteur/.test(n)?'niv':/capacitif/.test(n)?'cap':'ind';
 case'temperature':return a==='probe'||/sonde|thermocouple/.test(n)?'sonde':/convertisseur/.test(n)?'conv':/resistance|cable/.test(n)?'chauffe':'reg';
 case'protection':return/relais thermique/.test(n)?'therm':/contacteur/.test(n)?'cont':/disjoncteur moteur/.test(n)?'gv':/sectionneur/.test(n)?'sect':/disjoncteur/.test(n)?'disj':/statique/.test(n)?'ssr':'alim';
 case'relais':return a==='reg'||/compteur|tachymetre/.test(n)?'cpt':/securite/.test(n)?'secu':'ctrl';
 case'commande':return/arret d urgence/.test(n)?'au':/commutateur/.test(n)?'com':/position|fin de course/.test(n)?'fdc':'bp';
 case'motion':return/variateur/.test(n)?'sd':'sm';
 default:return a==='joint'||/jonction/.test(n)?'jonc':/m12|m8/.test(n)?'m12':'sig'}}
/* drawing for a product added by hand: guess from its sub-family */
const ARTSUB={ihm:'hmi',es:'io',cod:'encoder',photo:'photo',sonde:'probe',conv:'relay',chauffe:'heater',therm:'thermal',cont:'contactor',gv:'gv2',disj:'mcb',sect:'rot',ssr:'ssr',alim:'psu',bp:'pb',au:'estop',com:'sel',fdc:'limit',sm:'servo',sd:'drive',sig:'cable',m12:'cable',jonc:'joint',niv:'float'};
const arName=n=>{let x=n;for(const[r,v]of NAR)if(r.test(n)){x=n.replace(r,v);break}for(const[r,v]of NAT)x=x.replace(r,v);return x};

/* Spelling-proof words: the consonants, the same for "kontakteur", "contacteur" and "كونطاكتور". */
const ARL={'ب':'b','ت':'t','ث':'t','ج':'j','ح':'','خ':'k','د':'d','ذ':'d','ر':'r','ز':'s','س':'s','ش':'s','ص':'s','ض':'d','ط':'t','ظ':'d','غ':'k','ف':'f','ق':'k','ك':'k','ل':'l','م':'m','ن':'n','گ':'k','ڤ':'f','پ':'b','چ':'j'};
const skel=w=>{let s=strip(w);
 if(/[\u0621-\u06ff]/.test(s))s=[...(s.length>4?s.replace(/^ال/,''):s)].map(c=>ARL[c]||'').join('').replace(/sj/g,'j');
 else s=s.replace(/[^a-z]/g,'').replace(/(.)s$/,'$1').replace(/ph/g,'f').replace(/qu|ck|q/g,'k').replace(/ch|sh/g,'s').replace(/th/g,'t').replace(/c(?=[eiy])/g,'s').replace(/c/g,'k').replace(/g(?=[eiy])/g,'j').replace(/g/g,'k').replace(/sj/g,'j').replace(/x/g,'ks').replace(/[vw]/g,'f').replace(/p/g,'b').replace(/z/g,'s').replace(/[aeiouyh]/g,'');
 return s.replace(/(.)\1+/g,'$1')};
const KW={1:.75,1.5:1.1,2:1.5,3:2.2,4:3,5:4,5.5:4,7.5:5.5,10:7.5,15:11,20:15};
const rng=(x,re)=>[...x.matchAll(re)].map(m=>[num(m[1]),num(m[2]||m[1])]);
const sq=s=>strip(s).replace(/\s/g,'').replace(/[–-]/g,'-');
/* the short values of the card, unless the full list already says them */
const allSpec=(key,sp)=>[...key.filter(([l,v])=>!sp.some(([a,b])=>sq(b).includes(sq(v))||strip(a)===strip(l)||(sp.length>3&&strip(a).startsWith(strip(l).replace(/s$/,''))))),...sp];
let P=[],PM={},ALL=[];
function build(){
 ALL=[...P0,...cs.added].map(([id,cat,brand,name,ref,short,price,s,a,x])=>{x=x||{};const o=cs.over[id]||{},c=CM[o.cat||cat]||CATS[0];
  name=o.name||name;brand=o.brand||brand;
  const p={id,cat:c.id,brand,name,ref,short:short||'',price:+(o.price??price)||0,s0:s[0],s:s[0],q:+s.slice(1)||0,art:a||'',v:x.v,eq:x.eq,u:x.u,added:!!x.added,hid:!!o.hid};
  if(o.q!=null){p.q=o.q;p.s=stState(p.s0,o.q)}
  const k=subOf(p);p.sub=`${p.cat}-${k}`;if(!p.art)p.art=ARTSUB[k]||c.art;
  p.ar=arName(name);p.key=(o.spec||x.spec||KEY[id]||'').split(';').filter(Boolean).map(y=>y.split('|'));p.spec=p.key.slice(0,3);
  const F=FACTS[id]||{};p.all=allSpec(p.key,o.spec?[]:F.specs||[]);p.url=F.url||'';p.end=F.end||'';
  const sv=p.all.map(y=>y[1]).join(' '),sm=SM[p.sub],all=[name,p.short,p.key.map(y=>y[1]).join(' ')].join(' ');
  p.nm=strip(`${name} ${p.ar}`);p.rc=cmp(ref);p.nc=cmp(name);
  p.h=strip([name,p.ar,brand,ref,p.short,sv,sm.fr,sm.ar,c.fr,c.ar,c.tags,x.tags||''].join(' | '));
  p.ho=strip([name,p.ar,brand,ref,p.short,sv,sm.fr,sm.ar,x.tags||''].join(' | '));
  const W={};[[`${name} ${p.ar}`,6],[`${sm.fr} ${sm.ar}`,5],[x.tags||'',4],[`${c.fr} ${c.ar} ${c.tags}`,2],[p.short,2]].forEach(([y,w])=>strip(y).split(/[^a-z\u0621-\u06ff]+/).forEach(z=>{const s=skel(z);if(s.length>1&&!(W[s]>=w))W[s]=w}));
  p.W=Object.entries(W);p.wb=strip(brand).split(/[^a-z]+/).map(skel).filter(z=>z.length>1);
  p.kw=[...rng(all,/(\d+(?:,\d+)?)\s*kW/g).map(y=>y[0]),...rng(all,/(\d+) W(?![a-z])/g).map(y=>y[0]/1000)];
  p.am=rng(all,/(\d+(?:,\d+)?)(?:[–-](\d+(?:,\d+)?))?\s*A(?![a-zA-Zà-ÿ])/g);p.vo=rng(all,/(\d+)(?:[–-](\d+))?\s*V(?![a-zA-Z])/g);
  return p});
 P=ALL.filter(p=>!p.hid);PM=Object.fromEntries(P.map(p=>[p.id,p]));
}
build();
const brandsOf=l=>{const m={};l.forEach(p=>m[p.brand]=(m[p.brand]||0)+1);return Object.entries(m).sort((a,b)=>(a[0]==='Générique')-(b[0]==='Générique')||b[1]-a[1]||a[0].localeCompare(b[0]))};
/* products that work with this one, each with the reason */
const accOf=p=>(ACC[p.id]||[]).map(([i,w])=>[PM[i],w]).filter(x=>x[0]);

/* ---------- old references and what replaces them ---------- */
const RX=REPL.map((r,i)=>{const m=r.old.match(/^(.*\d)x(-.*)$/);return{...r,i,k:cmp(r.old),re:m?new RegExp(`^${cmp(m[1])}[a-z]${cmp(m[2])}$`):null}});
/* does this reference belong to the family? ATV32 covers ATV32HU15M2, not ATV320 */
const inFam=(k,f)=>f.length>2&&k.startsWith(f)&&!(/\d$/.test(f)&&/^\d/.test(k.slice(f.length)));
/* the entry for what was typed: the exact reference first, then the longest family it belongs to */
function repFind(q){
 const k=cmp(q);if(k.length<3)return null;
 const ex=RX.find(r=>r.k===k||r.re?.test(k));if(ex)return ex;
 if(P.some(p=>p.rc===k))return null;
 const fam=RX.filter(r=>inFam(k,r.k)||(r.al&&(k.startsWith(cmp(r.al))))).sort((a,b)=>b.k.length-a.k.length)[0];if(fam)return fam;
 if(k.length>5){const l=RX.filter(r=>r.k.startsWith(k));if(l.length&&l.every(r=>r.new===l[0].new))return l[0]}
 return null}
const repNew=r=>{const n=cmp(r.new);return P.find(p=>p.rc===n)||(n.length>5&&/^lc1d/.test(n)?P.find(p=>p.rc.startsWith(n)):undefined)};
const newOf=r=>{const p=repNew(r);return p?[p]:P.filter(x=>inFam(x.rc,cmp(r.new)))};
const oldOf=p=>RX.filter(r=>!r.soon&&repNew(r)===p);

/* ---------- state ---------- */
const CITY=Object.fromEntries(CITIES.map(c=>[c.id,c]));
const nof=()=>({cat:'',subs:[],brands:[],stock:false,sp:{}});
const PAGE=24;
const st={lang:'fr',tx:'ttc',vw:'card',cart:{},city:'fes',dm:'pick',sort:'rel',q:'',f:nof(),n:PAGE,view:'home',pid:'',last:'',atab:'prod',mk:1.5,ma:'',ms:'tri',mm:'dir',rq:'',who:{}};
let orders=store.get('mag-orders');if(!Array.isArray(orders))orders=[];
const KEEP=['cart','lang','tx','vw','city','dm','last','mk','ma','ms','mm','who'];
const save=()=>store.set('mag-store',Object.fromEntries(KEEP.map(k=>[k,st[k]])));
const saveCat=()=>store.set('mag-cat',cs),saveOrd=()=>store.set('mag-orders',orders);
/* in Arabic, a number and its Latin unit stay in reading order */
/* in Arabic every Latin run keeps its own left-to-right order: TeSys D 18 A, AC-3 (≤ 440 V), 45 × 77 mm. Tags are left alone */
const RUN=/[A-Za-zÀ-ÿ0-9][^\u0600-\u06ff\u2066\u2069\n]*/g;
const iso=s=>typeof s!=='string'?s:s.split(/(<[^>]*>|&[a-z#0-9]+;)/).map((x,i)=>i%2?x:x.replace(RUN,m=>{let r=m.replace(/[^A-Za-zÀ-ÿ0-9%)²°]+$/,'');while(r.endsWith(')')&&r.split('(').length<r.split(')').length)r=r.slice(0,-1).replace(/[^A-Za-zÀ-ÿ0-9%)²°]+$/,'');return`\u2066${r}\u2069${m.slice(r.length)}`})).join('');
const t=(k,...a)=>{const v=S[st.lang][k]??S.fr[k],x=typeof v==='function'?v(...a):v;return st.lang==='ar'?iso(x):x};
const nf0=new Intl.NumberFormat('fr-FR'),nf2=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=n=>{const r=r2(n);return(Number.isInteger(r)?nf0.format(r):nf2.format(r)).replace(/\u202f/g,'\u00a0')};
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const dh=n=>`<bdi>${money(n)}</bdi> ${t('dh')}`,dhT=n=>`${money(n)}\u00a0${t('dh')}`;
const other=()=>st.tx==='ttc'?'ht':'ttc';
const pv=(p,x=st.tx)=>x==='ttc'?r2(p.price*1.2):p.price;
const lineV=(p,q,x=st.tx)=>x==='ttc'?r2(p.price*q*1.2):r2(p.price*q);
const L=(o,s)=>st.lang==='ar'?iso(s?o.sa:o.ar):(s?o.sf:o.fr);
/* keep a number with its unit, and a range in one piece */
const nb0=s=>String(s).replace(/([≤≥<>]) (?=\d)/g,'$1\u00a0').replace(/ (?=[AD]C\b)/g,'\u00a0').replace(/(\d) (?=(?:kW|W|V|A|mm²?|m|CV|kA|mA|°C|kg|Hz|NO|NF|N·m|tr\/min)(?![a-zà-ÿA-Z]))/g,'$1\u00a0').replace(/(\d) × (?=\d)/g,'$1\u00a0×\u00a0').replace(/(\d)–(?=\d)/g,'$1\u2060–\u2060');
const nb=s=>st.lang==='ar'?iso(nb0(s)):nb0(s);
const nameOf=p=>nb(st.lang==='ar'?p.ar:p.name);
const cname=(id,s)=>L(CM[id],s);
const lab=l=>st.lang==='ar'?nb(LAB[l]||l):l,vtx=v=>st.lang==='ar'?iso(VAL[v]||v.replace(/ ana$/,' أنالوجيك')):v,
 sep=()=>st.lang==='ar'?'، ':', ',
 bname=b=>st.lang==='ar'&&b==='Générique'?'جنيريك':b,
 tname=x=>nb(st.lang==='ar'?x.replace(/ mono\b/,' مونو').replace(/ tri\b/,' تري').replace(/, toute la gamme/,'، السلسلة كاملة').replace(/^Variateur /,'فارياتور ').replace(/^Contacteur /,'كونطاكتور ').replace(/^Régulateur /,'ريكيلاتور ').replace(/, bobine /,'، بوبينة '):x);
const stx=p=>p.s==='o'&&p.s0==='r'?t('st_c'):t('st_'+p.s);
const stock=p=>`<span class="st ${p.s}">${esc(stx(p))}</span>`;
const pts=p=>p.short.split(' · ').filter(Boolean);
const count=()=>Object.values(st.cart).reduce((a,b)=>a+b,0);

/* ---------- search ---------- */
const SYN={'حمر':'rouge','حمراء':'rouge','خضر':'vert','خضراء':'vert','صفر':'jaune','بلاك':'plaque','تريفازي':'tri','مونوفازي':'mono','مونو':'mono','تري':'tri','triphase':'tri','monophase':'mono','red':'rouge','green':'vert','breaker':'disjoncteur','drive':'variateur','sensor':'capteur','vfd':'variateur','plc':'automate'};
const STOP=new Set('de du des la le les un une pour avec et en d l a au aux ديال د فـ و مع بغيت شي واحد'.split(' '));
const UNIT={kw:'kw',cv:'cv',ch:'cv',hp:'cv',a:'a',amp:'a',amps:'a',ampere:'a',amperes:'a',v:'v',volt:'v',volts:'v','امبير':'a','فولط':'v'};
const VOLT=n=>[n===220||n===230||n===240?230:n===380||n===400||n===415?400:n];
const inV=(p,n)=>p.vo.some(([a,b])=>a===b?VOLT(a)[0]===VOLT(n)[0]:n>=a-(n===220||n===230?20:10)&&n<=b+5);
const inA=(p,n)=>{let b=0;p.am.forEach(([x,y])=>{if(x===y?x===n:n>=x&&n<=y)b=Math.max(b,x===y?8:6)});return b};
function lev1(a,b){if(Math.abs(a.length-b.length)>1)return false;let i=0;while(i<a.length&&a[i]===b[i])i++;const x=a.slice(i),y=b.slice(i);return x.slice(1)===y.slice(1)||x===y.slice(1)||x.slice(1)===y}
function parseQ(q){
 const u=[],rest=(' '+strip(q)+' ').replace(/(\s)(\d+(?:[.,]\d+)?)\s*([a-z\u0621-\u064a]+)(?=\s)/g,(m,_,n,x)=>{if(!UNIT[x])return m;u.push([UNIT[x],num(n)]);return' '});
 const tk=rest.split(/[\s,;/]+/).map(x=>SYN[x]||x).filter(x=>x&&!STOP.has(x)&&x!=='-');return{u,tk};
}
const unitHit=(p,[k,n])=>k==='kw'?(p.kw.includes(n)?8:0):k==='cv'?(p.kw.includes(KW[n]??-1)?8:0):k==='a'?inA(p,n):inV(p,n)?6:0;
function tokHit(p,tk){
 const c=cmp(tk);if(!c)return 0;
 if(/^\d+([.,]\d+)?$/.test(tk)){const n=num(tk);let h=0;if(c.length>1&&p.rc.includes(c))h=5;if([12,24,48,110,220,230,380,400].includes(n)&&inV(p,n))h=Math.max(h,6);if(inA(p,n))h=Math.max(h,6);if(p.kw.includes(n))h=Math.max(h,5);if(!h&&new RegExp(`(^|[^\\d])${c}([^\\d]|$)`).test(p.h))h=3;return h}
 let h=0;if(c.length>1&&p.rc.startsWith(c))h=12;else if(c.length>2&&p.rc.includes(c))h=9;
 if(new RegExp(`(^|[^a-z0-9\u0621-\u064a])${tk.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}`).test(p.nm))h=Math.max(h,p.nm.startsWith(tk)?10:7);else if(tk.length>2&&p.h.includes(tk))h=Math.max(h,3);
 if(/\d/.test(tk)){if(!h&&c.length>2&&(p.nc.includes(c)||cmp(p.h).includes(c)))h=5;return h}
 const s=skel(tk);if(s.length>1&&p.wb.some(w=>w===s||(s.length>3&&lev1(w,s))))h=Math.max(h,5);if(s.length>1)for(const[w,v]of p.W){if(w===s)h=Math.max(h,v);else if(s.length>2&&(s.length>3?w.includes(s):w.startsWith(s)||w.endsWith(s)))h=Math.max(h,v-1);else if(s.length>3&&w.length>3&&lev1(w,s))h=Math.max(h,v-2)}
 return Math.max(0,h);
}
/* returns {r: products, near: true when nothing matched every word} */
function search(q){
 const{u,tk}=parseQ(q),n=u.length+tk.length,whole=cmp(q);if(!n&&!whole)return{r:[],near:false};
 const full=[],part=[];
 for(const p of P){
  let sc=0,hit=0,weak=0;
  if(whole.length>2&&p.rc.startsWith(whole)){full.push([60+(p.rc===whole?20:0),p]);continue}
  u.forEach(x=>{const h=unitHit(p,x);if(h){hit++;sc+=h}});
  for(let i=0;i<tk.length;i++){
   const j=i+1<tk.length?cmp(tk[i]+tk[i+1]):'';
   if(j.length>3&&/\d/.test(j)&&/[a-z]/.test(j)&&(p.rc.includes(j)||p.nc.includes(j))){hit+=2;sc+=20;i++;continue}
   const h=tokHit(p,tk[i]);if(h){hit++;sc+=h;if(h<4&&!p.ho.includes(tk[i]))weak=1}}
  if(hit===n&&n)full.push([sc,p,weak]);else if(hit&&hit>=n/2)part.push([sc,p])}
 const own=full.filter(x=>!x[2]);if(own.length)full.splice(0,full.length,...own);
 const by=(a,b)=>b[0]-a[0]||(a[1].s==='o')-(b[1].s==='o');
 return full.length?{r:full.sort(by).map(x=>x[1]),near:false}:{r:part.sort(by).slice(0,12).map(x=>x[1]),near:part.length>0};
}
function hl(text,q){
 const s=String(text),low=s.toLowerCase(),mk=new Array(s.length).fill(0);
 if(low.length===s.length)q.toLowerCase().split(/\s+/).filter(x=>x.length>1).forEach(k=>{let i=low.indexOf(k);while(i>-1){for(let j=i;j<i+k.length;j++)mk[j]=1;i=low.indexOf(k,i+k.length)}});
 let o='',on=0;for(let i=0;i<s.length;i++){if(mk[i]&&!on){o+='<mark>';on=1}if(!mk[i]&&on){o+='</mark>';on=0}o+=esc(s[i])}return on?o+'</mark>':o;
}
const famHits=q=>{const{tk}=parseQ(q),w=tk.filter(x=>x.length>2&&!/\d/.test(x)).map(skel).filter(x=>x.length>1);if(!w.length)return[];
 return Object.values(SM).filter(s=>{const f=strip(`${s.fr} ${s.ar}`).split(/[^a-z\u0621-\u06ff]+/).map(skel);return w.every(x=>f.some(y=>y===x||(x.length>2&&y.startsWith(x))))}).slice(0,4)};
const repRow=(r,c='')=>`<a class="rph ${c}" href="#remplacer" data-rep="${r.i}"><span class="i-w">${ic('swap')}</span><span><b><bdi>${esc(r.old)}</bdi></b> ${esc(t(r.soon?'rSoon':'rOld'))}. ${esc(t('rBy'))} <b><bdi>${esc(r.new)}</bdi></b></span></a>`;
{
 const inp=$('#q1'),box=$('#r1');let act=-1,items=[],quiet=false;
 /* the browser scrolls to a field that gets the focus: the page behind is kept where it was */
 let y0=null;const hold=()=>{scrollTo(0,y0);if(left[cur])left[cur].y=y0};
 const shut=()=>{if(!full())return;document.body.classList.remove('sopen');close();inp.blur();hold();y0=null},full=()=>document.body.classList.contains('sopen');
 const rec=q=>{q=q.trim().slice(0,60);if(q)store.set('mag-rec',[q,...(store.get('mag-rec')||[]).filter(x=>x!==q)].slice(0,5))};
 const close=()=>{box.hidden=true;inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant');act=-1};
 /* phone, nothing typed yet: the last searches, then every way into the catalogue */
 const begin=()=>{const r=store.get('mag-rec')||[];items=[];
  box.innerHTML=(r.length?`<div class="sst"><p>${esc(t('recent'))}<button type="button" data-rclr>${esc(t('erase'))}</button></p>${r.map(q=>`<button type="button" class="srq" data-rq="${esc(q)}">${ic('clock')}<bdi>${esc(q)}</bdi></button>`).join('')}</div>`:'')
   +`<div class="sst"><a class="srq" href="#moteur">${ic('motor')}${esc(T_('n.mot','Choisir selon le moteur'))}</a><a class="srq" href="#remplacer">${ic('swap')}${esc(T_('n.rep','Remplacer une pièce'))}</a><a class="srq" href="#introuvable">${ic('file')}${esc(T_('n.quick','Commande par référence'))}</a></div>
   <div class="sst sfm">${CATS.map(c=>`<a href="#c-${c.id}"><span class="well">${artCat(c)}</span>${esc(L(c,true))}</a>`).join('')}</div>`;box.hidden=false};
 const draw=()=>{const q=inp.value.trim();$('#sclr').hidden=!inp.value;if(!q){if(full())begin();else close();return}
  const{r,near}=find(q),fh=famHits(q),rp=repFind(q);items=near&&rp?[]:r.slice(0,6);
  box.innerHTML=(rp?repRow(rp):'')+(fh.length?`<div class="rc">${fh.map(s=>`<a href="#s-${s.id}">${esc(L(s))}</a>`).join('')}</div>`:'')
   +(items.length?(near?`<p class="none">${esc(t('near'))}</p>`:'')+items.map((p,i)=>`<div class="it" role="option" id="r1-${i}" data-i="${i}" aria-selected="${i===act}"><span class="well">${art(p,'ia')}</span><span class="rn"><b><bdi>${hl(nameOf(p),q)}</bdi></b><code>${hl(p.ref,q)}</code></span><span class="rpx"><b>${dh(pv(p))}</b>${stock(p)}</span></div>`).join(''):rp?'':`<p class="none">${esc(t('noRes',q))}</p>`)
   +`<div class="sft">${items.length&&!near&&r.length>items.length?`<button type="button" data-all>${esc(t('seeAll',r.length))}</button>`:''}${!items.length||near?`<button type="button" data-ask>${esc(t('ask'))}</button>`:''}</div>`;
  box.hidden=false;inp.setAttribute('aria-expanded','true');
  if(act>=0)inp.setAttribute('aria-activedescendant',`r1-${act}`);else inp.removeAttribute('aria-activedescendant')};
 const run=()=>{const q=inp.value.trim(),hit=items[act];if(!q){inp.focus();return}rec(hit?hit.ref:q);close();inp.blur();if(hit)go('p-'+hit.id);else{const ex=P.find(p=>p.rc===cmp(q));if(ex)go('p-'+ex.id);else applyQ(q)}};
 inp.addEventListener('input',()=>{act=-1;draw()});
 inp.addEventListener('focus',()=>{if(quiet){quiet=false;return}if(phone.matches){if(!full()){if(y0==null)y0=scrollY;document.body.classList.add('sopen');layOn(shut);hold();requestAnimationFrame(()=>full()&&hold())}draw()}else if(st.view!=='list'||inp.value!==st.q)draw()});
 $('#sf1').addEventListener('pointerdown',()=>{if(!full())y0=scrollY},true);
 $('#sback').addEventListener('click',()=>{shut();if(st.view!=='list')inp.value='';else inp.value=st.q;layOff(shut)});
 $('#sclr').addEventListener('click',()=>{inp.value='';act=-1;draw();inp.focus()});
 box.addEventListener('touchmove',()=>inp.blur(),{passive:true});
 inp.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'){e.preventDefault();act=Math.min(act+1,items.length-1);draw()}
  else if(e.key==='ArrowUp'){e.preventDefault();act=Math.max(act-1,-1);draw()}
  else if(e.key==='Escape'){if(full()){e.stopPropagation();shut();layOff(shut);return}if(box.hidden)inp.value='';else e.stopPropagation();close()}});
 $('#sf1').addEventListener('submit',e=>{e.preventDefault();run()});
 box.addEventListener('mousedown',e=>e.preventDefault());
 box.addEventListener('click',e=>{const it=e.target.closest('.it'),q=inp.value.trim(),rq=e.target.closest('[data-rq]');
  if(rq){inp.value=rq.dataset.rq;run()}
  else if(e.target.closest('[data-rclr]')){store.set('mag-rec',[]);begin()}
  else if(it){const p=items[+it.dataset.i];rec(p.ref);close();inp.blur();go('p-'+p.id)}
  else if(e.target.closest('[data-all]')){rec(q);close();inp.blur();applyQ(q)}
  else if(e.target.closest('[data-ask]')){close();inp.blur();askRef(q)}
  else if(e.target.closest('a')&&!full()){close();inp.blur()}});
 $('#sf1').addEventListener('focusout',()=>setTimeout(()=>{if(!full()&&!$('#sf1').contains(document.activeElement))close()},150));
 $('#sf1').addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target!==inp){if(full()){shut();layOff(shut);return}close();quiet=true;inp.focus()}});
}
function applyQ(q){go('q-'+encodeURIComponent(q))}
/* open the part request form, already filled */
function askRef(ref,qty,brand){pend=()=>{$('#f-ref').value=ref||'';$('#f-qty').value=qty||1;$('#f-brand').value=brand||'';reqLinks();$('#f-ref').focus()};go('introuvable')}

/* ---------- routing: one address per page; going back finds the list as it was left ---------- */
let pend=null,byLink=false,cur=null,first=true;const left={};
try{history.scrollRestoration='manual'}catch(e){}
/* on a phone, Back closes the open layer (search, menu, filters) before it leaves the page */
const phone=matchMedia('(max-width:820px)');let lay=null;
function layOn(f){if(!phone.matches||lay===f)return;const old=lay;lay=f;if(old)old();else try{history.pushState({lay:1},'')}catch(e){lay=null}}
function layOff(f){if(lay===f){lay=null;if(history.state?.lay)history.back()}}
addEventListener('popstate',()=>{if(lay){const f=lay;lay=null;f()}});
function go(h){byLink=true;const f=lay,same=location.hash==='#'+h;lay=null;if(f)f();if(same){if(f&&history.state?.lay)history.back();route()}else if(f)location.replace('#'+h);else location.hash=h}
addEventListener('scroll',()=>{if(cur!==null&&left[cur])left[cur].y=scrollY},{passive:true});
function route(){
 let h='';try{h=decodeURIComponent(location.hash.slice(1))}catch(e){}
 const back=!byLink&&!first&&left[h];byLink=false;
 if(cur!==null&&st.view==='list'&&left[cur])Object.assign(left[cur],{q:st.q,f:st.f,n:st.n,sort:st.sort});
 let v='home';const r=h.slice(2);
 const list=f=>{v='list';if(back&&back.f){st.q=back.q;st.f=back.f;st.n=back.n;st.sort=back.sort}else{st.q='';st.f={...nof(),...f};st.n=PAGE;st.sort='rel'}};
 if(h==='catalogue')list({});
 else if(h.startsWith('q-')&&r.trim()){list({});st.q=r.trim();if(!back){const n=find(st.q);hit(n.r.length&&!n.near?'search':'none',st.q)}}
 else if(h.startsWith('c-')&&CM[r])list({cat:r});
 else if(h.startsWith('s-')&&SM[r])list({cat:SM[r].cat,subs:[r]});
 else if(h.startsWith('b-')){const b=P.find(p=>slug(p.brand)===r);if(b)list({brands:[b.brand]})}
 else if(h.startsWith('p-')&&PM[r]){v='product';st.pid=r}
 else if(h==='panier'||h==='commande')v='cart';
 else if(h==='merci')v=orders.some(o=>o.no===st.last)?'done':'home';
 else v={introuvable:'sourcing',remplacer:'replace',devis:'quote',conditions:'terms',services:'services',contact:'contact',admin:'admin',credits:'credits',moteur:'moteur'}[h]||'home';
 const y=back?back.y||0:0;cur=h;left[h]=left[h]||{y:0};
 $('#q1').value=v==='list'?st.q:'';
 show(v,true);scrollTo(0,y);if(!/^(q-|admin)/.test(h))hit(v==='product'?'product':'page',v==='product'?PM[r].ref:h||'accueil');
 if(!first&&!pend){const H=$(`[data-view="${v}"] h1`);if(H){H.tabIndex=-1;H.focus({preventScroll:true})}}
 first=false;if(pend){const f=pend;pend=null;f()}
}
const VIEWS={home:homeV,list:listV,product:productV,cart:cartV,done:doneV,quote:quoteV,replace:replaceV,terms:termsV,admin:()=>adminV(),credits:creditsV,moteur:()=>{motV();motTable()}};
const titleOf=v=>{const p=PM[st.pid];return v==='product'&&p?`${p.ref}, ${nameOf(p)}`:v==='list'?(window.SHOP_SITE&&st.q?'Recherche':$('#l-title').textContent):v==='home'?'':v==='quote'?'Devis':($(`[data-view="${v}"] h1`)?.textContent||'')};
function show(v,stay){
 st.view=v;document.body.dataset.v=v;
 $$('[data-view]').forEach(s=>s.hidden=s.dataset.view!==v);
 VIEWS[v]?.();mega(false);sheet(false);if(/cart|done|admin/.test(v))$('#toast').classList.remove('show');
 $$('.cats .cl2 a').forEach(a=>{const on=a.getAttribute('href')===location.hash||(v==='list'&&!st.q&&a.getAttribute('href')==='#c-'+st.f.cat);a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 $$('.tabs a').forEach(a=>{if(a.dataset.tab===v||(a.dataset.tab==='list'&&v==='product')||(a.dataset.tab==='cart'&&v==='quote'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 const ti=titleOf(v);document.title=(ti?ti+' | ':'')+SHOP.name;
 if(!stay)scrollTo(0,0);
}
function creditsV(){const g={};for(const id in PHOTO){const f=PHOTO[id];(g[f.f]=g[f.f]||{...f,refs:[]}).refs.push(PM[id]?.ref||id)}
 $('#credlist').innerHTML=Object.values(g).map(f=>`<li><span class="well"><img class="ph" src="p/s/${f.f}" alt="" loading="lazy"></span><div><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.ti)}</a><span>${esc(f.by)}, ${f.lu?`<a href="${esc(f.lu)}" target="_blank" rel="noopener">${esc(f.lic)}</a>`:esc(f.lic)}</span><small>${esc(f.refs.join(', '))}</small></div></li>`).join('')}
/* ---------- shared pieces ---------- */
const plate=(p,c='')=>p.spec.length?`<dl class="pl ${c}">${p.spec.map(([l,v])=>`<div><dt>${esc(lab(l))}</dt><dd><bdi>${esc(nb0(vtx(v)))}</bdi></dd></div>`).join('')}</dl>`:p.short?`<p class="shp"><bdi>${esc(pts(p).slice(0,3).join(', '))}</bdi></p>`:'';
const addB=(p,c='')=>{const n=st.cart[p.id];return `<button type="button" class="add ${c}${n?' in':''}" data-add="${p.id}" aria-label="${esc(t('add'))}, ${esc(p.ref)}${n?`, ${n} ${esc(t('inCart'))}`:''}">${ic(n?'check':'plus')}<span>${n?`${n} <em class="lg">${t('inCart')}</em><em class="sm">${t('inCartS',n)}</em>`:t('addS')}</span></button>`};
const priceB=p=>`<p class="pr"><b>${dh(pv(p))}</b><small>${t(st.tx)}${p.u?`, ${t('perm')}`:''}</small></p>`;
const card=p=>{const q=st.q&&st.view==='list'?st.q:'';return `<article class="pc"><a class="well" href="#p-${p.id}" tabindex="-1" aria-hidden="true">${art(p)}${p.s==='r'?`<span class="badge">${t('bR')}</span>`:''}</a><div class="pb">${plate(p)}<h3><a href="#p-${p.id}"><bdi>${q?hl(nameOf(p),q):esc(nameOf(p))}</bdi></a></h3><p class="br"><span>${esc(bname(p.brand))}</span> <code>${q?hl(p.ref,q):esc(p.ref)}</code></p>${stock(p)}<div class="pf">${priceB(p)}${addB(p)}</div></div></article>`};
/* one product on one line: motor kit, equivalents, accessories */
const line=(p,o={})=>`<li class="ln"><a class="${o.node?'nod':'well'}" href="#p-${p.id}" tabindex="-1" aria-hidden="true"${o.node?` data-n="${PHOTO[p.id]&&!IMGS[p.id]?PHOTO[p.id].f.replace('.webp',''):'any'}"`:''}>${art(p,'ia')}</a><div class="lt">${o.role?`<span class="role">${esc(o.role)}</span>`:''}<a href="#p-${p.id}"><bdi>${esc(nameOf(p))}</bdi></a><code>${esc(p.ref)}</code>${o.why?`<span class="why">${esc(o.why)}</span>`:''}${stock(p)}</div><div class="le">${priceB(p)}${addB(p)}</div></li>`;
const crumb=a=>[['#accueil',t('home')],...a].map(([h,l],i,x)=>i<x.length-1?`<a href="${h}">${esc(l)}</a><span aria-hidden="true">/</span>`:`<span aria-current="page">${esc(l)}</span>`).join('');
const stepper=(a,v)=>`<span class="stepper"><button type="button" ${a}="-1" aria-label="−">${ic('minus')}</button>${v}<button type="button" ${a}="1" aria-label="+">${ic('plus')}</button></span>`;
const nCat=id=>P.filter(p=>p.cat===id).length;
/* caption under a product photo: says when the photo shows a similar model, and credits the author */
function phCap(p){const f=PHOTO[p.id];if(IMGS[p.id])return'';if(!f)return `<figcaption>${t('noImg')}</figcaption>`;return `<figcaption>${f.ex?'':`${t('illu')}. `}<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.by)}, ${esc(f.lic)}</a></figcaption>`}

/* open or closed now, in Fès time */
const mins=x=>{const m=String(x||'').match(/^(\d+):(\d+)$/);return m?+m[1]*60+ +m[2]:null};
const week=()=>{const a=[mins(SHOP.o1),mins(SHOP.c1)],b=[mins(SHOP.o2),mins(SHOP.c2)],ok=x=>x[0]!=null&&x[1]>x[0]?x:null;return[null,ok(a),ok(a),ok(a),ok(a),ok(a),ok(b)]};
function openTxt(){
 const x=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Casablanca',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
 const d=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(x.weekday),m=+x.hour*60+ +x.minute,H=week(),f=v=>{const h=Math.floor(v/60),mn=v%60;return st.lang==='ar'?`${h}:${String(mn).padStart(2,'0')}`:`${h} h${mn?' '+String(mn).padStart(2,'0'):''}`};
 if(H[d]&&m>=H[d][0]&&m<H[d][1])return[true,t('opn',f(H[d][1]))];
 for(let i=0;i<8;i++){const k=(d+i)%7;if(!H[k]||(i===0&&m>=H[k][0]))continue;return[false,t('cls',`${i===0?t('today'):i===1?t('tomo'):t('days')[k]} ${t('at')} ${f(H[k][0])}`)]}
 return[false,''];
}

/* ---------- home ---------- */
/* conductors: l1 l2 l3 phases, n neutral, pe earth, c 24 V control (blue in IEC 60204), r 230 V control; capitals are power cables */
const WW={l1:2.7,l2:2.7,l3:2.7,n:1.9,pe:2.3,c:1.55,r:1.9,L1:5.4,L2:5.4,L3:5.4};
const f1=n=>Math.round(n*100)/100;
function wire(k,x0,y0,x1,y1,w,tag){
 const h=y1-y0,d=Math.abs(x1-x0)<.4?`M${f1(x1)} ${f1(y0)}V${f1(y1)}`:`M${f1(x0)} ${f1(y0)}v${f1(h*.16)}C${f1(x0)} ${f1(y0+h*.55)} ${f1(x1)} ${f1(y0+h*.42)} ${f1(x1)} ${f1(y0+h*.82)}V${f1(y1)}`;
 return `<g class="w w-${k.toLowerCase()}"><path class="wb" pathLength="1" d="${d}" stroke-width="${f1(w)}"/>${k==='pe'?`<path class="wy" d="${d}" stroke-width="${f1(w)}" stroke-dasharray="${f1(w*1.6)} ${f1(w*1.6)}"/>`:''}<path class="wh" pathLength="1" d="${d}" stroke-width="${f1(w*.28)}" transform="translate(${f1(-w*.2)})"/>${tag||''}</g>`;
}
const SC={w:844,h:284,rail:136,top:24,bot:246};
function railDraw(){
 let ws='',n=0;const slot=x=>Math.round((x-5)/10)*10+5;
 const dv=RAIL.map(([f,w,h,x,href,fr,ar,up,dn],i)=>{const y=SC.rail-h/2,run=(l,t)=>{const used={};l.forEach(([k,fx,fy])=>{const x1=x+fx*w,y1=y+fy*h,big=WW[k]>2,sl=big?x1:slot(x1),m=used[sl]=(used[sl]||0)+1,x0=big?x1:sl+(m-2)*1.7,y0=t?SC.top:SC.bot,mk=/^[lL]\d$/.test(k)?`<rect class="wt" x="${f1(x1-WW[k]*.62)}" y="${f1(t?y1-11-(k[1]*1):y1+6+(k[1]*1))}" width="${f1(WW[k]*1.24)}" height="4.2" rx=".5"/>`:'';ws+=wire(k,x0,y0,x1,y1,WW[k],mk).replace('<g ',`<g style="--d:${(i*70+(m%4)*25)}ms" `)})};
  run(up,1);run(dn,0);
  return `<a class="dv" href="#${href}" style="--x:${x};--y:${y};--w:${w};--h:${h};--i:${i}"><img src="p/r/${f}.webp" alt="" ><span>${esc(st.lang==='ar'?ar:fr)}</span></a>`}).join('');
 const sc=`<div class="sc" dir="ltr"><i class="du"></i><i class="din"></i><i class="dd"></i>${dv}<svg class="wr" viewBox="0 0 ${SC.w} ${SC.h}" aria-hidden="true">${ws}</svg></div>`;
 railGo(sc);
}
/* narrow screens: the cabinet drifts slowly and joins up with a second copy of itself (840 = whole number of duct and rail slots).
   A finger, a wheel or the keyboard takes over at once; it leaves again after a rest. It stands still out of sight and with reduced motion. */
const narrow=matchMedia('(max-width:1000px)'),calm=matchMedia('(prefers-reduced-motion:reduce)'),LOOP=840,PACE=22;
let drift=null,rest=0,railOn=true;
function railGo(sc){
 const R=$('#rail');drift?.cancel();drift=null;clearTimeout(rest);R.dir='ltr';R.scrollLeft=0;
 if(!narrow.matches||calm.matches||!R.animate){R.innerHTML=sc;if(st.lang==='ar')R.scrollLeft=R.scrollWidth;return}
 R.innerHTML=`<div class="tk">${sc}${sc.replace('class="sc"','class="sc" aria-hidden="true"').replace(/<a class="dv"/g,'<a class="dv" tabindex="-1"')}</div>`;
 const w=R.querySelector('.sc').getBoundingClientRect().width/SC.w*LOOP;if(!w)return;
 drift=R.firstChild.animate([{transform:'translateX(0)'},{transform:`translateX(${-w}px)`}],{duration:w/PACE*1e3,iterations:Infinity,direction:st.lang==='ar'?'reverse':'normal'});
 drift.w=w;if(!railOn)drift.pause();
}
/* from drifting to a plain strip under the finger, and back, without a jump */
function railHold(){clearTimeout(rest);const R=$('#rail');if(!drift||drift.held)return;const T=drift.w/PACE*1e3,k=(+drift.currentTime||0)%T/T;drift.held=true;drift.pause();const x=(st.lang==='ar'?1-k:k)*drift.w;drift.effect.updateTiming({delay:1e9});R.scrollLeft=x}
function railFree(){clearTimeout(rest);rest=setTimeout(()=>{const R=$('#rail');if(!drift?.held||R.contains(document.activeElement)&&document.activeElement.matches(':focus-visible'))return;const T=drift.w/PACE*1e3,k=R.scrollLeft%drift.w/drift.w;drift.effect.updateTiming({delay:0});drift.currentTime=(st.lang==='ar'?1-k:k)*T;R.scrollLeft=0;drift.held=false;if(railOn)drift.play()},3500)}
{const R=$('#rail');['touchstart','pointerdown','wheel','focusin'].forEach(v=>R.addEventListener(v,railHold,{passive:true}));['touchend','touchcancel','pointerup','wheel','scroll','focusout'].forEach(v=>R.addEventListener(v,()=>drift?.held&&railFree(),{passive:true}));
 if(window.IntersectionObserver)new IntersectionObserver(l=>{railOn=l[l.length-1].isIntersecting;if(drift&&!drift.held)railOn?drift.play():drift.pause()}).observe(R);
 let rw=innerWidth;addEventListener('resize',()=>{if(innerWidth!==rw){rw=innerWidth;if(st.view==='home')railDraw();else R.innerHTML=''}});calm.addEventListener?.('change',()=>{if(st.view==='home')railDraw()})}
function homeV(){
 if(!$('#rail').firstChild)railDraw();motV();
 $('#toprow').innerHTML=TOP.map(i=>PM[i]).filter(Boolean).map(card).join('');
 $('#famgrid').innerHTML=CATS.map((c,i)=>`<div class="fam${i<2||i===6?' wd':''}"><a class="well" href="#c-${c.id}" tabindex="-1" aria-hidden="true">${artCat(c,(i<2||i===6)&&!phone.matches)}</a><div><h3><a href="#c-${c.id}">${esc(L(c))}</a></h3><ul>${c.subs.slice(0,4).map(([k,fr,ar])=>`<li><a href="#s-${c.id}-${k}">${esc(st.lang==='ar'?iso(ar):fr)}</a></li>`).join('')}</ul></div></div>`).join('');
 $('#brandgrid').innerHTML=brandsOf(P).filter(([b])=>b!=='Générique').map(([b])=>`<a href="#b-${slug(b)}">${esc(b)}</a>`).join('');
}

/* ---------- motor selector ---------- */
const rangeOf=p=>{const x=(p.spec.find(y=>y[0]==='Réglage')||[])[1];if(!x)return null;const m=x.match(/([\d,]+)–([\d,]+)/);return m?[num(m[1]),num(m[2])]:null};
const spN=(p,k)=>num((p.spec.find(y=>y[0]===k)||[])[1]);
const inStockFirst=(a,b)=>(a.s==='o')-(b.s==='o');
function motPick(){
 const k=+st.mk,a=num(st.ma)||(MOT.find(m=>m[0]===k)||MOT[2])[2],inR=p=>{const r=rangeOf(p);return r&&a>=r[0]&&a<=r[1]};
 const vr=st.ms==='mono'||st.mm==='var';
 if(vr){const sup=st.ms==='mono'?'230':'400',d=P.filter(p=>p.cat==='variateurs'&&((p.spec.find(y=>y[0]==='Alimentation')||[])[1]||'').startsWith(sup)&&spN(p,'Puissance')>=k),mn=Math.min(...d.map(p=>spN(p,'Puissance')));
  return{k,a,vr,dr:d.filter(p=>spN(p,'Puissance')===mn).sort((x,y)=>inStockFirst(x,y)||x.price-y.price).slice(0,3)}}
 const co=P.filter(p=>p.sub==='protection-cont'&&/^LC1D/.test(p.ref)&&spN(p,'Courant')>=a).sort((x,y)=>spN(x,'Courant')-spN(y,'Courant'))[0];
 return{k,a,vr,gv:P.filter(p=>p.sub==='protection-gv'&&inR(p))[0],co,th:P.filter(p=>p.sub==='protection-therm'&&inR(p)&&(p.ref!=='LRD22'||(co&&spN(co,'Courant')>=25)))[0]};
}
const kwT=k=>nf0.format(k);
/* a 230/400 V motor coupled in delta on 230 V draws √3 times the current it takes at 400 V */
const DL=()=>st.ms==='mono'?Math.sqrt(3):1;
const motorSvg=(k,a)=>`<svg class="msv" viewBox="0 0 200 140" aria-hidden="true"><ellipse cx="96" cy="130" rx="82" ry="6" fill="rgba(20,24,28,.2)"/><path d="M50 112h26l4 14H44zM116 112h26l6 14h-36z" fill="#0c1f6b"/><rect x="150" y="70" width="38" height="13" rx="1.5" fill="url(#ms)"/><rect x="162" y="69" width="22" height="4" fill="#83898f"/><path d="M14 48q0-10 10-10h20v78H24q-10 0-10-10z" fill="url(#mb)"/><path d="M20 50v54M26 46v62M32 44v66" stroke="#0c1f6b" stroke-width="2.4"/><rect x="42" y="34" width="98" height="84" rx="4" fill="url(#mb)"/><path d="M42 41.5h98M42 49.5h98M42 57.5h98M42 65.5h98M42 73.500h98M42 81.500h98M42 89.500h98M42 97.500h98M42 105.500h98M42 112h98" stroke="#0c1f6b" stroke-width="2" opacity=".7"/><path d="M42 43.500h98M42 51.500h98M42 59.500h98M42 67.500h98M42 75.500h98M42 83.500h98M42 91.500h98M42 99.500h98" stroke="#8ea5f5" stroke-width="1" opacity=".5"/><path d="M140 38h8q8 0 8 9v58q0 9-8 9h-8z" fill="url(#mb)"/><rect x="68" y="8" width="54" height="28" rx="3" fill="url(#mb)"/><rect x="66" y="6" width="58" height="7" rx="2" fill="#2a4dc6"/><rect x="58" y="62" width="70" height="34" rx="2" fill="url(#gm)" stroke="#5d646b"/><text x="93" y="77" text-anchor="middle" font-size="13" font-weight="700" fill="#20242c">${k} kW</text><text x="93" y="91" text-anchor="middle" font-size="12" font-weight="600" fill="#20242c">${a} A</text></svg>`;
/* draw the conductors between two devices of the starter, from the real position of each photo */
let wro;
function wireUp(anim){
 $$('.wir').forEach(ul=>{if(!ul.offsetParent)return;if(ul.classList.contains('off')){ul.querySelector(':scope>.wr')?.remove();return}const o=ul.getBoundingClientRect(),nd=[...ul.querySelectorAll('.nod')].map(e=>{const b=(e.querySelector('img,svg,.blk')||e).getBoundingClientRect();return{x:b.left-o.left,y:b.top-o.top,w:b.width,h:b.height,t:TRM[e.dataset.n]||TRM.any,n:e.dataset.n}});let g='';
  for(let i=1;i<nd.length;i++){const A=nd[i-1],B=nd[i],two=A.n==='src2',from=A.t[1],to=two?[B.t[0][0],B.t[0][2]]:B.t[0];from.forEach(([x,y],j)=>{const e=to[j];if(!e||!B.w||!A.w)return;const k=two?['l1','n'][j]:'l'+(j+1);g+=wire(k,A.x+x*A.w,A.y+y*A.h,B.x+e[0]*B.w,B.y+e[1]*B.h,k==='n'?3.6:4.2).replace('<g ',`<g style="--d:${(i-1)*130+j*30}ms" `)})}
  let v=ul.querySelector(':scope>.wr');if(!v){v=document.createElementNS('http://www.w3.org/2000/svg','svg');v.setAttribute('class','wr');v.setAttribute('aria-hidden','true');ul.append(v)}v.setAttribute('viewBox',`0 0 ${f1(o.width)} ${f1(o.height)}`);v.innerHTML=g;v.classList.toggle('go',!!anim);
  if(!ul.dataset.o){ul.dataset.o=1;ul.addEventListener('load',()=>wireUp(),true);if(window.ResizeObserver){let first=1;new ResizeObserver(()=>{if(first){first=0;return}wireUp()}).observe(ul)}}});
}
function motV(){
 const box=$(`[data-view="${st.view==='moteur'?'moteur':'home'}"] .mbox`),r=motPick(),m=MOT.find(x=>x[0]===r.k)||MOT[2],va=st.ma||kwT(Math.round(m[2]*DL()*10)/10),keep=document.activeElement?.closest?.('.mbox')?document.activeElement.dataset:null;
 const sg=(k,v,l,dis)=>`<button type="button" data-m${k}="${v}" aria-pressed="${st[`m${k}`]===v}"${dis?' disabled':''}>${esc(l)}</button>`;
 const need=r.vr?r.dr:[r.gv,r.co],none=!need.length||need.some(x=>!x),kit=need.filter(Boolean),sum=(r.vr?kit.slice(0,1):kit).reduce((s,p)=>s+pv(p),0);
 const vt=st.ms==='mono'?t('mono'):t('tri');
 box.innerHTML=`<div class="mplate"><i class="rv"></i><i class="rv"></i><i class="rv"></i><i class="rv"></i>
  <p class="mpt"><b>3 ~ MOT</b><span>50 Hz</span><span>IEC 60034</span></p>
  <div class="mcells"><div><span>kW</span><b>${kwT(r.k)}</b></div><div><span>${st.lang==='ar'?'حصان':'CV'}</span><b>${kwT(m[1])}</b></div><div><span>V</span><b>${st.ms==='mono'?'230 Δ':'400'}</b></div><label><span>A</span><input id="mamp" inputmode="decimal" value="${va}" aria-label="${esc(t('moA'))}"></label></div>
  <fieldset><legend>${esc(t('moK'))} (kW)</legend><div class="kws">${MOT.map(([k])=>`<button type="button" data-mk="${k}" aria-pressed="${k===r.k}">${kwT(k)}</button>`).join('')}</div></fieldset>
  <fieldset><legend>${esc(t('mSup'))}</legend><div class="sg">${sg('s','tri',t('tri'))}${sg('s','mono',t('mono'))}</div></fieldset>
  ${st.ms==='mono'?'':`<fieldset><legend>${t('moS')}</legend><div class="sg">${sg('m','dir',t('mDir'))}${sg('m','var',t('mVar'))}</div></fieldset>`}</div>
 <a class="mbar" href="#moteur" data-mgo><span>${none?esc(t('mNone')):`<b><bdi>${esc((r.vr?kit.slice(0,1):kit).map(p=>p.ref).join(' + '))}</bdi></b><small>${dhT(sum)} ${t(st.tx)}</small>`}</span><em>${esc(t('mSee'))}</em></a>
 <div class="mres"><h3>${esc(t('mNeed'))}</h3>
  <ul class="lns wir${none?' off':''}">
   <li class="ln src"><span class="nod" data-n="${st.ms==='mono'?'src2':'src'}"><span class="blk">${(st.ms==='mono'?['L','N']:['L1','L2','L3']).map(x=>`<b>${x}</b>`).join('')}</span></span><div class="lt"><b>${esc(vt)}</b></div></li>
   ${(r.vr?r.dr.slice(0,1).map(p=>line(p,{role:t('moDr'),node:1})):[r.gv&&line(r.gv,{role:t('moGv'),node:1}),r.co&&line(r.co,{role:t('moCo'),node:1})]).filter(Boolean).join('')}
   <li class="ln mot"><span class="nod" data-n="mot">${motorSvg(kwT(r.k),va)}</span><div class="mfin">${none?`<p class="mnone">${esc(t('mNone'))}</p>`:''}<div class="ra">${!none&&!r.vr?`<button type="button" class="btn pri" data-kit="${kit.map(p=>p.id).join(' ')}">${t('mAll',dhT(sum))}</button>`:''}<a class="btn ghost" target="_blank" rel="noopener" href="${esc(waLink(t('mMsg',kwT(r.k),va,vt)))}">${ic('chat')}${t('mAsk')}</a></div></div></li>
  </ul>
  ${r.vr?(r.dr.length>1?`<ul class="lns alt">${r.dr.slice(1).map(p=>line(p,{role:t('moAlt')})).join('')}</ul>`:''):r.th?`<ul class="lns alt">${line(r.th,{role:t('moTh')})}</ul>`:''}
  </div><p class="mnote">${esc(st.ms==='mono'?t('moNoteV'):t('moNote'))}</p>`;
 const sig=[r.k,st.ms,st.mm,st.ma].join(),go=box.dataset.sig&&box.dataset.sig!==sig;box.dataset.sig=sig;wireUp(go);
 if(keep)for(const k of['mk','ms','mm'])if(keep[k])box.querySelector(`[data-${k}="${keep[k]}"]`)?.focus({preventScroll:true});
}

/* motor table: every reference in the catalogue is a link */
const refA=(ref,x)=>{const p=P.find(y=>y.rc===cmp(ref)||(ref.length>5&&y.rc.startsWith(cmp(ref))));return `${p?`<a href="#p-${p.id}">${esc(ref)}</a>`:`<span>${esc(ref)}</span>`}${x?`<small>${esc(nb(x+' A'))}</small>`:''}`};
function motTable(){
 const h=['mt.k:Puissance','mt.i:Intensité','mt.g:Disjoncteur moteur','mt.c:Contacteur','mt.t:Relais thermique'].map(x=>x.split(':'));
 $('#mtab').innerHTML=`<thead><tr>${h.map(([k,f])=>`<th scope="col">${esc(T_(k,f))}</th>`).join('')}</tr></thead><tbody>${START.map(r=>`<tr${r.kw===+st.mk?' class="on"':''}><th scope="row"><bdi>${kwT(r.kw)} kW</bdi><small><bdi>${kwT(r.cv)} ${st.lang==='ar'?'حصان':'CV'}</bdi></small></th><td data-l="${esc(T_('mt.i','Intensité'))}"><bdi>${kwT(r.a)} A</bdi></td><td data-l="${esc(T_('mt.g','Disjoncteur moteur'))}">${refA(r.gv,r.gr)}</td><td data-l="${esc(T_('mt.c','Contacteur'))}">${refA(r.co)}</td><td data-l="${esc(T_('mt.t','Relais thermique'))}">${refA(r.lr,r.lg)}</td></tr>`).join('')}</tbody>`;
}

/* ---------- replacement of an old reference ---------- */
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return''}};
const maker=u=>/(^|\.)(se|schneider-electric|siemens|abb|omron|deltaww|ls-electric|autonics|weintek|telemecaniquesensors|sick|pilz|pepperl-fuchs|phoenixcontact|meanwell)\.(com|eu|com\.cn)$/.test(host(u))&&!/^eshop\./.test(host(u));
const REX=()=>RX.filter(r=>r.ex).slice(0,4);
function repCard(r){
 const p=repNew(r);
 return `<div class="rcard"><div class="rold"><span>${esc(t(r.soon?'rSoonS':'rOldS'))}</span><b><bdi>${esc(r.old)}</bdi></b><small><bdi>${esc(tname(r.oldName))}</bdi></small></div><span class="rarr">${ic('swap')}</span>
 <div class="rnew">${p?`<a class="well" href="#p-${p.id}" tabindex="-1" aria-hidden="true">${art(p,'ia')}</a>`:''}<div><span>${esc(t('rBy'))}</span><b><bdi>${esc(r.new)}</bdi></b><small><bdi>${esc(tname(r.newName))}</bdi></small>${p?`<p class="pr"><b>${dh(pv(p))}</b><small>${t(st.tx)}</small></p>${stock(p)}`:''}</div></div>
 <div class="rnote"><h3>${esc(t('rWhat'))}</h3><p><bdi lang="fr">${esc(nb(r.note))}</bdi></p>${maker(r.src)?`<p class="rsrc">${esc(t('rSrc'))} <a href="${esc(r.src)}" target="_blank" rel="noopener"><bdi>${esc(host(r.src))}</bdi></a></p>`:''}${r.inf?`<p class="rsrc">${esc(t('rInf'))}</p>`:''}</div>
 <div class="ra">${p?`${addB(p,'pri')}`:''}<a class="btn ${p?'ghost':'pri'}" target="_blank" rel="noopener" href="${esc(waLink(t('rMsg',r.old,r.new)))}">${ic('chat')}${esc(t('rAsk'))}</a></div></div>`;
}
function repDraw(){
 const q=st.rq.trim(),r=q?repFind(q):REX()[0]||RX[0],p=q&&P.find(x=>x.rc===cmp(q));
 $$('[data-rpr]').forEach(b=>{b.innerHTML=r?repCard(r):`<div class="rcard no"><b>${esc(p?t('rCur',p.ref):t('rNone',q))}</b>${p?'':`<p>${esc(t('rNoneP'))}</p>`}<div class="ra">${p?`<a class="btn pri" href="#p-${p.id}">${esc(p.ref)}</a>`:`<button type="button" class="btn pri" data-askr="${esc(q)}">${esc(t('ask'))}</button>`}</div></div>`});
 $$('[data-rpe]').forEach(b=>b.innerHTML=REX().map(x=>`<button type="button" data-rex="${x.i}" aria-pressed="${!!r&&x.i===r.i}"><bdi>${esc(x.old)}</bdi></button>`).join(''));
 $$('[data-rpf] input').forEach(i=>{if(document.activeElement!==i||!q)i.value=q;i.placeholder=(REX()[1]||RX[0]).old});
}
let rbr='',rN=20;
function replaceV(){
 repDraw();const bs=[...new Set(RX.map(r=>r.brand))];
 $('#rb').innerHTML=bs.length>1?`<button type="button" data-rb="" aria-pressed="${!rbr}">${st.lang==='ar'?'الكل':'Tout'}</button>`+bs.map(b=>`<button type="button" data-rb="${esc(b)}" aria-pressed="${rbr===b}">${esc(b)}</button>`).join(''):'';
 const rl=RX.filter(r=>!rbr||r.brand===rbr),more=rl.length-rN;$('#rmore').hidden=more<=0;$('#rmore').textContent=t('rMore',more);
 $('#rtab').innerHTML=`<thead><tr><th scope="col">${esc(T_('rp.o','Ancienne'))}</th><th scope="col">${esc(T_('rp.n','Actuelle'))}</th><th scope="col">${esc(T_('rp.w','Ce qui change'))}</th></tr></thead><tbody>${rl.slice(0,rN).map(r=>{const p=repNew(r);return `<tr><td><b><bdi>${esc(r.old)}</bdi></b><small><bdi>${esc(tname(r.oldName))}</bdi></small></td><td>${p?`<a href="#p-${p.id}"><b><bdi>${esc(r.new)}</bdi></b></a>`:`<b><bdi>${esc(r.new)}</bdi></b>`}<small><bdi>${esc(tname(r.newName))}</bdi></small></td><td><bdi lang="fr">${esc(nb(r.note))}</bdi></td></tr>`}).join('')}</tbody>`;
}
$$('[data-rpf]').forEach(f=>f.addEventListener('submit',e=>{e.preventDefault();const i=f.querySelector('input');st.rq=i.value.trim();if(!st.rq){i.focus();return}if(phone.matches&&st.view==='home'){i.blur();go('remplacer');return}repDraw();if(innerWidth<900)f.closest('.rpw').querySelector('.rpr').scrollIntoView({block:'nearest',behavior:'smooth'})}));
const T_=(k,fr)=>st.lang==='ar'&&T[k]?iso(T[k]):fr;

/* ---------- list ---------- */
const FSP=['Puissance','Alimentation','Moteur','Courant','Réglage','Diamètre','Portée','Sortie','Format','Tension','Sorties','Écran','Pôles','Contacts'];
const spv=(p,l)=>(p.spec.find(y=>y[0]===l)||[])[1]||'';
const vnum=v=>{const n=num((v.match(/[\d,]+/)||['999999'])[0]);return/ W$/.test(v)?n/1000:n};
/* table view: the technical columns that most of the listed products share */
function tabRows(r){
 const n={};r.forEach(p=>p.key.forEach(([l])=>n[l]=(n[l]||0)+1));
 const cols=Object.entries(n).filter(x=>x[1]>=r.length*.55).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]),q=st.q;
 return `<table class="ltab"><thead><tr><th><span class="vh">Photo</span></th><th scope="col">${esc(t('prod'))}</th>${cols.map(c=>`<th scope="col" class="lc">${esc(lab(c))}</th>`).join('')}<th scope="col">${esc(t('avail'))}</th><th scope="col" class="lp">${esc(t('priceH'))} ${t(st.tx)}</th><th></th></tr></thead><tbody>${r.map(p=>`<tr><td><a class="well" href="#p-${p.id}" tabindex="-1" aria-hidden="true">${art(p,'ia')}</a></td><td class="ln2"><a href="#p-${p.id}"><bdi>${q?hl(nameOf(p),q):esc(nameOf(p))}</bdi></a><span>${esc(bname(p.brand))} <code>${q?hl(p.ref,q):esc(p.ref)}</code></span></td>${cols.map(c=>`<td class="lc"><bdi>${esc(nb0(vtx((p.key.find(y=>y[0]===c)||[])[1]||'')))}</bdi></td>`).join('')}<td>${stock(p)}</td><td class="lp"><b>${dh(pv(p))}</b>${p.u?`<small>${t('perm')}</small>`:''}</td><td>${addB(p)}</td></tr>`).join('')}</tbody></table>`;
}
/* the search, and for a reference no longer made, what replaces it */
const find=q=>{const a=search(q);if(a.r.length&&!a.near)return a;const o=repFind(q),n=o?newOf(o):[];return n.length?{...a,r:n,near:false}:a};
function listV(){
 const f=st.f,res=st.q?find(st.q):{r:P.slice(),near:false},base=res.r.filter(p=>!f.cat||p.cat===f.cat);
 const T0={s:p=>!f.subs.length||f.subs.includes(p.sub),b:p=>!f.brands.length||f.brands.includes(p.brand),a:p=>!f.stock||p.s!=='o'};
 const okSp=(p,x)=>Object.entries(f.sp).every(([l,v])=>l===x||!v.length||v.includes(spv(p,l)));
 const pass=(p,x)=>(x==='s'||T0.s(p))&&(x==='b'||T0.b(p))&&(x==='a'||T0.a(p))&&okSp(p,x);
 const r=base.filter(p=>pass(p)),o={s:0,l:1,r:2,o:3};
 if(st.sort==='asc')r.sort((a,b)=>a.price-b.price);else if(st.sort==='desc')r.sort((a,b)=>b.price-a.price);else if(st.sort==='av')r.sort((a,b)=>o[a.s]-o[b.s]);
 const oneSub=f.subs.length===1?SM[f.subs[0]]:null,oneB=!f.cat&&f.brands.length===1?f.brands[0]:'';
 const title=st.q?t('results',st.q):oneSub?L(oneSub):f.cat?cname(f.cat):oneB?t('brandT',oneB):t('allP');
 $('#l-title').textContent=title;$('#l-title').tabIndex=-1;$('#count').textContent=t('prods',r.length);
 $('#l-crumb').innerHTML=crumb([...(title===t('allP')?[]:[['#catalogue',t('allP')]]),...(f.cat&&!st.q?(oneSub?[['#c-'+f.cat,cname(f.cat)],['',L(oneSub)]]:[['',cname(f.cat)]]):[['',title]])]);
 const rp=st.q?repFind(st.q):null;$('#l-rep').innerHTML=rp?repRow(rp,'big'):'';
 $('#l-subs').innerHTML=f.cat&&!st.q?`<button type="button" data-sub="" aria-pressed="${!f.subs.length}">${st.lang==='ar'?'الكل':'Tout'}</button>`+CM[f.cat].subs.map(([k,fr,ar])=>{const id=`${f.cat}-${k}`;return base.some(p=>p.sub===id)?`<button type="button" data-sub="${id}" aria-pressed="${f.subs.includes(id)}">${esc(st.lang==='ar'?iso(ar):fr)}</button>`:''}).join(''):!st.q&&!f.brands.length?CATS.map(c=>`<a href="#c-${c.id}"><span class="well">${artCat(c)}</span>${esc(L(c,true))}</a>`).join(''):'';
 $('#l-subs').classList.toggle('fsc',!f.cat);
 {const on=$('#l-subs [aria-pressed=true]'),b=$('#l-subs');if(on&&b.scrollWidth>b.clientWidth)b.scrollLeft+=on.getBoundingClientRect().left-b.getBoundingClientRect().left-(b.clientWidth-on.offsetWidth)/2}
 /* filters: the technical values that really differ in this list, then brand and stock */
 const ae=document.activeElement,keep=ae?.closest?.('#facets')&&ae.dataset.k,inSub=base.filter(T0.s);
 const btn=(k,on,l,n)=>`<button type="button" class="fv" data-k="${esc(k)}" aria-pressed="${on}"${n||on?'':' disabled'}><bdi>${esc(l)}</bdi></button>`;
 const grp=(h,x)=>`<div class="fg"><h3>${esc(h)}</h3><div class="fvs">${x}</div></div>`;
 let out='';
 if(!f.cat){const c=CATS.filter(z=>base.some(p=>p.cat===z.id));if(c.length>1)out+=`<div class="fg"><h3>${t('fam')}</h3><div class="flk">${c.map(z=>st.q||f.brands.length?`<button type="button" data-fcat="${z.id}">${esc(L(z))}</button>`:`<a href="#c-${z.id}">${esc(L(z))}</a>`).join('')}</div></div>`}
 if(f.cat||st.q){let n=0;for(const l of FSP){if(n>=3)break;const have=inSub.filter(p=>spv(p,l)),vals=[...new Set(have.map(p=>spv(p,l)))];if(!(f.sp[l]||[]).length&&(vals.length<2||have.length<inSub.length*(f.subs.length||st.q?.4:.5)))continue;n++;
  vals.sort((a,b)=>vnum(a)-vnum(b)||a.localeCompare(b));out+=grp(lab(l),vals.map(v=>btn(`sp|${l}|${v}`,(f.sp[l]||[]).includes(v),vtx(v),inSub.some(p=>spv(p,l)===v&&pass(p,l)))).join(''))}}
 const bl=brandsOf(inSub);if(bl.length>1||f.brands.length)out+=grp(t('brand'),bl.map(([b])=>btn(`b|${b}`,f.brands.includes(b),bname(b),inSub.some(p=>p.brand===b&&pass(p,'b')))).join(''));
 out+=grp(t('avail'),btn('stock',f.stock,t('inStock'),true));
 $('#facets').innerHTML=out;$('#fdone').textContent=t('see',r.length);
 if(keep)$(`#facets [data-k="${CSS.escape(keep)}"]`)?.focus({preventScroll:true});
 const pg=r.slice(0,st.n),tb=st.vw==='tab'&&pg.length;$('#grid').className=tb?'gtab':'grid';$('#grid').innerHTML=tb?tabRows(pg):pg.map(card).join('');
 const rest=r.length-st.n;$('#moreb').hidden=rest<=0;$('#moreb').textContent=t('seeMore',Math.min(rest,PAGE));
 $('#near').hidden=!(st.q&&res.near&&r.length);$('#near').innerHTML=`<span>${esc(t('near'))}</span><button type="button" class="btn ghost" data-askr="${esc(st.q)}">${esc(t('ask'))}</button>`;
 const flt=f.brands.length||f.stock||Object.keys(f.sp).length;
 $('#empty').hidden=!!r.length;$('#empty-q').textContent=st.q?`«\u00a0${st.q}\u00a0»`:'';$('#empty-b').hidden=!st.q;$('#empty [data-rm]').hidden=!flt;
 const ch=[];if(st.q)ch.push(['q',st.q]);if(f.cat&&(st.q||f.brands.length&&location.hash.startsWith('#b-')))ch.push(['cat',cname(f.cat)]);for(const l in f.sp)f.sp[l].forEach(v=>ch.push([`sp|${l}|${v}`,v]));f.brands.forEach(b=>ch.push([`b|${b}`,b]));if(f.stock)ch.push(['stock',t('inStock')]);
 $('#chips').innerHTML=ch.map(([k,l])=>`<button type="button" class="chip" data-rm="${esc(k)}" aria-label="${esc(t('remove'))} ${esc(l)}"><bdi>${esc(l)}</bdi>${ic('x')}</button>`).join('')+(ch.length>1?`<button type="button" class="chip clr" data-rm="all">${t('clear')}</button>`:'');
 const fn=ch.filter(x=>x[0]!=='q').length;$('#fn').hidden=!fn;$('#fn').textContent=fn;
 $('#fsort').value=st.sort;$$('[data-tax]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tax===st.tx)));
 $$('[data-vw]').forEach(b=>{const l=t(b.dataset.vw==='tab'?'vT':'vC');b.setAttribute('aria-pressed',String(b.dataset.vw===st.vw));b.setAttribute('aria-label',l);b.title=l});
}
function facet(k){const f=st.f,tg=(a,v)=>a.includes(v)?a.filter(x=>x!==v):[...a,v],[a,b,c]=k.split('|');
 if(a==='stock')f.stock=!f.stock;else if(a==='b')f.brands=tg(f.brands,b);else if(a==='sp'){const v=tg(f.sp[b]||[],c);f.sp={...f.sp,[b]:v};if(!v.length)delete f.sp[b]}st.n=PAGE;listV()}

/* ---------- product ---------- */
/* a label never breaks inside its brackets */
const nl=s=>String(s).replace(/\([^)]*\)/g,m=>m.replace(/ /g,'\u00a0')).replace(/AC-/g,'AC-\u2060');
const feeOf=c=>c==='fes'?0:+SHOP.fee||0;
const cityOpts=()=>CITIES.map(c=>`<option value="${c.id}"${c.id===st.city?' selected':''}>${esc(L(c))}</option>`).join('');
function estTxt(p){const c=CITY[st.city],when=p.s==='o'?(p.s0==='r'?t('st_c'):t('estO')):st.lang==='ar'?c.ea:c.ef,fee=feeOf(c.id);return cap(`${when}${sep()}${fee&&!(SHOP.free&&p.price>=SHOP.free)?t('feeT',money(fee),money(SHOP.free)):t('free')}`)}
/* this product beside its equivalents: the lines that at least two of them have */
function cmpTab(p,eq){
 const a=[p,...eq],lbl=[],has={};a.forEach(x=>x.all.forEach(([l])=>{const k=strip(l);if(!has[k]){has[k]=[];lbl.push([k,l])}if(!has[k].includes(x))has[k].push(x)}));
 const rows=lbl.filter(([k])=>has[k].length>1).slice(0,9),v=(x,k)=>(x.all.find(y=>strip(y[0])===k)||[])[1]||'–';
 return `<div class="tw"><table class="cmpt"><thead><tr><td></td>${a.map((x,i)=>`<th scope="col"${i?'':' class="me"'}><a class="well" href="#p-${x.id}" tabindex="-1" aria-hidden="true">${art(x,'ia')}</a><span>${i?esc(x.brand):esc(t('cmpThis'))}</span>${i?`<a href="#p-${x.id}"><bdi>${esc(x.ref)}</bdi></a>`:`<b><bdi>${esc(x.ref)}</bdi></b>`}</th>`).join('')}</tr></thead><tbody>
 <tr class="cp1"><th scope="row">${esc(t('priceH'))} ${t(st.tx)}</th>${a.map((x,i)=>`<td${i?'':' class="me"'}><b>${dh(pv(x))}</b></td>`).join('')}</tr><tr><th scope="row">${esc(t('cmpA'))}</th>${a.map((x,i)=>`<td${i?'':' class="me"'}>${stock(x)}</td>`).join('')}</tr>
 ${rows.map(([k,l])=>`<tr><th scope="row">${esc(nl(lab(l)))}</th>${a.map((x,i)=>`<td${i?'':' class="me"'}><bdi>${esc(nb(v(x,k)))}</bdi></td>`).join('')}</tr>`).join('')}
 <tr class="cpa"><th></th>${a.map((x,i)=>`<td${i?'':' class="me"'}>${addB(x)}</td>`).join('')}</tr></tbody></table></div>`;
}
const buyT=()=>{const p=PM[st.pid],e=$('#p-tot');if(p&&e)e.innerHTML=dh(r2(pv(p)*qn($('#p-q').value)))};
function productV(){
 const p=PM[st.pid];if(!p){go('catalogue');return}
 const q0=$('#p-q')&&$('#p-main').dataset.id===p.id?qn($('#p-q').value):1;$('#p-main').dataset.id=p.id;
 const s=SM[p.sub],msg=`${t('msgAsk')} ${p.name} (${p.ref})`,old=oldOf(p),end=RX.find(r=>r.k===p.rc);
 $('#p-crumb').innerHTML=crumb([['#c-'+p.cat,cname(p.cat)],['#s-'+p.sub,L(s)],['',p.ref]]);
 $('#p-main').innerHTML=`<figure class="pimg"><div class="well">${art(p,'art',true)}${p.s0==='r'?`<span class="badge">${t('bR')}</span>`:''}</div>${phCap(p)}</figure>
 <div class="pinfo"><a class="brl" href="#b-${slug(p.brand)}">${esc(bname(p.brand))}</a><h1><bdi>${esc(nameOf(p))}</bdi></h1>
 <p class="refrow"><span>${t('refL')}</span><code>${esc(p.ref)}</code><button type="button" class="mini" data-copy="v" data-v="${esc(p.ref)}">${ic('copy')}${t('copyRef')}</button></p>
 ${plate(p,'big')}
 ${p.end||end?`<p class="endn">${ic('swap')}<span>${esc(t(end?.soon?'endSoon':'endOf'))}${end?` ${esc(t('endBy'))} <a href="${repNew(end)?`#p-${repNew(end).id}`:'#remplacer'}"${repNew(end)?'':` data-rep="${end.i}"`}><bdi>${esc(end.new)}</bdi></a>`:''}</span></p>`:''}
 <div class="buybox"><p class="pdp"><b>${dh(pv(p))}</b><span>${t(st.tx)}${p.u?`, ${t('perm')}`:''}</span><small>${dh(pv(p,other()))} ${t(other())}</small></p>${stock(p)}
 <div class="buy">${stepper('data-pq',`<input id="p-q" autocomplete="off" value="${q0}" inputmode="numeric" aria-label="${t('qty')}">`)}<button type="button" class="btn pri big" data-add="${p.id}" data-from="p">${ic('cart')}<span>${t('add')}</span><b class="bt" id="p-tot"></b></button></div>
 <div class="ship"><label>${ic('truck')}<span>${t('estL')}</span><select id="p-city">${cityOpts()}</select></label><p id="p-est">${esc(estTxt(p))}</p></div></div>
 <div class="ra pact"><a class="btn ghost" href="${esc(waLink(msg))}" target="_blank" rel="noopener">${ic('chat')}${t('waAsk')}</a>${maker(p.url)?`<a class="btn ghost" href="${esc(p.url)}" target="_blank" rel="noopener">${ic('book')}${esc(t('doc',p.brand))}</a>`:''}</div></div>`;
 buyT();
 const fl=x=>strip(x).replace(/ a /g,'-').replace(/\s/g,''),txt=fl(p.all.map(y=>y[1]).join(' | ')+' '+p.name),rows=[...p.all.map(([l,v])=>[lab(l),vtx(v)]),[t('spSub'),L(s)],[t('brand'),bname(p.brand)],[t('spWar'),p.s0==='r'?t('warR'):t('warN')]];
 $('#p-more').innerHTML=`<div><h2>${t('tabSpec')}</h2><table class="spec">${rows.map(([a,b])=>`<tr><th scope="row">${esc(nl(a))}</th><td><bdi>${esc(nb(b))}</bdi></td></tr>`).join('')}</table><ul class="feat">${pts(p).filter(x=>!txt.includes(fl(x))&&!/^\dP$/.test(x)&&!/^[\d,.]+ kW en AC-3/.test(x)).map(x=>`<li><bdi>${esc(cap(nb(x)))}</bdi></li>`).join('')}<li>${esc(NOTE[st.lang][p.cat])}</li></ul></div>
 <div>${old.length?`<h2>${t('oldRefs')}</h2><ul class="olds">${old.map(r=>`<li><b><bdi>${esc(r.old)}</bdi></b><span><bdi lang="fr">${esc(nb(r.note))}</bdi></span></li>`).join('')}</ul>`:''}<h2>${t('tabDel')}</h2><ul class="dlist">${[['store','dPick'],['truck','dMa'],['cash','dPay'],['file','dInv'],['check','dRet']].map(([i,k])=>`<li>${ic(i)}<span>${esc(t(k,money(SHOP.fee),money(SHOP.free)))}</span></li>`).join('')}</ul><div class="ra"><button type="button" class="btn ghost" data-srv="${p.id}">${ic('wrench')}${t('srvB')}</button><button type="button" class="btn ghost" data-proq="${p.id}">${t('proQ')}</button></div></div>`;
 const eq=p.eq?P.filter(x=>x.eq===p.eq&&x.id!==p.id).slice(0,4):[],ac=accOf(p);
 $('#p-eq').innerHTML=eq.length?`<h2>${esc(t('cmpH'))}</h2>${cmpTab(p,eq)}`:'';$('#p-eq').hidden=!eq.length;
 $('#p-acc').innerHTML=ac.length?`<h2>${esc(t('acc'))}</h2><ul class="lns">${ac.map(([x,w])=>line(x,{why:st.lang==='ar'?'':w})).join('')}</ul>`:'';$('#p-acc').hidden=!ac.length;
}

/* ---------- cart and order, on one page ---------- */
function totals(cart=st.cart,dm=st.dm,city=st.city){
 const items=Object.entries(cart).filter(([id])=>PM[id]).map(([id,q])=>[PM[id],q]),ht=r2(items.reduce((s,[p,q])=>s+r2(p.price*q),0)),tva=r2(ht*.2);
 const del=!items.length||dm==='pick'||(SHOP.free&&ht>=SHOP.free)?0:feeOf(city);return{items,ht,tva,del,total:r2(ht+tva+del)};
}
function headCart(bump){const n=Object.keys(st.cart).length;['cc','cc2'].forEach(i=>{const c=$('#'+i);c.textContent=n;c.hidden=!n});$('#ctv').innerHTML=`${dh(r2(totals().ht*(st.tx==='ttc'?1.2:1)))}${n?` <small>${t(st.tx)}</small>`:''}`;if(bump){const b=$('#cartBtn');b.classList.remove('bump');void b.offsetWidth;b.classList.add('bump')}}
let tt,undo=null;
function toast(m,act,un){$('#toast-m').textContent=m;$('#toast-b').hidden=!act;undo=un||null;$('#toast-u').hidden=!un;$('#toast-u').textContent=t('undo');$('#toast').classList.add('show');clearTimeout(tt);tt=setTimeout(()=>$('#toast').classList.remove('show'),un?6000:3400)}
$('#toast-u').addEventListener('click',()=>{const f=undo;$('#toast').classList.remove('show');f?.()});
const syncAdd=id=>$$(`.add[data-add="${id}"]`).forEach(b=>{const d=document.createElement('div');d.innerHTML=addB(PM[id],b.classList.contains('pri')?'pri':'');const n=d.firstChild;b.className=n.className;b.innerHTML=n.innerHTML});
const qn=v=>Math.min(9999,Math.max(1,Math.ceil(num(String(v).replace(/\s/g,'')))||1));
function add(id,n=1,quiet){if(!PM[id])return;hit('add',PM[id].ref);st.cart[id]=Math.min(9999,(st.cart[id]||0)+qn(n));save();headCart(true);syncAdd(id);if(!quiet)toast(`${PM[id].ref} ${t('added')}`,true)}
function setQ(id,q){st.cart[id]=qn(q);save();headCart();cartV()}
function drop(id){const q=st.cart[id],keep={...st.cart};delete st.cart[id];save();headCart();cartV();if(q)toast(`${PM[id]?.ref||''} ${t('removed')}`,false,()=>{st.cart=keep;save();headCart();if(st.view==='cart')cartV()})}
function cartV(){
 const T0=totals(),b=$('#cartbox'),none=!T0.items.length,ae=document.activeElement,fk=ae&&b.contains(ae)?ae.dataset.cid?`[data-cid="${ae.dataset.cid}"][data-ci="${ae.dataset.ci}"]`:ae.dataset.cq?`[data-cq="${ae.dataset.cq}"]`:'':'';
 $('#coform').hidden=none;$('#cbar').hidden=none;document.body.classList.toggle('order',!none);$('#clay').classList.toggle('one',none);pastV();
 if(none){b.innerHTML=`<div class="empty"><h2>${t('cEmpty')}</h2><p>${t('cEmptyP')}</p><div class="ra"><a class="btn pri" href="#catalogue">${t('toCat')}</a><a class="btn ghost" href="#introuvable">${t('toList')}</a></div></div>`;return}
 const need=SHOP.free-T0.ht;
 b.innerHTML=`<ul class="cl">${T0.items.map(([p,q])=>`<li><a class="well" href="#p-${p.id}" tabindex="-1" aria-hidden="true">${art(p,'ia')}</a><div class="cn"><a href="#p-${p.id}"><bdi>${esc(nameOf(p))}</bdi></a><code>${esc(p.ref)}</code>${p.s!=='o'&&q>p.q?`<span class="st l">${esc(t('over'))}</span>`:stock(p)}${q>1||p.u?`<small class="up">${dh(pv(p,'ttc'))} ${p.u?t('perm'):t('each')}</small>`:''}</div><div class="cp"><b>${dh(lineV(p,q,'ttc'))}</b>${q>1||p.u?`<small>${dh(pv(p,'ttc'))} ${p.u?t('perm'):t('each')}</small>`:''}</div><div class="cq">${stepper(`data-cid="${p.id}" data-ci`,`<input autocomplete="off" value="${q}" inputmode="numeric" data-cq="${p.id}" aria-label="${t('qty')}, ${esc(p.ref)}">`)}<button type="button" class="rm" data-rmi="${p.id}" aria-label="${esc(t('remove'))} ${esc(p.ref)}">${ic('trash')}<span>${t('remove')}</span></button></div></li>`).join('')}</ul>
 ${SHOP.free>0?`<div class="fline"><div class="bar"><i style="width:${Math.min(100,T0.ht/SHOP.free*100)}%"></i></div><p>${need>0?t('freeLeft',money(need)):t('freeOk')}</p></div>`:''}
 <div class="ra cra"><a class="btn ghost" href="#catalogue">${t('cont')}</a><a class="btn ghost" href="#devis">${ic('file')}${t('waQuote')}</a></div>`;
 if(fk)b.querySelector(fk)?.focus({preventScroll:true});
 coV();
}
const lines=it=>it.map(([p,q,pr])=>`• ${q} × ${p.name} (${p.ref}) : ${money((pr??p.price)*q)} DH HT`);
const val=id=>$('#'+id).value.trim();
const WHO=['name','tel','co','ice','addr'];
function coV(){
 if(!$('#c-city').options.length||$('#c-city').dataset.l!==st.lang){$('#c-city').innerHTML=cityOpts();$('#c-city').dataset.l=st.lang}$('#c-city').value=st.city;
 WHO.forEach(k=>{const e=$('#c-'+k);if(!e.value&&st.who[k]&&document.activeElement!==e)e.value=st.who[k]});
 const ship=st.dm!=='pick';$('#d-pick').checked=!ship;$('#d-ship').checked=ship;$$('.shiponly').forEach(e=>e.hidden=!ship);$('#c-addr').required=ship;
 const T0=totals(),f=totals(st.cart,'ship').del;$('#fee-pick').textContent=t('freeP');$('#fee-ship').innerHTML=f?dh(f):t('freeD');
 $('#co-tot').innerHTML=`<dl class="tot"><div><dt>${t('sub')}</dt><dd>${dh(T0.ht)}</dd></div><div><dt>${t('tva')}</dt><dd>${dh(T0.tva)}</dd></div><div><dt>${st.dm==='pick'?t('pickD'):`${t('del')}${sep()}${esc(L(CITY[st.city]))}`}</dt><dd>${T0.del?dh(T0.del):st.dm==='pick'?t('freeP'):t('freeD')}</dd></div><div class="grand"><dt>${t('total')}</dt><dd>${dh(T0.total)}</dd></div></dl>`;
 $('#cbar').innerHTML=`<p><small>${t('total')}</small><b>${dh(T0.total)}</b></p><button type="button" class="btn pri" data-co>${esc(t('order'))}</button>`;
 $('#co-go').href=waLink(orderMsg(draft()));
}
/* the bar leaves when the real order button is on the screen */
if(window.IntersectionObserver)new IntersectionObserver(l=>$('#cbar').classList.toggle('off',l[l.length-1].isIntersecting),{rootMargin:'0px 0px -20px'}).observe($('#co-tot'));
const p2=n=>String(n).padStart(2,'0'),day=d=>`${String(d.getFullYear()).slice(2)}${p2(d.getMonth()+1)}${p2(d.getDate())}`,dmy=d=>`${p2(d.getDate())}/${p2(d.getMonth()+1)}/${d.getFullYear()}`;
/* the order as it stands now: the WhatsApp link always carries the current form and cart */
let ono='',sending=false;
function draft(){
 const T0=totals(),d=new Date();ono=ono||`C-${day(d)}-${[...Array(3)].map(()=>'ACEFHJKLMNPRTUVWXY3479'[Math.random()*22|0]).join('')}`;
 return{no:ono,at:`${dmy(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}`,items:T0.items.map(([p,q])=>({id:p.id,ref:p.ref,name:p.name,price:p.price,q})),ht:T0.ht,del:T0.del,total:T0.total,name:val('c-name'),tel:val('c-tel'),co:val('c-co'),ice:val('c-ice'),dm:st.dm,city:st.dm==='pick'?'':st.city,addr:st.dm==='pick'?'':val('c-addr'),pay:$('#c-pay').value,note:val('c-note'),status:'Nouvelle'};
}
/* form check: marks each field to fill and says what is expected */
function check(F){
 const er=F.querySelector('.ferr');let bad=null,m='';
 F.querySelectorAll('input,select,textarea').forEach(e=>{let x='';const v=e.value.trim();if(e.closest('[hidden]')||e.type==='radio'){e.removeAttribute('aria-invalid');return}
  if(e.required&&!v)x=t('need');else if(e.type==='tel'&&v&&!telOk(v))x=t('badTel');
  if(x){e.setAttribute('aria-invalid','true');if(!bad){bad=e;m=x}}else e.removeAttribute('aria-invalid')});
 if(er){er.hidden=!bad;er.textContent=bad?(m===t('need')?t('tyDone'):m):''}
 if(bad)bad.focus();return!bad}
document.addEventListener('input',e=>{if(e.target.getAttribute?.('aria-invalid')&&e.target.value.trim()&&(e.target.type!=='tel'||telOk(e.target.value))){e.target.removeAttribute('aria-invalid');const F=e.target.closest('form'),er=F?.querySelector('.ferr');if(er&&!F.querySelector('[aria-invalid]'))er.hidden=true}});
$('#coform').addEventListener('input',()=>{if(count())$('#co-go').href=waLink(orderMsg(draft()))});
$('#coform').addEventListener('change',e=>{const x=e.target;if(x.name==='dm')st.dm=x.value;else if(x.id==='c-city')st.city=x.value;WHO.forEach(k=>st.who[k]=val('c-'+k));save();if(count())coV()});
$('#coform').addEventListener('submit',e=>{e.preventDefault();$('#co-go').click()});
$('#co-go').addEventListener('click',e=>{
 if(sending||!count()||!check($('#coform'))){e.preventDefault();return}
 sending=true;
 const o=draft();e.currentTarget.href=waLink(orderMsg(o));WHO.forEach(k=>st.who[k]=val('c-'+k));
 setTimeout(()=>{orders.unshift(o);saveOrd();st.last=o.no;st.cart={};ono='';sending=false;save();headCart();$('#c-note').value='';hit('order',`${o.items.length} ${Math.round(o.total)}`);go('merci')},60)});
const payName=k=>{const o=$(`#c-pay option[value="${k}"]`);return o?o.textContent.trim():''};
function orderMsg(o){
 const a=[t('msgOrder'),`${t('mNo')} ${o.no}`,...lines(o.items.map(i=>[i,i.q])),'',`${t('sub')} : ${money(o.ht)} DH`];
 a.push(`${t('tva')} : ${money(r2(o.total-o.ht-o.del))} DH`);if(o.del)a.push(`${t('del')} : ${money(o.del)} DH`);a.push(`${t('total')} : ${money(o.total)} DH`,'',`${t('mDel')} : ${o.dm==='pick'?t('pickD'):[o.addr,L(CITY[o.city]||CITY.fes)].filter(Boolean).join(', ')}`,`${t('mPay')} : ${payName(o.pay)}`,`${t('mName')} : ${o.name}`);
 if(o.co||o.ice)a.push(`${t('mCo')} : ${[o.co,o.ice&&`ICE ${o.ice}`].filter(Boolean).join(', ')}`);a.push(`${t('mTel')} : ${o.tel}`);if(o.note)a.push(`${t('mNote')} : ${o.note}`);return a.join('\n');
}
function pastV(){const l=orders.slice(0,3);$('#past').innerHTML=l.length?`<h2>${t('past')}</h2><ul class="pastl">${l.map(o=>`<li><div><b>${esc(o.no)}</b><span>${esc(o.at)}</span><p><bdi>${esc(o.items.map(i=>`${i.q} × ${i.ref}`).join(', '))}</bdi></p></div><b>${dh(o.total)}</b><button type="button" class="btn ghost" data-redo="${esc(o.no)}">${t('redo')}</button></li>`).join('')}</ul>`:''}
function doneV(){
 const o=orders.find(x=>x.no===st.last);if(!o)return;const m=orderMsg(o);
 $('#donebox').innerHTML=`<span class="ck">${ic('chat')}</span><h1>${esc(t('doneT'))}</h1><p class="lede">${t('doneP',esc(o.no))}</p><div class="ra"><a class="btn wa big" href="${esc(waLink(m))}" target="_blank" rel="noopener">${ic('chat')}${t('openWa')}</a><button type="button" class="btn ghost" data-copy="done-m">${ic('copy')}${t('copyMsg')}</button><button type="button" class="btn ghost" data-redo="${esc(o.no)}">${ic('cart')}${t('backCart')}</button></div><pre class="msg" id="done-m">${esc(m)}</pre>`;
}

/* ---------- quote, as the document the customer keeps ---------- */
const NU='zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' '),ND=['','dix','vingt','trente','quarante','cinquante','soixante'];
const w2=n=>n<17?NU[n]:n<20?'dix-'+NU[n-10]:n<70?ND[n/10|0]+(n%10===1?' et un':n%10?'-'+NU[n%10]:''):n<80?'soixante'+(n===71?' et onze':'-'+w2(n-60)):n===80?'quatre-vingts':'quatre-vingt-'+w2(n-80);
const w3=n=>{const c=n/100|0,r=n%100;return[c?(c>1?NU[c]+' ':'')+'cent'+(c>1&&!r?'s':''):'',r?w2(r):''].filter(Boolean).join(' ')};
function words(n){const M=n/1e6|0,k=(n%1e6)/1000|0,r=n%1000;return[M?`${w3(M)} million${M>1?'s':''}`:'',k?(k>1?w3(k).replace(/(cent|vingt)s$/,'$1')+' ':'')+'mille':'',r?w3(r):''].filter(Boolean).join(' ')||'zéro'}
const inWords=x=>{const c=Math.round(x*100),d=c/100|0,s=c%100;return `${words(d)} dirham${d>1?'s':''}${s?` et ${words(s)} centime${s>1?'s':''}`:''}`};
let dv={};
function quoteNo(){const sig=JSON.stringify(st.cart),d=new Date();if(dv.sig!==sig)dv={sig,no:`D-${day(d)}-${p2(d.getHours())}${p2(d.getMinutes())}`,d};return dv}
const telShow=x=>x||'05 35 XX XX XX',waShow=x=>x||'06 XX XX XX XX';
const logo=()=>SHOP.logo?`<img class="lgi" src="${esc(SHOP.logo)}" alt="${esc(SHOP.name)}">`:`<svg class="lgm" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="7"/><path d="M20 6v8M20 26v8M20 26l-8.500-11.500"/><circle cx="20" cy="26" r="2.300"/><circle cx="20" cy="14" r="2.300"/></svg><span class="lgn">${esc(SHOP.name)}</span>`;
function quoteV(){
 if(count())hit('quote',Object.keys(st.cart).length);
 const T0=totals(),q=quoteNo(),end=new Date(q.d);end.setDate(end.getDate()+(+SHOP.val||15));const w=st.who,has=T0.items.length;
 $('.qa').classList.toggle('off',!has);$$('.qa .wa,.qa [data-copyq]').forEach(e=>e.hidden=!has);
 if(!has){$('#a4').innerHTML=`<div class="empty" lang="${st.lang}" dir="${st.lang==='ar'?'rtl':'ltr'}"><h1>${t('cEmpty')}</h1><p>${t('cEmptyP')}</p><div class="ra"><a class="btn pri" href="#catalogue">${t('toCat')}</a></div></div>`;return}
 const ids=[SHOP.ice&&`ICE ${SHOP.ice}`,SHOP.rc&&`RC ${SHOP.rc}`,SHOP.if&&`IF ${SHOP.if}`].filter(Boolean).join(', '),m=n=>money(n);
 $('#a4').innerHTML=`<header><div class="a4s"><span class="logo">${logo()}</span><p>${esc(SHOP.addr)}<br>Tél. ${esc(telShow(SHOP.tel))}</p></div><div class="a4n"><h1>Devis</h1><dl><div><dt>Numéro</dt><dd>${q.no}</dd></div><div><dt>Date</dt><dd>${dmy(q.d)}</dd></div><div><dt>Valable jusqu’au</dt><dd>${dmy(end)}</dd></div></dl></div></header>
 <div class="a4c"><span>Client</span>${w.co||w.name?`<b>${esc(w.co||w.name)}</b>${w.co&&w.name?`<span>${esc(w.name)}</span>`:''}${w.ice?`<span>ICE ${esc(w.ice)}</span>`:''}${w.tel?`<span>${esc(w.tel)}</span>`:''}`:'<b class="blank">Nom ou société à remplir dans le panier</b>'}</div>
 <table class="a4t"><thead><tr><th>Référence</th><th>Désignation</th><th>Disponibilité</th><th>Qté</th><th>Prix HT</th><th>Total HT</th></tr></thead><tbody>${T0.items.map(([p,n])=>`<tr><td><code>${esc(p.ref)}</code></td><td>${esc(nb(p.name))}<small>${esc(p.brand)}</small></td><td>${p.s==='o'?'3 à 7 jours':n>p.q?'En partie':'En stock'}</td><td>${n}${p.u?' m':''}</td><td>${m(p.price)}</td><td>${m(p.price*n)}</td></tr>`).join('')}</tbody></table>
 <div class="a4f"><div class="a4w"><p>Arrêté le présent devis à la somme de&nbsp;:</p><b>${cap(inWords(T0.total))} TTC.</b><p>Prix en dirhams. ${st.dm==='pick'?'Retrait au magasin.':`Livraison à ${esc(CITY[st.city].fr==='Autre ville'?'l’adresse indiquée':CITY[st.city].fr)}.`} Paiement à la réception, par virement ou par chèque de société.</p></div>
 <dl class="tot"><div><dt>Total HT</dt><dd>${m(T0.ht)}</dd></div><div><dt>TVA 20 %</dt><dd>${m(T0.tva)}</dd></div>${st.dm==='pick'?'':`<div><dt>Livraison TTC</dt><dd>${T0.del?m(T0.del):'Offerte'}</dd></div>`}<div class="grand"><dt>Total TTC</dt><dd>${m(T0.total)}&nbsp;DH</dd></div></dl></div>
 <footer>${esc(SHOP.name)}, ${esc(SHOP.addr)}${ids?`. ${esc(ids)}`:''}</footer>`;
 $('#dv-wa').href=waLink(quoteMsg());
}
function quoteMsg(){const T0=totals(),w=st.who;return[t('msgQuote'),`Devis ${quoteNo().no}`,...lines(T0.items),'',`${t('sub')} : ${money(T0.ht)} DH`,`${t('tva')} : ${money(T0.tva)} DH`,...(T0.del?[`${t('del')} : ${money(T0.del)} DH`]:[]),`${t('total')} : ${money(T0.total)} DH`,...(w.co||w.name?['',[w.co,w.name].filter(Boolean).join(', ')]:[]),...(w.ice?[`ICE ${w.ice}`]:[])].join('\n')}

/* ---------- terms of sale: a draft for the shop to complete ---------- */
function termsV(){
 const b=(x,l)=>x?esc(x):`<span class="blank">${l}</span>`,f=money(SHOP.fee),g=money(SHOP.free);
 $('#terms').innerHTML=`<h1 data-t="n.cgv">${esc(T_('n.cgv','Conditions de vente'))}</h1>${st.lang==='ar'?'<p class="lede">هاد الصفحة بالفرنسية، بحال الفاتورة. أي سؤال، المحل كيجاوبك فالتيليفون ولا فواتساب.</p>':''}<div lang="fr" dir="ltr">
 <p class="endn">${ic('file')}<span>Modèle à compléter par le magasin et à faire relire avant la mise en ligne.</span></p>
 <h2>Le vendeur</h2><p>${esc(SHOP.name)}, ${b(SHOP.addr,'adresse à remplir')}. Téléphone ${b(SHOP.tel,'à remplir')}. ICE ${b(SHOP.ice,'à remplir')}, registre de commerce ${b(SHOP.rc,'à remplir')}, identifiant fiscal ${b(SHOP.if,'à remplir')}.</p>
 <h2>Prix</h2><p>Les prix sont en dirhams, affichés TTC avec la TVA de 20&nbsp;%, ou HT au choix du client. Le prix appliqué est celui affiché au moment de la commande, confirmé par le magasin.</p>
 <h2>Commande</h2><p>La commande est envoyée par WhatsApp depuis le site. Elle devient ferme quand le magasin confirme la disponibilité, le délai et le total.</p>
 <h2>Paiement</h2><p>En espèces à la réception ou au comptoir. Par virement ou par chèque pour les sociétés. Une facture est remise pour chaque commande.</p>
 <h2>Livraison</h2><p>Partout au Maroc en 24 à 72&nbsp;h pour les articles en stock, en 3 à 7&nbsp;jours pour les articles sur commande. Frais de ${f}&nbsp;DH, offerts dès ${g}&nbsp;DH&nbsp;HT. Le retrait au magasin est gratuit.</p>
 <h2>Droit de rétractation</h2><p>Pour un achat à distance, le consommateur dispose de sept jours après la réception pour changer d’avis, sans motif ni pénalité, en application de la loi 31-08. Les frais de retour restent à sa charge. Le magasin rembourse au plus tard quinze jours après la demande.</p>
 <h2>Garantie</h2><p>Les produits neufs ont la garantie du fabricant. Les produits reconditionnés sont testés en atelier et garantis six mois. La garantie ne couvre pas une erreur de câblage, de calibre ou de tension.</p>
 <h2>Données personnelles</h2><p>Nom, téléphone et adresse servent uniquement à préparer, livrer et facturer la commande. Le client peut demander à les consulter, les corriger ou les faire supprimer, en application de la loi 09-08.</p>
 <h2>Mesure des visites</h2><p>${window.SHOP_SITE?'Le site compte les pages ouvertes, les boutons touchés et les produits regardés, avec la provenance, la langue, la taille de l’écran et la ville approximative. Les mots tapés, les noms, les numéros et l’adresse IP ne sont pas gardés, et rien n’est transmis à la publicité. <a href="/privacy/">Détails, en anglais</a>.':'Le site compte les pages ouvertes, les recherches et les produits regardés, avec la provenance, le type d’appareil et la ville approximative. Aucun nom, numéro ni adresse IP n’est gardé, et rien n’est transmis à la publicité.'}</p><p><button type="button" class="btn ghost" data-optout aria-pressed="${LOG.off}">${LOG.off?'Compter de nouveau mes visites':'Ne pas compter mes visites'}</button></p></div>`;
}

/* ---------- requests ---------- */
const lbl=el=>el?el.textContent.trim():'';
/* when the browser refuses the clipboard, the text opens selected, ready to copy */
async function copyTxt(x,el){try{await navigator.clipboard.writeText(x);toast(t('copied'))}catch(e){if(el){const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);toast(t('sel'))}else showText(x)}}
function showText(x){const D=$('#edit');D.innerHTML=`<form method="dialog" class="dgf"><h2 id="e-h">${esc(t('sel'))}</h2><textarea rows="12" readonly spellcheck="false"></textarea><div class="ra"><button class="btn pri">OK</button></div></form>`;const a=D.querySelector('textarea');a.value=x;D.showModal();a.focus();a.select()}
const srvMsg=()=>{const a=[t('msgSrv'),`${t('mType')} : ${lbl($('#s-type').selectedOptions[0])}`,`${t('mMat')} : ${val('s-mat')}`,`${t('mUrg')} : ${lbl($('#s-urg').selectedOptions[0])}`,`${t('mCity')} : ${lbl($('#s-city').selectedOptions[0])}`];if(val('s-desc'))a.push(`${t('mDesc')} : ${val('s-desc')}`);a.push(`${t('mName')} : ${val('s-name')}`,`${t('mTel')} : ${val('s-tel')}`);return a.join('\n')};
const findMsg=()=>{const a=[t('msgFind'),`${t('mRef')} : ${val('f-ref')}`];if(val('f-brand'))a.push(`${t('mBrand')} : ${val('f-brand')}`);a.push(`${t('mQty')} : ${qn(val('f-qty'))}`);return a.join('\n')};
function reqLinks(){$('#s-go').href=waLink(srvMsg());$('#f-go').href=waLink(findMsg())}
[['sform','s-go'],['fform','f-go']].forEach(([f,b])=>{const F=$('#'+f);['input','change'].forEach(v=>F.addEventListener(v,reqLinks));F.addEventListener('submit',e=>{e.preventDefault();$('#'+b).click()});$('#'+b).addEventListener('click',e=>{reqLinks();if(!check(F))e.preventDefault()})});
let qr=[];
const refHits=x=>{const c=cmp(x);if(c.length<4)return[];const e=P.filter(p=>p.rc===c);return e.length?e:P.filter(p=>p.rc.startsWith(c))};
function parseList(x){return x.split(/\n+/).map(s=>s.trim()).filter(Boolean).slice(0,200).map(l=>{
 const mk=(ref,q)=>{const h=refHits(ref);return{ref,q:qn(q),p:h.length===1?h[0]:null,ch:h.length>1?h.slice(0,8):null,rp:h.length?null:repFind(ref)}};
 const whole=mk(l,1);if(whole.p||whole.ch&&!/\s\S*$/.test(l))return whole;
 const a=l.match(/^(.*?)(?:\s+[x×*]\s*|\s*[×*]\s*|\s+|\s*[;,\t]\s*|\s*\()(\d{1,4}(?:[.,]\d+)?)\s*(?:pcs?|u|m|mètres?|pi[eè]ces?)?\)?$/i),b=!a&&l.match(/^(\d{1,4})\s*(?:[x×*]\s*|\s)(\S.*)$/i);
 const r=a&&a[1].trim()?mk(a[1].trim(),a[2]):b?mk(b[2].trim(),b[1]):whole;return r.p||r.ch||r.rp?r:whole.ch?whole:r})}
function qDraw(){
 if(!qr.length){$('#qres').innerHTML=`<p class="mute">${t('none')}</p>`;return}
 const f=qr.filter(r=>r.p),m=qr.filter(r=>!r.p&&!r.ch).length;
 $('#qres').innerHTML=`<ul class="qr">${qr.map((r,i)=>`<li class="${r.p?'y':r.ch?'c':'n'}"><span class="qn"><code>${esc(r.p?r.p.ref:r.ref)}</code>${r.ch?`<label class="sel"><span class="vh">${esc(t('pickRef'))}</span><select data-qc="${i}"><option value="">${esc(t('pickRef'))}</option>${r.ch.map(p=>`<option value="${p.id}">${esc(p.ref)}, ${esc(nameOf(p))}</option>`).join('')}</select></label>`:`<small>${r.p?`<bdi>${esc(nameOf(r.p))}</bdi>`:r.rp?`${esc(t('rBy'))} <a href="#remplacer" data-rep="${r.rp.i}"><bdi>${esc(r.rp.new)}</bdi></a>`:t('notFound')}</small>`}</span><span class="qq">× ${r.q}</span><b class="qp">${r.p?dh(lineV(r.p,r.q)):''}</b></li>`).join('')}</ul><div class="ra">${f.length?`<button type="button" class="btn pri" id="q-add">${t('addFound',f.length)}</button>`:''}${m?`<button type="button" class="btn ghost" id="q-miss">${t('toFind')}</button>`:''}</div>`;
}
$('#qres').addEventListener('change',e=>{const i=e.target.dataset.qc;if(i==null)return;qr[i].p=PM[e.target.value]||null;if(qr[i].p)qr[i].ch=null;qDraw()});
$('#qform').addEventListener('submit',e=>{e.preventDefault();qr=parseList($('#qlist').value);qDraw()});
$('#q-ex').addEventListener('click',()=>{$('#qlist').value='6ES7214-1AG40-0XB0 x2\nLC1D18M7 x5\nXS618B1PAL2 10\n6SE6440-2UD21-5AA1 1';qr=parseList($('#qlist').value);qDraw()});
$('#qres').addEventListener('click',e=>{
 if(e.target.closest('#q-add')){qr.filter(r=>r.p).forEach(r=>add(r.p.id,r.q,true));go('panier')}
 if(e.target.closest('#q-miss')){const m=qr.filter(r=>!r.p&&!r.ch);askRef(m.map(r=>`${r.ref} × ${r.q}`).join(', '),1);$('#fform').scrollIntoView({block:'start'})}});

/* ---------- fixed parts, language ---------- */
function shopFill(){
 const hm=x=>{const v=mins(x);return v==null?'':st.lang==='ar'?`${v/60|0}:${p2(v%60)}`:`${v/60|0} h${v%60?' '+p2(v%60):''}`},ar=st.lang==='ar',H=week();
 const hours=[[H[1],ar?'الاثنين – الجمعة':'Lundi à vendredi',SHOP.o1,SHOP.c1],[H[6],ar?'السبت':'Samedi',SHOP.o2,SHOP.c2]].filter(x=>x[0]).map(([,l,a,b])=>`<b>${l}</b><span class="hrs">${ar?`<bdi>${hm(a)}</bdi> – <bdi>${hm(b)}</bdi>`:`${hm(a)} – ${hm(b)}`}</span>`).join('');
 const V={tel:telShow(SHOP.tel),wa:waShow(SHOP.wa),addr:SHOP.addr};
 $$('[data-s]').forEach(e=>{const k=e.dataset.s;if(k==='hours')e.innerHTML=hours;else e.textContent=k==='ship'?t('shipL',money(SHOP.fee),money(SHOP.free)):V[k]||'';if(k==='tel'||k==='wa')e.classList.toggle('blank',!SHOP[k])});
 $$('[data-sh]').forEach(e=>{const k=e.dataset.sh;if(k==='wa')e.href=waLink();else if(k==='tel'){e.hidden=!SHOP.tel;e.href=`tel:+${telNum(SHOP.tel)}`}else e.href=`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SHOP.addr)}`});
 $$('[data-logo]').forEach(e=>{e.innerHTML=logo();e.setAttribute('aria-label',`${SHOP.name}, ${t('home')}`)});
 const[on,x]=openTxt();$$('[data-open]').forEach(e=>{e.textContent=x;e.classList.toggle('on',on)});
}
function stat(){
 $('#navcats').innerHTML=CATS.slice(0,5).map(c=>`<a href="#c-${c.id}">${esc(L(c,true))}</a>`).join('');
 $('#mega').innerHTML=`<div class="wrap"><div class="mgx"><a href="#moteur">${ic('motor')}${esc(T_('n.mot','Choisir selon le moteur'))}</a><a href="#remplacer">${ic('swap')}${esc(T_('n.rep','Remplacer une pièce'))}</a><a href="#services">${ic('wrench')}${esc(T_('n.srv','Réparation'))}</a><a href="#introuvable">${ic('search')}${esc(T_('n.find','Pièce introuvable'))}</a><a href="#contact">${ic('store')}${esc(T_('n.ct','Magasin'))}</a></div><div class="mgg">${CATS.map(c=>`<div><a class="mga" href="#c-${c.id}"><span class="well">${artCat(c)}</span>${esc(L(c))}</a><ul>${c.subs.map(([k,fr,ar])=>`<li><a href="#s-${c.id}-${k}">${esc(st.lang==='ar'?iso(ar):fr)}</a></li>`).join('')}</ul></div>`).join('')}</div></div>`;
 $('#fcats').innerHTML=CATS.map(c=>`<li><a href="#c-${c.id}">${esc(L(c,true))}</a></li>`).join('');
}
function applyLang(){
 const ar=st.lang==='ar',h=document.documentElement;h.lang=ar?'ar':'fr';h.dir=ar?'rtl':'ltr';
 $$('[data-t]').forEach(e=>{if(!('fr' in e.dataset))e.dataset.fr=e.innerHTML;e.innerHTML=ar&&T[e.dataset.t]?esc(iso(T[e.dataset.t])):e.dataset.fr});
 $$('[data-tp]').forEach(e=>{if(!('frp' in e.dataset))e.dataset.frp=e.placeholder;e.placeholder=ar&&T[e.dataset.tp]?T[e.dataset.tp]:e.dataset.frp});
 const b=$('#lang');b.textContent=ar?'Français':'العربية';b.lang=ar?'fr':'ar';b.dir=ar?'ltr':'rtl';modeL();
 $('#co-go').innerHTML=ic('chat')+`<span>${t('coGo')}</span>`;$('#co-legal').textContent=t('coLegal');
 $('#rail').innerHTML='';if(qr.length)qDraw();stat();shopFill();headCart();reqLinks();repDraw();
}
const megaX=()=>mega(false),sheetX=()=>sheet(false);
function mega(on){const was=!$('#mega').hidden;if(on&&!was)layOn(megaX);else if(!on&&was)layOff(megaX);$('#mega').hidden=!on;document.body.classList.toggle('mopen',on);['megaBtn','menuBtn'].forEach(i=>$('#'+i).setAttribute('aria-expanded',String(on)))}
function sheet(on){const was=document.body.classList.contains('fopen');if(on&&!was)layOn(sheetX);else if(!on&&was)layOff(sheetX);document.body.classList.toggle('fopen',on);if(was&&!on)$('#fopen').focus({preventScroll:true})}

/* ---------- events ---------- */
/* typing a number then clicking a button: the page is not redrawn under the click */
let mDown=false;const wait=[];
addEventListener('mousedown',()=>{mDown=true},true);
['mouseup','dragend','blur'].forEach(v=>addEventListener(v,e=>{if(v!=='blur'||e.target===window)setTimeout(()=>{mDown=false;wait.splice(0).forEach(f=>f())},0)},true));
const later=f=>mDown?wait.push(f):f();
document.addEventListener('click',e=>{
 const wl=e.target.closest('a[href^="https://wa.me"],a[href^="tel:"]');if(wl&&wl.id!=='co-go'&&!e.defaultPrevented)hit(wl.id==='s-go'?'service':wl.id==='f-go'?'find':'contact',wl.id==='f-go'?val('f-ref'):wl.id==='s-go'?val('s-mat'):wl.href.startsWith('tel:')?'tel':'WhatsApp');
 if(e.target.closest('[data-optout]')){optOut(!LOG.off);if(window.SHOP_SITE){location.reload();return}termsV();$('[data-optout]').focus({preventScroll:true});return}
 {const m=e.target.closest('[data-mgo]');if(m&&st.view==='moteur'){e.preventDefault();$('[data-view=moteur] .mres').scrollIntoView({block:'start',behavior:'smooth'});return}}
 if(e.target.closest('[data-co]')){const c=$('#coform');c.scrollIntoView({block:'start',behavior:'smooth'});return}
 if(e.target.closest('[data-skip]')){e.preventDefault();const h=$(`[data-view="${st.view}"] h1`)||$('#main');h.tabIndex=-1;h.focus();return}
 const a=e.target.closest('a[href^="#"]');
 if(lay&&a&&!a.target&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(a.dataset.rep!=null)st.rq=RX[+a.dataset.rep].old;go(decodeURIComponent(a.getAttribute('href').slice(1)));return}
 if(!e.target.closest('#mega,#megaBtn,#menuBtn'))mega(false);
 if(a&&!a.target){if(a.dataset.rep!=null)st.rq=RX[+a.dataset.rep].old;byLink=true;if(a.getAttribute('href')===location.hash){e.preventDefault();route();return}}
 const el=e.target.closest('[data-add],[data-kit],[data-mk],[data-ms],[data-mm],[data-sub],[data-fcat],[data-k],[data-rm],[data-tax],[data-vw],[data-fdone],[data-pq],[data-ci],[data-rmi],[data-copy],[data-copyq],[data-proq],[data-srv],[data-srvf],[data-redo],[data-rex],[data-rb],[data-askr]');if(!el)return;
 const d=el.dataset;
 if(d.add)add(d.add,d.from==='p'?qn($('#p-q').value):1);
 else if(d.kit){const m=motPick(),k=[m.gv,m.co].filter(Boolean).map(p=>p.id);k.forEach(i=>add(i,1,true));toast(k.map(i=>PM[i].ref).join(' + ')+' '+t('added'),true)}
 else if(d.mk){st.mk=+d.mk;st.ma='';save();motV();if(st.view==='moteur')motTable()}
 else if(d.ms){if(st.ms!==d.ms)st.ma='';st.ms=d.ms;save();motV()}
 else if(d.mm){st.mm=d.mm;save();motV()}
 else if('sub' in d){st.f.subs=!d.sub||st.f.subs.includes(d.sub)?[]:[d.sub];st.f.sp={};st.n=PAGE;listV();$(`#l-subs [data-sub="${d.sub}"]`)?.focus({preventScroll:true})}
 else if(d.fcat){st.f.cat=d.fcat;st.f.subs=[];st.n=PAGE;listV()}
 else if(d.k)facet(d.k);
 else if(d.rm){const k=d.rm;if(k==='q'||(k==='all'&&st.q)){st.q='';go('catalogue')}else if(k==='all'){st.f={...nof(),cat:st.f.cat,subs:st.f.subs};listV()}else if(k==='cat'){st.f={...st.f,cat:'',subs:[],sp:{}};listV()}else facet(k);if(!el.isConnected&&k!=='q')($('#chips .chip')||$('#l-title')).focus({preventScroll:true})}
 else if(d.tax){st.tx=d.tax;save();headCart();listV()}
 else if(d.vw){st.vw=d.vw;save();listV()}
 else if('fdone' in d)sheet(false);
 else if(d.pq){const i=$('#p-q');i.value=qn(qn(i.value)+ +d.pq);buyT()}
 else if(d.ci){const q=(st.cart[d.cid]||0)+ +d.ci;if(q<1)drop(d.cid);else setQ(d.cid,q)}
 else if(d.rmi)drop(d.rmi);
 else if('copyq' in d)copyTxt(quoteMsg());
 else if(d.copy){const n=d.copy==='v'?null:$('#'+d.copy);copyTxt(n?n.textContent:d.v,n)}
 else if(d.proq){const p=PM[d.proq];askRef(p.ref,Math.max(10,qn($('#p-q').value)),p.brand)}
 else if(d.askr)askRef(d.askr);
 else if(d.srv){const p=PM[d.srv];pend=()=>{$('#s-mat').value=`${p.brand} ${p.ref}`;reqLinks();$('#sform').scrollIntoView({block:'center'})};go('services')}
 else if('srvf' in d)$('#sform').scrollIntoView({block:'start',behavior:'smooth'});
 else if(d.rex!=null){st.rq=RX[+d.rex].old;if(phone.matches&&st.view==='home')go('remplacer');else repDraw()}
 else if('rb' in d){rbr=d.rb;rN=20;replaceV();$(`#rb [data-rb="${CSS.escape(rbr)}"]`)?.focus({preventScroll:true})}
 else if(d.redo){const o=orders.find(x=>x.no===d.redo);if(o){const miss=o.items.filter(i=>!PM[i.id]).length;o.items.forEach(i=>{if(PM[i.id])st.cart[i.id]=(st.cart[i.id]||0)+i.q});save();headCart(true);go('panier');if(miss)setTimeout(()=>toast(t('gone',miss)),80)}}
});
document.addEventListener('change',e=>{const x=e.target,d=x.dataset;
 if(d.cq){st.cart[d.cq]=qn(x.value);save();headCart();later(cartV)}
 else if(x.id==='p-q'){x.value=qn(x.value);buyT()}
 else if(x.id==='mamp'){let n=num(x.value);st.ma=n>0&&n<1000?kwT(n):'';if(st.ma){n/=DL();const m=MOT.reduce((a,b)=>Math.abs(b[2]-n)<Math.abs(a[2]-n)?b:a);const cur=MOT.find(y=>y[0]===+st.mk);if(!cur||Math.abs(cur[2]-n)/cur[2]>.3)st.mk=m[0]}save();later(()=>{motV();if(st.view==='moteur')motTable()})}
 else if(x.id==='fsort'){st.sort=x.value;listV()}
 else if(x.id==='p-city'){st.city=x.value;save();$('#p-est').textContent=estTxt(PM[st.pid])}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){mega(false);sheet(false)}
 if(e.key==='Enter'&&e.target.id==='mamp')e.target.blur();
 if(e.key==='Tab'&&document.body.classList.contains('fopen')){const l=[...$$('#side button:not([disabled]),#side a')].filter(x=>x.offsetParent),i=l.indexOf(document.activeElement);if(i<0||(e.shiftKey&&!i)||(!e.shiftKey&&i===l.length-1)){e.preventDefault();l[e.shiftKey?l.length-1:0]?.focus()}}
 if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){e.preventDefault();$('#q1').focus()}
});
['megaBtn','menuBtn'].forEach(i=>$('#'+i).addEventListener('click',()=>mega($('#mega').hidden)));
$('#fopen').addEventListener('click',()=>{sheet(true);$('#fclose').focus()});
['fclose','scrim'].forEach(i=>$('#'+i).addEventListener('click',()=>{sheet(false);mega(false)}));
$('#moreb').addEventListener('click',()=>{const n=st.n;st.n+=PAGE;listV();$$(st.vw==='tab'?'#grid tbody tr':'#grid .pc')[n]?.querySelector('h3 a,.ln2 a')?.focus({preventScroll:true})});
$('#rmore').addEventListener('click',()=>{const n=rN;rN=1e3;replaceV();const r=$$('#rtab tbody tr')[n];if(r){r.tabIndex=-1;r.focus({preventScroll:true})}});
$('#empty-b').addEventListener('click',()=>askRef(st.q));
const isDark=()=>document.documentElement.dataset.mode==='dark';
function modeL(){$('[name=theme-color]').content=isDark()?'#101831':'#ffffff';$('#sback').setAttribute('aria-label',t('sX'));$('#sclr').setAttribute('aria-label',t('erase'));const l=t(isDark()?'modeW':'modeD');$('#mode').setAttribute('aria-label',l);$('#mode').title=l}
$('#mode').addEventListener('click',()=>{const d=!isDark();if(d)document.documentElement.dataset.mode='dark';else delete document.documentElement.dataset.mode;store.set('mag-mode',d?'dark':'light');modeL()});
$('#lang').addEventListener('click',()=>{st.lang=st.lang==='ar'?'fr':'ar';save();applyLang();show(st.view,true)});
addEventListener('hashchange',route);
/* a photo that cannot load falls back to the drawing */
document.addEventListener('error',e=>{const i=e.target;if(i.tagName==='IMG'&&i.classList.contains('ph')&&PM[i.dataset.pid]){const d=document.createElement('div');d.innerHTML=draw(PM[i.dataset.pid],i.className.replace('ph ',''));i.replaceWith(d.firstChild)}},true);
addEventListener('claude:export',e=>e.detail.setRows('#grid',P.map(p=>({'Référence':p.ref,'Produit':p.name,'Marque':p.brand,'Famille':CM[p.cat].fr,'Prix HT (DH)':money(p.price)+(p.u?' / m':''),'Disponibilité':S.fr['st_'+p.s]}))));

/* ---------- start, and keep state across a live update ---------- */
const kept=()=>$$('[data-keep] input,[data-keep] textarea,[data-keep] select').filter(e=>e.id&&e.type!=='file');
const isC=e=>/checkbox|radio/.test(e.type);
function start(d){
 d=d||{};const sv=store.get('mag-store');
 for(const src of[sv,d.st])if(src&&typeof src==='object')for(const k in src)if(k in st)st[k]=src[k];
 if(!st.cart||typeof st.cart!=='object')st.cart={};for(const k in st.cart)if(!PM[k])delete st.cart[k];else st.cart[k]=qn(st.cart[k]);
 if(!CITY[st.city])st.city='fes';if(!S[st.lang])st.lang='fr';if(!st.who||typeof st.who!=='object')st.who={};if(!st.f||!st.f.sp)st.f=nof();if(!MOT.some(m=>m[0]===+st.mk))st.mk=1.5;if(st.tx!=='ht')st.tx='ttc';if(st.vw!=='tab')st.vw='card';if(st.dm!=='ship')st.dm='pick';if(typeof st.rq!=='string')st.rq='';
 const q=st.q,f=st.f,n=st.n;
 Object.assign(IMGS,store.get('mag-img')||{});applyLang();route();
 if(d.st&&st.view==='list'){st.q=q;st.f=f;st.n=n||PAGE;$('#q1').value=q;listV()}
 if(d.f){kept().forEach(e=>{if(e.id in d.f){if(isC(e))e.checked=d.f[e.id];else e.value=d.f[e.id]}});reqLinks()}
 window.claude?.hot?.snapshot?.(()=>({st:{...st},f:Object.fromEntries(kept().map(e=>[e.id,isC(e)?e.checked:e.value]))}));
}
function startShop(){window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data??{})}
