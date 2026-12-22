/* Back office, in French only: products and stock, Excel import, orders, visits, shop details. */
const STN={s:'En stock',l:'Stock bas',o:'Sur commande',r:'Reconditionné'},OST=['Nouvelle','Confirmée','Préparée','Livrée','Annulée'];
const TABS=[['prod','Produits'],['imp','Ajouter et importer'],['ord','Commandes'],['vis','Visites'],['set','Réglages']];
const eur=n=>`${money(n)} DH`,pl=(n,a,b=a+'s')=>`${nf0.format(n)} ${n>1?b:a}`,byId=id=>ALL.find(p=>p.id===id);
/* prices as people write them: 1250,50  1.250,50  1,250.50  1 250 DH */
function price(x){
 let s=String(x??'').replace(/[^\d.,-]/g,'').replace(/^[.,]+|[.,]+$/g,'');if(!/\d/.test(s))return NaN;
 const a=s.lastIndexOf(','),b=s.lastIndexOf('.');
 if(a>-1&&b>-1)s=a>b?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');
 else if(a>-1||b>-1){const c=a>-1?',':'.',k=s.split(c);s=k.length>2||(k[1].length===3&&k[0]!=='0')?k.join(''):k.join('.')}
 return r2(parseFloat(s))}
const FULL='La mémoire de ce navigateur est pleine : retirez des photos ajoutées, puis recommencez';
function setOver(id,k,v){cs.over[id]={...cs.over[id],[k]:v}}
function refresh(){const ok=saveCat();build();for(const k in st.cart)if(!PM[k])delete st.cart[k];save();headCart();if(!ok)toast(FULL);return ok}

/* ---------- pictures: resized here, kept in this browser ---------- */
function resize(file,w,h,png){return new Promise((ok,no)=>{const im=new Image(),u=URL.createObjectURL(file);im.onload=()=>{const k=Math.min(1,w/im.width,h/im.height),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));const x=c.getContext('2d');if(!png){x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height)}x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL(png?'image/png':'image/jpeg',.8))};im.onerror=()=>{URL.revokeObjectURL(u);no()};im.src=u})}
async function setPhoto(id,file){
 let d;try{d=await resize(file,640,640)}catch(e){toast('Image illisible : choisissez un fichier JPG ou PNG');return false}
 const old=IMGS[id];IMGS[id]=d;if(store.set('mag-img',IMGS))return true;
 if(old)IMGS[id]=old;else delete IMGS[id];toast(FULL);return false}

/* ---------- head of the page ---------- */
function kpis(){
 const low=P.filter(p=>p.s==='l').length,out=P.filter(p=>p.s==='o').length,nw=orders.filter(o=>o.status==='Nouvelle').length,f=document.activeElement?.dataset?.at;
 $('#kpis').innerHTML=[[nf0.format(P.length),'produits en ligne',''],[eur(Math.round(P.reduce((s,p)=>s+p.price*p.q,0))),'valeur du stock HT',''],[low,'en stock bas',low?'w':''],[out,'sur commande',''],[nw,nw>1?'nouvelles commandes':'nouvelle commande',nw?'a':'']].map(([b,l,c])=>`<div class="kpi ${c}"><b>${b}</b><span>${l}</span></div>`).join('');
 $('#atabs').innerHTML=TABS.map(([k,l])=>`<button type="button" role="tab" id="tab-${k}" data-at="${k}" aria-selected="${st.atab===k}" tabindex="${st.atab===k?0:-1}">${l}${k==='ord'&&nw?`<span class="n">${nw}</span>`:''}</button>`).join('');
 if(f)$(`#tab-${st.atab}`).focus({preventScroll:true});
}
function adminV(){
 if(!TABS.some(x=>x[0]===st.atab))st.atab='prod';kpis();
 $$('[data-ap]').forEach(e=>{e.hidden=e.dataset.ap!==st.atab;e.setAttribute('aria-labelledby','tab-'+e.dataset.ap)});
 ({prod:aRows,ord:aOrders,vis:visV,set:setV})[st.atab]?.();
 $('#a-brands').innerHTML=brandsOf(ALL).map(([b])=>`<option value="${esc(b)}">`).join('');
}
$('#atabs').addEventListener('click',e=>{const b=e.target.closest('[data-at]');if(b){st.atab=b.dataset.at;adminV()}});
$('#atabs').addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();const i=TABS.findIndex(x=>x[0]===st.atab);st.atab=TABS[(i+d+TABS.length)%TABS.length][0];adminV()});

