/* Hosted copy: visits go to this site's own counter (/hit.js), which adds the town and never keeps the IP address.
   Clicks are named with catalogue words only. What a visitor types, a name or a phone number is never sent. */
window.SHOP_SITE=true;
(()=>{
 const SEL='a,button,[role=button],input[type=checkbox],input[type=radio],select,summary,.it',ref=id=>PM[id]?.ref||'produit';
 const name=el=>{
  if(document.body.dataset.v==='admin')return'espace magasin';
  const d=el.dataset,h=el.getAttribute('href')||'',old=i=>RX[+i]?.old||'';
  if(el.id==='co-go')return'commander sur WhatsApp';
  if(el.matches('.it'))return`voir ${el.querySelector('code')?.textContent||''}, recherche`;
  if(d.add)return`panier ${ref(d.add)}`;if(d.rmi)return`retirer ${ref(d.rmi)}`;if(d.kit!=null)return'panier ensemble moteur';
  if(d.rep!=null)return`remplacer ${old(d.rep)}`;if(d.rex!=null)return`remplacer ${old(d.rex)}`;
  if(d.rq!=null)return'recherche recente';if(d.rm!=null)return'effacer un filtre';if(d.askr!=null||d.ask!=null||el.id==='empty-b')return'demander une piece';
  if(d.k)return`filtre ${d.k.split('|').pop()}`;if('sub'in d)return`rayon ${d.sub||'tout'}`;if(d.mk)return`moteur ${d.mk} kW`;if(d.ms||d.mm)return`moteur ${d.ms||d.mm}`;
  if(d.pq||d.ci)return'quantite';if(el.closest('#past'))return'ancienne commande';if(el.matches('.sgo'))return'recherche';
  if(h.startsWith('#p-'))return`voir ${ref(h.slice(3))}`;if(h.startsWith('#q-'))return'recherche';if(h.startsWith('#'))return`page ${h.slice(1)||'accueil'}`;
  if(/^https:\/\/wa\.me/.test(h))return'WhatsApp';if(h.startsWith('tel:'))return'appeler';return''};
 addEventListener('click',e=>{const el=e.target.closest?.(SEL),n=el&&name(el);if(n)el.setAttribute('data-track',n)},true);
 /* steps that are not clicks, and the page a visitor arrives on */
 let come='';
 window.shopEvent=(e,d)=>{const n={search:'recherche trouvee',none:'recherche sans resultat',order:'commande envoyee'}[e];
  if(window.scTrack){if(n)scTrack(n)}else if(!come)come=e==='product'||e==='page'?`arrivee ${d}`:'arrivee recherche'};
 addEventListener('DOMContentLoaded',()=>{if(LOG.off)return;const s=document.createElement('script');s.src='/hit.js?v=2';s.setAttribute('data-tour','');s.onload=()=>{if(come&&window.scTrack)scTrack(come)};document.head.append(s)});
})();