/* ---------- products ---------- */
let aN=40;
const aList=()=>{const w=strip($('#a-q').value).split(/\s+/).filter(Boolean),f=$('#a-f').value;return ALL.filter(p=>(!f||(f==='h'?p.hid:!p.hid&&p.s===f))&&w.every(x=>p.h.includes(x)||(cmp(x)&&p.rc.includes(cmp(x)))))};
const pill=p=>p.hid?'<span class="pill">Masqué</span>':`<span class="pill ${p.s}">${STN[p.s]}</span>`;
const aRow=p=>`<tr data-id="${p.id}"${p.hid?' class="hid"':''}><td class="tph"><label class="aph" title="Changer la photo">${art(p,'ia')}<input type="file" accept="image/*" data-up="${p.id}" class="vh" aria-label="Changer la photo de ${esc(p.ref)}"></label></td><td class="trf"><code>${esc(p.ref)}</code></td><td class="tnm"><button type="button" data-edit="${p.id}">${esc(nb0(p.name))}</button><small>${esc(p.brand)}</small></td><td class="tfa">${esc(CM[p.cat].sf)}</td><td class="tpr" data-l="Prix HT"><input inputmode="decimal" data-ed="price" value="${String(p.price).replace('.',',')}" aria-label="Prix HT de ${esc(p.ref)}"></td><td class="tqt" data-l="Stock${p.u?' (m)':''}"><input class="q" type="number" min="0" data-ed="q" value="${p.q}" inputmode="numeric" aria-label="Stock de ${esc(p.ref)}"></td><td class="tst">${pill(p)}</td><td class="ted"><button type="button" class="mini" data-edit="${p.id}" aria-label="Modifier ${esc(p.ref)}">Modifier</button></td></tr>`;
function aRows(){
 const r=aList();$('#a-n').textContent=pl(r.length,'produit');
 $('#a-rows').innerHTML=r.slice(0,aN).map(aRow).join('');
 const m=r.length-aN;$('#a-more').hidden=m<=0;$('#a-more').textContent=`Afficher ${pl(Math.min(m,40),'produit')} de plus`;
}
$('#a-q').addEventListener('input',()=>{aN=40;aRows()});$('#a-f').addEventListener('change',()=>{aN=40;aRows()});
$('#a-more').addEventListener('click',()=>{aN+=40;aRows()});
$('#a-rows').addEventListener('change',e=>{const x=e.target,id=x.closest('tr').dataset.id,p=byId(id);
 if(x.dataset.up){const f=x.files[0];if(f)setPhoto(id,f).then(ok=>{if(ok){aRows();toast(`Photo de ${p.ref} remplacée`)}});return}
 const k=x.dataset.ed;if(!k)return;const v=k==='price'?price(x.value):parseInt(x.value);
 if(!(k==='price'?v>0:v>=0)){x.value=k==='price'?String(p.price).replace('.',','):p.q;toast(k==='price'?'Le prix doit être supérieur à 0':'Le stock doit être un nombre');return}
 setOver(id,k,v);refresh();const n=byId(id),tr=x.closest('tr');x.value=k==='price'?String(n.price).replace('.',','):n.q;tr.querySelector('.tst').innerHTML=pill(n);tr.classList.remove('saved');void tr.offsetWidth;tr.classList.add('saved');later(kpis)});
$('#a-rows').addEventListener('click',e=>{const b=e.target.closest('[data-edit]');if(b)editP(b.dataset.edit)});
$('#a-csvx').addEventListener('click',()=>{const q=x=>/["\t\n]/.test(x)?`"${String(x).replace(/"/g,'""')}"`:x;copyTxt([['référence','nom','marque','famille','prix','stock'],...aList().map(p=>[p.ref,p.name,p.brand,CM[p.cat].fr,String(p.price).replace('.',','),p.q])].map(r=>r.map(q).join('\t')).join('\n'))});

/* one product, all its fields */
const specTxt=p=>[...p.key,...p.all.filter(([l,v])=>!p.key.some(k=>k[0]===l&&k[1]===v))].map(x=>x.join(' : ')).join('\n');
const specStr=x=>x.split(/\n+/).map(l=>{const i=l.search(/\s*[:=]\s/),a=i>0?l.slice(0,i):'',b=i>0?l.slice(i).replace(/^\s*[:=]\s*/,''):l;return[a.trim(),b.trim()].map(s=>s.replace(/[;|]/g,','))}).filter(x=>x[0]&&x[1]).map(x=>x.join('|')).join(';');
const catOpts=c=>CATS.map(x=>`<option value="${x.id}"${x.id===c?' selected':''}>${esc(x.fr)}</option>`).join('');
let edId='';
function editP(id){
 const p=byId(id),D=$('#edit');if(!p)return;edId=id;
 D.innerHTML=`<form class="dgf" id="eform" novalidate><header><h2 id="e-h">${esc(p.ref)}</h2><button type="button" class="icb" data-ex aria-label="Fermer">${ic('x')}</button></header>
 <div class="fm">
 <label class="full">Nom<input id="e-name" required value="${esc(p.name)}"></label>
 <label>Marque<input id="e-brand" required list="a-brands" value="${esc(p.brand)}"></label><label>Famille<select id="e-cat">${catOpts(p.cat)}</select></label>
 <label>Prix HT (DH)<input id="e-price" required inputmode="decimal" value="${String(p.price).replace('.',',')}"></label><label>Stock${p.u?' (m)':''}<input id="e-q" type="number" min="0" inputmode="numeric" value="${p.q}"></label>
 <label class="full">Caractéristiques, une par ligne<textarea id="e-spec" rows="6">${esc(specTxt(p))}</textarea><small>Les trois premières s’affichent sur la carte du produit.</small></label>
 <div class="full eph"><span class="well">${art(p,'ia')}</span><div><label>Photo<input id="e-photo" type="file" accept="image/*"></label>${IMGS[id]?'<button type="button" class="mini" data-eph>Retirer cette photo</button>':''}</div></div>
 <label class="full chk"><input type="checkbox" id="e-hid"${p.hid?' checked':''}> Masquer ce produit dans la boutique</label></div>
 <p class="ferr" id="e-err" role="alert" hidden></p>
 <div class="ra"><button class="btn pri">Enregistrer</button><button type="button" class="btn ghost" data-ex>Annuler</button>${p.added?'<button type="button" class="btn ghost del" data-edel>Supprimer le produit</button>':''}</div></form>`;
 D.showModal();
}
$('#edit').addEventListener('click',async e=>{const D=$('#edit'),b=e.target;
 if(b===D||b.closest('[data-ex]')){D.close();return}
 if(b.closest('[data-eph]')){delete IMGS[edId];store.set('mag-img',IMGS);D.close();editP(edId);if(st.view==='admin')aRows();return}
 const x=b.closest('[data-edel]');if(x){if(!x.dataset.ok){x.dataset.ok=1;x.textContent='Supprimer ? Cliquez encore';return}
  const r=byId(edId)?.ref;cs.added=cs.added.filter(a=>a[0]!==edId);delete cs.over[edId];delete IMGS[edId];store.set('mag-img',IMGS);refresh();D.close();adminV();toast(`${r} supprimé`)}});
$('#edit').addEventListener('submit',async e=>{if(e.target.id!=='eform')return;e.preventDefault();
 const p=byId(edId),pr=price(val('e-price')),q=parseInt(val('e-q')),er=$('#e-err'),bad=!val('e-name')?['e-name','Le nom est à remplir.']:!val('e-brand')?['e-brand','La marque est à remplir.']:!(pr>0)?['e-price','Le prix doit être supérieur à 0.']:!(q>=0)?['e-q','Le stock doit être un nombre.']:null;
 if(bad){er.hidden=false;er.textContent=bad[1];$('#'+bad[0]).focus();return}
 const n={name:val('e-name'),brand:val('e-brand'),cat:$('#e-cat').value,price:pr,q},sp=specStr($('#e-spec').value);
 for(const k in n)if(n[k]!==p[k])setOver(edId,k,n[k]);
 if(sp!==specStr(specTxt(p)))setOver(edId,'spec',sp);if($('#e-hid').checked!==p.hid)setOver(edId,'hid',$('#e-hid').checked);
 const f=$('#e-photo').files[0],ok=refresh()&&(!f||await setPhoto(edId,f));$('#edit').close();adminV();if(ok)toast(`${p.ref} enregistré`)});

/* ---------- add and import ---------- */
$('#a-cat').innerHTML=catOpts();
/* the brand as it is already written in the shop: "schneider" becomes "Schneider Electric" */
function brandFix(b){const k=cmp(b);if(!k)return'';const l=brandsOf(ALL).map(x=>x[0]);return l.find(x=>cmp(x)===k)||(k.length>2&&l.find(x=>cmp(x).startsWith(k)||k.startsWith(cmp(x))&&cmp(x).length>4))||(k.length>4&&l.find(x=>lev1(cmp(x),k)))||b.trim()}
/* add or update one product; true when it is new */
function upsert({ref,name,brand,cat,price,q,spec}){
 const old=ALL.find(p=>p.rc===cmp(ref));
 if(old){const n={price,q};if(name)n.name=name;if(brand)n.brand=brand;if(cat)n.cat=cat;if(spec)n.spec=spec;for(const k in n)if(n[k]!==old[k])setOver(old.id,k,n[k]);return false}
 let id=slug(ref)||'produit',n=2;while(ALL.some(p=>p.id===id)||cs.added.some(r=>r[0]===id))id=`${slug(ref)}-${n++}`;
 cs.added.push([id,cat,brand,name,ref.trim(),'',price,(q<=0?'o':q<=2?'l':'s')+Math.max(0,q),'',{added:true,spec:spec||''}]);return true}
$('#aform').addEventListener('submit',async e=>{e.preventDefault();
 const ref=val('a-ref'),pr=price(val('a-price'));if(!cmp(ref)){$('#a-ref').focus();return}if(!(pr>0)){toast('Le prix doit être supérieur à 0');$('#a-price').focus();return}
 const isNew=upsert({ref,name:val('a-name'),brand:brandFix(val('a-brand')),cat:val('a-cat'),price:pr,q:Math.max(0,parseInt(val('a-qty'))||0),spec:specStr($('#a-short').value)}),f=$('#a-photo').files[0],ok=refresh();
 if(f){const p=ALL.find(x=>x.rc===cmp(ref));if(p)await setPhoto(p.id,f)}
 e.target.reset();adminV();if(ok)toast(isNew?`${ref} est en ligne dans la boutique`:`${ref} existait déjà : fiche mise à jour`)});
/* cells between quotes may hold the separator, line breaks and doubled quotes, as Excel writes them */
function cells(x){
 x=x.replace(/\r\n?/g,'\n');const h=x.trim().split('\n')[0]||'',sep=h.includes('\t')?'\t':h.includes(';')?';':(h.match(/,/g)||[]).length>3?',':';',R=[];let r=[],c='',q=false;
 for(let i=0;i<x.length;i++){const k=x[i];
  if(q){if(k==='"'&&x[i+1]==='"'){c+='"';i++}else if(k==='"')q=false;else c+=k}
  else if(k==='"'&&!c.trim()){c='';q=true}else if(k===sep){r.push(c);c=''}else if(k==='\n'){r.push(c);R.push(r);r=[];c=''}else c+=k}
 r.push(c);R.push(r);return R.map(l=>l.map(y=>y.replace(/\s+/g,' ').trim())).filter(l=>l.some(Boolean))}
const HEAD=[['ref',/^ref|^code|^article$/],['name',/^nom|^desig|^produit|^libell|^descr/],['brand',/^marque|^fabric/],['fam',/^famil|^categ|^rayon/],['pr',/^prix|^pu|^tarif/],['qt',/^stock|^quant|^qte|^qt/]];
const famOf=k=>{k=strip(k).trim();if(!k)return'';const s=k.replace(/s$/,'');return CATS.find(z=>z.id===k||strip(z.fr).startsWith(s)||strip(z.sf).startsWith(s)||z.tags.split(' ').some(y=>y===k||y===s))?.id||Object.values(SM).find(z=>strip(z.fr).startsWith(s))?.cat||''};
let imp=[];
function impCheck(){const last={};imp.forEach((r,i)=>{const k=cmp(r.ref);if(k)last[k]=i});
 imp.forEach((r,i)=>{const old=cmp(r.ref)?ALL.find(p=>p.rc===cmp(r.ref)):null;r.old=old;
  r.err=!cmp(r.ref)?'référence manquante':last[cmp(r.ref)]!==i?'en double, la dernière ligne compte':!(r.price>0)?'prix à corriger':!(r.q>=0)?'stock à corriger':old?'':!r.name?'nom manquant':!r.brand?'marque manquante':!r.cat?'famille ?':''})}
function parseCsv(x){
 const R=cells(x);let ix={ref:0,name:1,brand:2,fam:3,pr:4,qt:5};
 if(R[0]&&HEAD[0][1].test(strip(R[0][0]))||R[0]?.filter(c=>HEAD.some(h=>h[1].test(strip(c)))).length>2){const h=R.shift().map(strip);ix={};HEAD.forEach(([k,re])=>{const i=h.findIndex(c=>re.test(c));if(i>-1)ix[k]=i})}
 imp=R.map(c=>{const g=k=>ix[k]==null?'':c[ix[k]]||'',q=price(g('qt'));return{ref:g('ref'),name:g('name'),brand:brandFix(g('brand')),cat:famOf(g('fam')),price:price(g('pr')),q:Number.isFinite(q)?Math.max(0,Math.floor(q)):NaN}});impCheck();return imp}
function impDraw(){
 const ok=imp.filter(r=>!r.err).length;
 $('#a-prev').innerHTML=imp.length?`<div class="tw"><table class="at imp"><thead><tr><th>Référence</th><th>Produit</th><th>Prix HT</th><th>Stock</th><th>Résultat</th></tr></thead><tbody>${imp.map((r,i)=>`<tr><td><code>${esc(r.ref)}</code></td><td>${esc(r.name||r.old?.name||'')}<small>${esc([r.brand||r.old?.brand,r.cat?CM[r.cat].fr:r.old?CM[r.old.cat].fr:''].filter(Boolean).join(', '))}</small></td><td>${r.price>0?money(r.price):''}</td><td>${r.q>=0?r.q:''}</td><td>${r.err==='famille ?'?`<select data-ic="${i}" aria-label="Famille de ${esc(r.ref)}"><option value="">Famille ?</option>${catOpts()}</select>`:`<span class="pill ${r.err?'l':r.old?'r':'s'}">${r.err?esc(r.err):r.old?'Mise à jour':'Nouveau'}</span>`}</td></tr>`).join('')}</tbody></table></div>${ok?`<div class="ra"><button type="button" class="btn pri" id="a-imp">Mettre en ligne ${pl(ok,'produit')}</button></div>`:''}`:'<p class="mute">Collez au moins une ligne.</p>'}
$('#iform').addEventListener('submit',e=>{e.preventDefault();parseCsv($('#a-csv').value);impDraw()});
$('#a-ex').addEventListener('click',()=>{$('#a-csv').value='référence;nom;marque;famille;prix;stock\nATV320U40N4C;Variateur Altivar Machine ATV320, 4 kW tri 400 V;schneider;Variateurs;6 480;2\nLC1D38M7;Contacteur TeSys D 38 A, bobine 220 V AC;Schneider Electric;Contacteurs;820;12\nE2B-M12KS04-WP-C1;Détecteur inductif M12, PNP NO, 4 mm;Omron;Capteurs;215,50;18\nLC1D18M7;Contacteur TeSys D 18 A, bobine 220 V AC;Schneider Electric;Contacteurs;385;40';parseCsv($('#a-csv').value);impDraw()});
$('#a-prev').addEventListener('change',e=>{const i=e.target.dataset.ic;if(i!=null&&e.target.value){imp[i].cat=e.target.value;impCheck();impDraw()}});
$('#a-prev').addEventListener('click',e=>{if(!e.target.closest('#a-imp'))return;const ok=imp.filter(r=>!r.err);let n=0;ok.forEach(r=>{if(upsert(r))n++});const sv=refresh();imp=[];$('#a-csv').value='';$('#a-prev').innerHTML='';adminV();if(sv)toast(`${pl(n,'produit ajouté','produits ajoutés')}, ${ok.length-n} mis à jour`)});

/* ---------- orders: confirming takes the pieces out of stock, cancelling puts them back ---------- */
const TAKE=s=>s==='Confirmée'||s==='Préparée'||s==='Livrée',PAYN={cod:'Paiement à la livraison',vir:'Virement',chq:'Chèque société'};
function setStatus(o,s){
 if(TAKE(s)&&!o.mv){o.mv={};o.items.forEach(i=>{const p=byId(i.id),n=p?Math.min(p.q,i.q):0;if(n){o.mv[i.id]=n;setOver(i.id,'q',p.q-n)}})}
 else if(!TAKE(s)&&o.mv){for(const id in o.mv){const p=byId(id);if(p)setOver(id,'q',p.q+o.mv[id])}delete o.mv}
 o.status=s;saveOrd();refresh()}
function aOrders(){
 $('#a-orders').innerHTML=orders.length?orders.map(o=>{const w=telNum(o.tel),out=o.mv?Object.values(o.mv).reduce((a,b)=>a+b,0):0,lack=o.mv?o.items.reduce((a,i)=>a+i.q-(o.mv[i.id]||0),0):0,tva=r2(o.total-o.ht-o.del);
  return `<article class="ord"><header><div><h2 class="h3">${esc(o.no)}</h2><p class="om">${esc(o.at)}</p></div><label class="sel">État<select data-os="${esc(o.no)}">${OST.map(s=>`<option${s===o.status?' selected':''}>${s}</option>`).join('')}</select></label></header>
  <dl class="ocl"><div><dt>Client</dt><dd>${esc([o.name,o.co].filter(Boolean).join(', '))}</dd></div><div><dt>Téléphone</dt><dd dir="ltr">${esc(o.tel)}</dd></div>${o.ice?`<div><dt>ICE</dt><dd>${esc(o.ice)}</dd></div>`:''}<div><dt>${o.dm==='pick'?'Retrait':'Livraison'}</dt><dd>${o.dm==='pick'?'Au magasin':esc([o.addr,CITY[o.city]?.fr].filter(Boolean).join(', '))}</dd></div><div><dt>Paiement</dt><dd>${PAYN[o.pay]||''}</dd></div>${o.note?`<div><dt>Remarque</dt><dd>${esc(o.note)}</dd></div>`:''}</dl>
  <table class="oit"><tbody>${o.items.map(i=>`<tr><td>${i.q} ×</td><td>${esc(i.name)}<code>${esc(i.ref)}</code></td><td>${eur(r2(i.price*i.q))}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>Total HT</td><td>${eur(o.ht)}</td></tr><tr><td></td><td>TVA 20 %</td><td>${eur(tva)}</td></tr>${o.del?`<tr><td></td><td>Livraison TTC</td><td>${eur(o.del)}</td></tr>`:''}<tr class="gt"><td></td><td>Total TTC</td><td>${eur(o.total)}</td></tr></tfoot></table>
  <div class="oa">${w.length>8?`<a class="btn ghost" href="https://wa.me/${w}" target="_blank" rel="noopener">${ic('chat')}Écrire au client</a>`:''}${o.mv?`<p class="om">${pl(out,'pièce sortie','pièces sorties')} du stock${lack?`, ${lack} à commander au fournisseur`:''}.</p>`:o.status==='Nouvelle'?'<p class="om">Passez la commande en « Confirmée » : les pièces sortent du stock.</p>':''}</div></article>`}).join('')
 :`<div class="empty"><h2>Aucune commande pour l’instant</h2><p>Passez une commande test depuis la boutique : elle apparaît ici, avec le client et le total.</p><a class="btn pri" href="#catalogue">Ouvrir la boutique</a></div>`}
$('#a-orders').addEventListener('change',e=>{const no=e.target.dataset.os,o=orders.find(x=>x.no===no);if(!o)return;setStatus(o,e.target.value);adminV();$(`[data-os="${CSS.escape(no)}"]`)?.focus({preventScroll:true});toast(`${no} : ${o.status.toLowerCase()}`)});

/* ---------- visits ---------- */
const STATS=window.SHOP_STATS||'',DAY=864e5;
let visN=7,visEx=false,far=null,farE='';
const dayK=t=>{const d=new Date(t);return d.getFullYear()*1e4+(d.getMonth()+1)*100+d.getDate()};
/* made-up visits, only to show the screen before the shop is online; the page says so */
function visSample(){
 let s=7;const R=n=>{s=(s*16807)%2147483647;return s%n},pick=a=>a[R(a.length)],now=Date.now(),E=[],pr=['ATV320U15N4C','LC1D18M7','6ES7214-1AG40-0XB0','XS618B1PAL2','E5CC-RX2ASM-800','GV2ME08','SSR-40DA','NDR-120-24'].filter(r=>P.some(p=>p.ref===r));
 for(let i=0;i<150;i++){const t=now-R(30)*DAY-R(9)*36e5-R(3600)*1e3,b={v:'x'+R(95),s:'x'+i,src:pick(['Google','Google','Google','WhatsApp','WhatsApp','Facebook','direct']),dev:pick(['Téléphone','Téléphone','Téléphone','Ordinateur','Ordinateur','Tablette']),lg:pick(['fr','fr','ar']),city:pick(['Fès','Fès','Fès','Meknès','Casablanca','Rabat','Taza','Tanger'])};let k=t;const h=(e,d)=>{E.push({...b,t:k,e,d});k+=2e4+R(9e4)};
  h('page',pick(['accueil','accueil','c-variateurs','c-protection']));if(R(3))h('search',pick(['contacteur 18a','atv320','variateur 1.5kw','فارياتور','lc1d18','capteur m18']));if(!R(6))h('none',pick(['atv71 22kw','roulement 6205','moteur 11kw']));
  const n=R(4);let x='';for(let j=0;j<n;j++)h('product',x=pick(pr));if(x&&!R(3)){h('add',x);h('page','panier');if(R(2))h('order',`${1+R(4)} ${400+R(60)*95}`)}else if(!R(7))h('contact','WhatsApp')}
 return E.filter(e=>e.t<=now)}
const visAll=()=>visEx?visSample():STATS?far||[]:logGet();
async function visLoad(){const k=sessionStorage.getItem('mag-key')||'';if(!k)return;farE='';try{const r=await fetch(`${STATS}?days=30`,{headers:{authorization:`Bearer ${k}`}});if(r.status===401){sessionStorage.removeItem('mag-key');throw new Error('Clé refusée')}if(!r.ok)throw new Error('Serveur injoignable');far=await r.json()}catch(e){far=null;farE=e.message==='Clé refusée'?e.message:'Serveur injoignable, réessayez'}if(st.atab==='vis')visV()}
const PGN={accueil:'l’accueil',catalogue:'tout le catalogue',panier:'son panier',commande:'son panier',merci:'',devis:'',moteur:'le choix selon le moteur',remplacer:'les remplacements',introuvable:'le formulaire de recherche de pièce',services:'la réparation',contact:'les coordonnées',conditions:'les conditions de vente',credits:'les crédits photos'};
const pgName=d=>d in PGN?PGN[d]:CM[d.slice(2)]&&d[0]==='c'?`la famille ${CM[d.slice(2)].fr}`:SM[d.slice(2)]&&d[0]==='s'?`la gamme ${SM[d.slice(2)].fr}`:d.startsWith('b-')?`la marque ${brandsOf(ALL).find(([b])=>slug(b)===d.slice(2))?.[0]||d.slice(2)}`:d;
const stepTxt={page:d=>{const n=pgName(d);return n&&`a ouvert ${n}`},search:d=>`a cherché « ${d} »`,none:d=>`a cherché « ${d} », sans résultat`,product:d=>`a regardé ${d}`,add:d=>`a mis ${d} au panier`,quote:()=>'a ouvert un devis',order:d=>{const[n,x]=d.split(' ');return `a envoyé sa commande vers WhatsApp, ${eur(+x||0)}`},contact:d=>d==='tel'?'a appelé le magasin':'a ouvert WhatsApp',service:d=>`a demandé une réparation${d?` pour ${d}`:''}`,find:d=>`a demandé la pièce ${d}`};
const STRONG={add:1,order:1,none:1,contact:1,service:1,find:1};
function visV(){
 const box=$('#a-vis'),now=Date.now(),d0=new Date();d0.setHours(0,0,0,0);
 if(STATS&&!visEx&&!far){box.innerHTML=`<form class="card" id="visk"><h2>Visites de la boutique</h2><label>Clé du magasin<input id="v-key" type="password" autocomplete="current-password" required></label>${farE?`<p class="ferr" role="alert">${esc(farE)}</p>`:''}<div class="ra"><button class="btn pri">Voir les visites</button></div></form>`;if(sessionStorage.getItem('mag-key')&&!farE)visLoad();return}
 const from=visN===1?+d0:+d0-(visN-1)*DAY,E=visAll().filter(e=>e&&e.t>=from&&e.t<=now+6e4),S={};E.forEach(e=>(S[e.s]=S[e.s]||[]).push(e));
 const L=Object.values(S).map(a=>a.sort((x,y)=>x.t-y.t)).sort((a,b)=>b[b.length-1].t-a[a.length-1].t),has=k=>L.filter(a=>a.some(e=>e.e===k)).length;
 const cnt=(f,g)=>{const m={};E.filter(f).forEach(e=>{const k=g(e);if(k)m[k]=(m[k]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1])},per=g=>{const m={};L.forEach(a=>{const k=g(a[0]);if(k)m[k]=(m[k]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1])};
 const n=visN===1?24:visN,B=[...Array(n)].map((_,i)=>{if(visN===1)return{l:`${i} h`,n:L.filter(a=>new Date(a[0].t).getHours()===i).length};const d=new Date(from+i*DAY+36e5*3);return{l:visN>7?`${d.getDate()}/${d.getMonth()+1}`:['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'][d.getDay()],f:`${d.getDate()}/${d.getMonth()+1}`,n:L.filter(a=>dayK(a[0].t)===dayK(d)).length}}),mx=Math.max(1,...B.map(b=>b.n));
 const lst=(h,a,o={})=>{const m=Math.max(1,...a.map(x=>x[1]));return `<section class="vl"><h3>${h}</h3>${a.length?`<ol>${a.slice(0,o.n||6).map(([k,v])=>`<li><span class="vk">${o.f?o.f(k):esc(k)}</span><b>${v}</b><i style="width:${v/m*100}%"></i></li>`).join('')}</ol>`:`<p class="mute">${o.e||'Rien sur cette période.'}</p>`}</section>`};
 const pLink=r=>{const p=ALL.find(x=>x.ref===r);return p?`<a href="#p-${p.id}">${esc(r)}</a>`:esc(r)},src=k=>k==='direct'?'Lien direct ou inconnu':esc(k);
 const fun=[[L.length,L.length>1?'visites':'visite'],[new Set(E.map(e=>e.v||e.s)).size,'visiteurs différents'],[has('product'),'ont regardé un produit'],[has('add'),'ont rempli un panier'],[has('order'),'ont commandé']];
 const when=t=>{const d=new Date(t),h=`${d.getHours()} h ${p2(d.getMinutes())}`,k=dayK(t);return(k===dayK(now)?'Aujourd’hui':k===dayK(now-DAY)?'Hier':dmy(d))+`, ${h}`};
 box.innerHTML=`<div class="vtop"><div class="seg" role="group" aria-label="Période">${[[1,'Aujourd’hui'],[7,'7 jours'],[30,'30 jours']].map(([k,l])=>`<button type="button" data-vn="${k}" aria-pressed="${visN===k}">${l}</button>`).join('')}</div><button type="button" class="btn ghost" data-vex aria-pressed="${visEx}">${visEx?'Quitter l’exemple':'Voir un exemple rempli'}</button></div>
 <p class="vnote${visEx?' ex':''}">${visEx?'<b>Exemple.</b> Ces visites sont inventées, pour montrer l’écran quand la boutique est en ligne.':STATS?'Toutes les visites de la boutique. Aucun nom, aucun numéro, aucune adresse IP n’est gardé.':'<b>Version de démonstration.</b> Seules les visites faites dans ce navigateur apparaissent. Sur l’hébergement du magasin, celles de tous les visiteurs arrivent ici, avec leur ville.'}</p>
 <div class="kpis vf">${fun.map(([b,l])=>`<div class="kpi"><b>${nf0.format(b)}</b><span>${l}</span></div>`).join('')}</div>
 <figure class="vch"><figcaption>Visites par ${visN===1?'heure':'jour'}</figcaption><div class="vb n${n}" role="img" aria-label="${B.filter(b=>b.n).map(b=>`${b.f||b.l} : ${b.n}`).join(', ')||'Aucune visite'}">${B.map((b,i)=>`<div title="${b.f||b.l} : ${pl(b.n,'visite')}"><span>${b.n&&(n<10||b.n===mx)?b.n:''}</span><i style="height:${b.n/mx*100}%"${b.n?'':' class="z"'}></i><em>${n<10||(n===24?i%3===0:(n-1-i)%5===0)?b.l:''}</em></div>`).join('')}</div></figure>
 <div class="vg">${lst('Provenance',per(e=>e.src),{f:src})}${lst('Villes',per(e=>e.city),{e:'La ville s’affiche une fois la boutique sur son propre hébergement.'})}${lst('Appareils',per(e=>e.dev))}
 ${lst('Produits les plus regardés',cnt(e=>e.e==='product',e=>e.d),{f:pLink})}${lst('Recherches',cnt(e=>e.e==='search',e=>e.d.toLowerCase()))}${lst('Recherches sans résultat',cnt(e=>e.e==='none',e=>e.d.toLowerCase()),{e:'Aucune : tout ce qui a été cherché existe au catalogue.'})}</div>
 <h2 class="vh2">Dernières visites</h2>${L.length?`<ul class="vs">${L.slice(0,12).map(a=>{const f=a[0],mn=Math.round((a[a.length-1].t-f.t)/6e4),steps=[];a.forEach(e=>{const x=stepTxt[e.e]?.(String(e.d||''));if(x&&steps[steps.length-1]?.[0]!==x)steps.push([x,STRONG[e.e]])});
  return `<li><p><b>${when(f.t)}</b><span>${esc([f.city,f.dev,f.src==='direct'?'':`depuis ${f.src}`,f.lg==='ar'?'en arabe':'',mn?`${mn}\u00a0min`:''].filter(Boolean).join(', '))}</span></p><ol>${steps.slice(0,12).map(([x,s])=>`<li${s?' class="k"':''}><bdi>${esc(x)}</bdi></li>`).join('')}${steps.length>12?`<li>et ${steps.length-12} autres étapes</li>`:''}</ol></li>`}).join('')}</ul>`:'<p class="mute">Ouvrez la boutique, cherchez une pièce, regardez un produit : la visite s’affiche ici.</p>'}`;
}
$('#a-vis').addEventListener('click',e=>{const b=e.target.closest('[data-vn],[data-vex]');if(!b)return;if(b.dataset.vn)visN=+b.dataset.vn;else{visEx=!visEx;if(visEx&&visN===1)visN=7}visV();$(b.dataset.vn?`[data-vn="${visN}"]`:'[data-vex]')?.focus({preventScroll:true})});
$('#a-vis').addEventListener('submit',e=>{e.preventDefault();sessionStorage.setItem('mag-key',val('v-key'));farE='';visLoad()});

/* ---------- shop details ---------- */
const SET=['name','tel','wa','addr','o1','c1','o2','c2','fee','free','ice','rc','if','val'];let newLogo=null;
const logoP=()=>{const l=newLogo??SHOP.logo;$('#t-logop').innerHTML=l?`<span class="well"><img src="${esc(l)}" alt="Logo"></span><button type="button" class="mini" id="t-logox">Retirer le logo</button>`:''};
function setV(){newLogo=null;SET.forEach(k=>$('#t-'+k).value=SHOP[k]??'');$('#t-logo').value='';logoP()}
$('#t-logo').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{newLogo=await resize(f,480,160,true);logoP()}catch(x){toast('Image illisible : choisissez un fichier JPG ou PNG')}});
$('#t-logop').addEventListener('click',e=>{if(e.target.closest('#t-logox')){newLogo='';$('#t-logo').value='';logoP()}});
$('#setform').addEventListener('submit',e=>{e.preventDefault();
 for(const k of['tel','wa'])if(val('t-'+k)&&!telOk(val('t-'+k))){toast('Numéro marocain attendu, par exemple 05 35 12 34 56');$('#t-'+k).focus();return}
 for(const[a,b]of[['o1','c1'],['o2','c2']]){const x=mins(val('t-'+a)),y=mins(val('t-'+b));if((x==null)!==(y==null)||(x!=null&&y<=x)){toast('L’heure de fermeture doit suivre l’ouverture');$('#t-'+b).focus();return}}
 SET.forEach(k=>{const v=val('t-'+k);SHOP[k]=/^(fee|free|val)$/.test(k)?Math.max(0,+v||0):k==='name'?v||SHOP0.name:v});if(newLogo!==null)SHOP.logo=newLogo;
 const ok=store.set('mag-shop',SHOP);shopFill();document.title=`Espace magasin | ${SHOP.name}`;setV();toast(ok?'Coordonnées enregistrées dans toute la boutique':FULL)});

let rz;
$('#a-reset').addEventListener('click',e=>{const b=e.currentTarget;if(!rz){b.textContent='Tout effacer ? Cliquez encore';rz=setTimeout(()=>{rz=0;b.textContent='Réinitialiser la démo'},4000);return}
 clearTimeout(rz);rz=0;b.textContent='Réinitialiser la démo';cs={over:{},added:[]};orders=[];saveOrd();for(const k in IMGS)delete IMGS[k];store.set('mag-img',{});for(const k in SHOP)delete SHOP[k];Object.assign(SHOP,SHOP0);store.set('mag-shop',{});store.set('mag-log',[]);refresh();shopFill();adminV();toast('Démo remise à zéro')});
