{
/* Projet Firebase. Ces valeurs sont publiques par nature : l'accès est protégé par firestore.rules. Vides : mode aperçu. */
const CONF={projectId:'cul-sec-ab51b',apiKey:'AIzaSyC8zVy0ppdFYTt1KRmNxCYEE7-JY2OVxbE'};
const TITRE='Les 21 ans de Ludivine';
const ORGA='orga@example.com', MAX=5;

const FS=CONF.fs||'https://firestore.googleapis.com', ID=CONF.id||'https://identitytoolkit.googleapis.com', TK=CONF.tk||'https://securetoken.googleapis.com';
const demo=!CONF.projectId, $=i=>document.getElementById(i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const rnd=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>'abcdefghijklmnopqrstuvwxyz012345'[x&31]).join('');
const sum=(l,f)=>l.reduce((n,x)=>n+f(x),0), sh=n=>n+' shot'+(n>1?'s':''), T={F:'Filles',G:'Garçons'};
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
let me=ls.get('culsec-me');if(!me){me=rnd(24);ls.set('culsec-me',me)}

/* ---- stockage : appareil (aperçu) ou Firestore ---- */
const fresh=()=>({st:'open',win:null,acts:[],gifts:[],drunk:[]});
const sample=()=>({E:{...fresh(),acts:['Beer pong','Tir à la corde','Blind test','Limbo'].map((n,i)=>({id:'a'+i,n,win:null}))},
  votes:[['Camille','F',3],['Hugo','G',4],['Inès','F',2],['Nathan','G',5],['Chloé','F',1,true],['Théo','G',2],['Maxime','F',2]].map(([n,t,s,soft],i)=>({id:'p'+i,n,t,s,soft:!!soft,at:Date.now()-(i*5+2)*36e5}))});
let L=demo?ls.get('culsec-v2')||sample():null;
const keep=()=>ls.set('culsec-v2',L), copy=x=>JSON.parse(JSON.stringify(x));
const local={
  async etat(){return copy(L.E)},async saveEtat(E){L.E=copy(E);keep()},
  async mine(){return copy(L.votes.find(v=>v.id===me)||null)},
  async put(v){const o=L.votes.find(x=>x.id===v.id);L.votes=L.votes.filter(x=>x!==o);L.votes.push({...v,at:v.at||o?.at||Date.now()});keep()},
  async del(id){L.votes=L.votes.filter(v=>v.id!==id);keep()},
  async list(){return copy(L.votes)},async login(){},logged:()=>true};
let tok=null,exp=0,ref=ls.get('culsec-orga');
const doc=`${FS}/v1/projects/${CONF.projectId}/databases/(default)/documents`;
async function call(url,o={}){const r=await fetch(url+(url.includes('?')?'&':'?')+'key='+CONF.apiKey,o);if(r.ok)return r.json();const e=Error('http '+r.status);e.code=r.status;throw e}
const J=(m,b)=>({method:m,headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
async function auth(){
  if(!ref)return{};
  if(Date.now()>exp){let r;try{r=await call(`${TK}/v1/token`,J('POST',{grant_type:'refresh_token',refresh_token:ref}))}catch(e){if(e.code===400){ref=null;ls.set('culsec-orga',null)}throw e}tok=r.id_token;exp=Date.now()+(r.expires_in-120)*1e3}
  return{Authorization:'Bearer '+tok}}
const toVote=d=>({id:d.name.split('/').pop(),n:d.fields.n.stringValue,t:d.fields.t.stringValue,s:+d.fields.s.integerValue,soft:d.fields.soft.booleanValue,at:Date.parse(d.createTime)});
const none=e=>{if(e.code===404)return null;throw e};
const remote={
  async etat(){const d=await call(`${doc}/fete/etat`).catch(none);return d&&{...fresh(),...JSON.parse(d.fields.data.stringValue),st:d.fields.st.stringValue}},
  async saveEtat(E){await call(`${doc}/fete/etat`,{...J('PATCH',{fields:{st:{stringValue:E.st},data:{stringValue:JSON.stringify(E)}}}),headers:await auth()})},
  async mine(){const d=await call(`${doc}/votes/${me}`).catch(none);return d&&toVote(d)},
  async put(v){await call(`${doc}/votes/${v.id}`,{...J('PATCH',{fields:{n:{stringValue:v.n},t:{stringValue:v.t},s:{integerValue:String(v.s)},soft:{booleanValue:!!v.soft}}}),headers:v.id===me?{}:await auth()})},
  async del(id){await call(`${doc}/votes/${id}`,{method:'DELETE',headers:await auth()})},
  async list(){const out=[];let p='';do{const r=await call(`${doc}/votes?pageSize=300${p&&'&pageToken='+encodeURIComponent(p)}`,{headers:await auth()});out.push(...(r.documents||[]).map(toVote));p=r.nextPageToken||''}while(p);return out},
  async login(pw){const r=await call(`${ID}/v1/accounts:signInWithPassword`,J('POST',{email:ORGA,password:pw,returnSecureToken:true}));tok=r.idToken;exp=Date.now()+(r.expiresIn-120)*1e3;ref=r.refreshToken;ls.set('culsec-orga',ref)},
  logged:()=>!!ref};
const db=demo?local:remote;

/* ---- état de la page ---- */
let E,votes=[],mine=null,ready=false,err='',edit=false,busy=false,undoFn=null,timer;
let V={t:null,n:'',s:2,soft:false,act:'',vn:'',vt:'F',vs:'2',giver:null,g:{},sort:'given'};
const tabs=[['orga','Votes'],['olympiade','Olympiade'],['joueurs','Joueurs']];
const tab=()=>{const h=location.hash.slice(1);return tabs.some(t=>t[0]===h)?h:'pari'};
const pl=id=>votes.find(v=>v.id===id), res=v=>E.st!=='done'?null:E.win==='X'?'nul':E.win===v.t?'win':'lose';
const given=id=>sum(E.gifts.filter(g=>g.from===id),g=>g.n), left=v=>res(v)==='win'?v.s-given(v.id):0;
const drinks=v=>[...(res(v)==='lose'?[{k:'v'+v.id,n:v.s,why:'Pari perdu'}]:[]),...E.gifts.filter(g=>g.to===v.id).map(g=>({k:g.id,n:g.n,why:`Offert par ${pl(g.from)?.n||'un gagnant'}`}))].map(d=>({...d,done:E.drunk.includes(d.k)}));
const stats=v=>{const d=drinks(v);return{given:given(v.id),drunk:sum(d.filter(x=>x.done),x=>x.n),todo:sum(d.filter(x=>!x.done),x=>x.n)}};
const score=t=>E.acts.filter(a=>a.win===t).length;

/* ---- dessins ---- */
const sex=(t,c='')=>`<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${t==='F'?'<circle cx="12" cy="8" r="5.5"/><path d="M12 13.5V22M8.3 18h7.4"/>':'<circle cx="9.5" cy="14.5" r="5.5"/><path d="M13.5 10.5 20.5 3.5M14.5 3.5h6v6"/>'}</svg>`;
const glass=(full,w='')=>`<svg class="glass ${full?'full':''}" ${w} viewBox="0 0 24 34" aria-hidden="true"><path class="liq" d="M4.4 10h15.2l-1.5 17.5H5.9z" fill="currentColor"/><path d="M2.5 2h19l-2.6 30H5.1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
const av=v=>`<span class="av" style="background:var(--${v.t==='F'?'f':'g'})" aria-hidden="true">${esc([...v.n][0].toUpperCase())}</span>`;
const soft=v=>v.soft?' <span class="tag">sans alcool</span>':'';
const ico={orga:'<path d="M4 7h16v4a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v11"/>',olympiade:'<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3 5m10-5h3c0 3-1 5-3 5M12 14v4m-4 2h8"/>',joueurs:'<path d="M6 4h12l-2 16H8zM6.7 10h10.6"/>'};
const hero=sub=>`<div class="hero">${sex('F','s1')}${sex('G','s2')}<div class="w"><p>Filles</p><p>Garçons</p><strong>${score('F')}</strong><strong>${score('G')}</strong><small>${sub}</small></div></div>`;
const phase=()=>E.st==='open'?'Paris ouverts':E.st==='live'?'Olympiade en cours':E.win==='X'?'Égalité':'Victoire des '+T[E.win];
const says=(t,s)=>`Si les ${T[t]} gagnent l'olympiade, tu distribues ${sh(s)}. Sinon, tu ${s>1?'les':'le'} bois.`;
const glasses=()=>`<div class="gl" role="group" aria-label="Nombre de shots">${[...Array(MAX)].map((_,i)=>`<button type="button" id="s${i+1}" data-do="shots" data-n="${i+1}" aria-label="${sh(i+1)}" aria-pressed="${V.s===i+1}">${glass(i<V.s)}</button>`).join('')}</div>`;

const views={
pari(){
  if(!E)return `<div class="empty"><h2>Les paris ne sont pas encore ouverts</h2><p>Reviens un peu plus tard.</p></div>`;
  if(mine&&(!edit||E.st!=='open')){const r=res(mine),dr=r?drinks(mine):[],gift=sum(dr.filter(d=>!d.k.startsWith('v')),d=>d.n);
    const m=r==='win'?`Gagné ! Tu distribues ${sh(mine.s)}.`:r==='lose'?`Perdu ! Tu bois ${sh(mine.s)}.`:r==='nul'?'Égalité, personne ne boit.':says(mine.t,mine.s);
    return `<article class="tick ${mine.t}"><div class="hd">${sex(mine.t)}<div><p>${esc(mine.n)} parie sur les</p><h2>${T[mine.t]}</h2></div></div><div class="ft"><div class="gs">${glass(true).repeat(mine.s)}</div><p>${m}${gift?` On t'a offert ${sh(gift)} en plus.`:''}${mine.soft?' Version sans alcool.':''}</p></div></article>${E.st==='open'?`<p style="text-align:center;margin-top:18px">Ton pari est enregistré. Tu peux le changer jusqu'au début de l'olympiade.</p><p style="text-align:center"><button class="link" data-do="edit">Modifier mon pari</button></p>`:''}`}
  if(E.st!=='open')return `<div class="empty"><h2>Les paris sont fermés</h2><p>L'olympiade a commencé, il n'est plus possible de parier.</p></div>`;
  return `<form class="bet ${V.t||''}" data-do="vote"><label class="f" for="fn">Ton prénom<input type="text" id="fn" data-v="n" maxlength="24" autocomplete="given-name" value="${esc(V.n)}"></label><div><b>Combien de shots tu mises&nbsp;?</b>${glasses()}<p class="mut" id="say">${V.t?says(V.t,V.s):'Tu les distribues si ton équipe gagne, tu les bois si elle perd.'}</p></div><label class="chk"><input type="checkbox" id="fs" data-v="soft" ${V.soft?'checked':''}>Je joue sans alcool</label><button class="btn big" id="go" ${busy?'disabled':''}>${golabel()}</button>${mine?'<button type="button" class="link" data-do="noedit">Garder mon ancien pari</button>':''}</form>`},
login(){return `<div class="empty" style="max-width:480px;margin:auto"><h2>Espace organisateur</h2><form data-do="login" style="width:100%;margin:0"><input type="password" id="pw" aria-label="Mot de passe" placeholder="Mot de passe" autocomplete="current-password"><button class="btn">Entrer</button></form></div>`},
orga(){
  const B=t=>votes.filter(v=>v.t===t),url=location.href.split('#')[0],dup=v=>votes.some(x=>x.id!==v.id&&x.n.trim().toLowerCase()===v.n.trim().toLowerCase());
  const when=t=>new Date(t).toLocaleString('fr-FR',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  return `<div class="top" style="margin-bottom:18px"><h1>${votes.length} vote${votes.length>1?'s':''} reçu${votes.length>1?'s':''}</h1><span class="st ${E.st}">${phase()}</span></div>
  ${E.st==='open'?`<div class="share"><b>Lien à envoyer aux invités</b><code>${demo?'Le lien apparaîtra ici une fois l\'application en ligne.':esc(url)}</code>${demo?'':'<div class="row"><button class="btn" data-do="copy">Copier le message d\'invitation</button></div>'}</div>`:''}
  <div class="kpi">${['F','G'].map(t=>`<div class="${t}"><strong>${B(t).length}</strong><p>${B(t).length>1?'parient':'parie'} sur les ${T[t]}</p><p>${sh(sum(B(t),v=>v.s))} en jeu</p></div>`).join('')}</div>
  <section class="sec"><h2>Suivi des votes</h2>${votes.length?`<ul class="list">${[...votes].sort((a,b)=>b.at-a.at).map(v=>`<li>${av(v)}<span class="x"><b>${esc(v.n)}</b>${soft(v)}${dup(v)?' <span class="tag" style="background:var(--f);color:#fff">prénom en double</span>':''}<small>${sh(v.s)} sur les ${T[v.t]}, ${when(v.at)}</small></span><button class="link" id="rm${v.id}" data-do="delvote" data-id="${v.id}" aria-label="Supprimer le vote de ${esc(v.n)}">Supprimer</button></li>`).join('')}</ul>`:'<p class="mut">Aucun vote pour l\'instant. Envoie le lien aux invités.</p>'}</section>
  ${E.st==='done'?'':`<section class="sec"><h2>Ajouter un vote à la main</h2><form class="addv" data-do="addvote"><input type="text" id="vn" data-v="vn" maxlength="24" placeholder="Prénom" aria-label="Prénom" autocomplete="off" value="${esc(V.vn)}"><select id="vt" data-v="vt" aria-label="Équipe">${['F','G'].map(t=>`<option value="${t}" ${V.vt===t?'selected':''}>${T[t]}</option>`).join('')}</select><select id="vs" data-v="vs" aria-label="Shots">${[1,2,3,4,5].map(n=>`<option value="${n}" ${+V.vs===n?'selected':''}>${sh(n)}</option>`).join('')}</select><button class="btn">Ajouter</button></form></section>`}
  ${demo?'<p class="mut" style="margin-top:28px">Les votes affichés sont des exemples. <button class="link" data-do="reset">Vider les exemples</button></p>':''}`},
olympiade(){
  const W=score('F')-score('G'),lead=W>0?'F':W<0?'G':'X',btn=(t,l)=>`<button class="btn ${t==='X'?'alt':t}" id="end${t}" data-do="end" data-t="${t}">${l}</button>`;
  const end=E.st==='open'?`<h2>Prêt à commencer&nbsp;?</h2><p>En fermant les paris, plus personne ne peut voter ni changer son pari.</p><div class="row"><button class="btn" id="cl" data-do="close">Fermer les paris et commencer</button></div>`:E.st==='live'?`<h2>Qui remporte l'olympiade&nbsp;?</h2><p>${score('F')+score('G')?lead==='X'?'Égalité au score pour le moment.':`Les ${T[lead]} mènent ${Math.max(score('F'),score('G'))} à ${Math.min(score('F'),score('G'))}.`:'Aucune épreuve jouée pour le moment.'}</p><div class="row">${btn('F','Filles')}${btn('G','Garçons')}${btn('X','Égalité')}<button class="link" data-do="reopen">Rouvrir les paris</button></div>`:`<h2>${phase()}</h2><p>${E.win==='X'?'Personne ne boit.':'Les gagnants distribuent leurs shots dans l\'onglet Joueurs.'}</p><div class="row"><a class="btn" style="text-decoration:none" href="#joueurs">Voir les joueurs</a><button class="link" data-do="unend">Corriger le résultat</button></div>`;
  return `<h2>Épreuves</h2><p class="mut" style="margin:4px 0 12px">Touche l'équipe gagnante de chaque épreuve, le score suit.</p><form data-do="addact" style="max-width:560px"><input type="text" id="fact" data-v="act" maxlength="40" placeholder="Nom de l'épreuve" aria-label="Nom de l'épreuve" value="${esc(V.act)}" autocomplete="off"><button class="btn">Ajouter</button></form>
  <div class="grid" style="margin-top:16px">${E.acts.map(a=>`<article class="card"><div class="top"><h3>${esc(a.n)}</h3><button class="link" data-do="delact" data-a="${a.id}" aria-label="Supprimer ${esc(a.n)}">Supprimer</button></div><div class="duo">${['F','G'].map(t=>`<button id="w${a.id}${t}" class="team ${t} ${a.win===t?'on':a.win?'off':''}" data-do="actwin" data-a="${a.id}" data-t="${t}" aria-pressed="${a.win===t}">${sex(t)}${T[t]}</button>`).join('')}</div></article>`).join('')}</div><div class="end">${end}</div>`},
joueurs(){
  if(!votes.length)return `<div class="empty"><h2>Pas encore de joueurs</h2><p>Ils apparaîtront ici dès leur premier vote.</p></div>`;
  const R=votes.map(v=>({v,...stats(v)})),top=(k,h,bg)=>{const m=Math.max(...R.map(r=>r[k])),l=R.filter(r=>r[k]===m);return `<div style="--bgk:${bg}"><p>${h}</p><h2>${m?l.length>2?l.length+' ex æquo':l.map(r=>esc(r.v.n)).join(' et '):'Personne encore'}</h2><strong>${m}</strong></div>`};
  R.sort((a,b)=>b[V.sort]-a[V.sort]||a.v.n.localeCompare(b.v.n));
  const th=(k,l)=>`<th ${V.sort===k?'aria-sort="descending"':''}><button id="so-${k}" data-do="sort" data-k="${k}">${l}</button></th>`;
  const W=votes.filter(v=>left(v)>0),me_=W.find(v=>v.id===V.giver)||W[0],q=votes.flatMap(v=>drinks(v).filter(d=>!d.done).map(d=>({...d,v})));
  let give='';if(me_){const g=V.g,used=sum(Object.values(g),n=>n),l=left(me_);
    give=`<section class="sec"><h2>À distribuer</h2><div class="chips">${W.map(v=>`<button class="${v.t}" id="gv${v.id}" data-do="giver" data-id="${v.id}" aria-pressed="${v===me_}">${esc(v.n)} (${left(v)})</button>`).join('')}</div><article class="card ${me_.t}"><div class="top"><h3>${esc(me_.n)} donne</h3><span class="mut">${l-used} sur ${l} à placer</span></div><ul class="list">${votes.filter(x=>x!==me_).map(x=>{const n=g[x.id]||0;return `<li>${av(x)}<span class="x">${esc(x.n)}${soft(x)}</span><span class="step"><button id="m${x.id}" data-do="give" data-id="${x.id}" data-n="-1" ${n?'':'disabled'} aria-label="Un de moins pour ${esc(x.n)}">−</button><output>${n}</output><button id="q${x.id}" data-do="give" data-id="${x.id}" data-n="1" ${used<l?'':'disabled'} aria-label="Un de plus pour ${esc(x.n)}">+</button></span></li>`}).join('')}</ul><button id="send" class="btn wide" data-do="send" data-id="${me_.id}" ${used?'':'disabled'}>${used?'Donner '+sh(used):'Choisis qui boit'}</button></article></section>`}
  const todo=E.st==='done'&&E.win!=='X'?`<div class="org" style="margin-bottom:36px"><div>${give||'<section class="sec"><h2>À distribuer</h2><p class="mut">Tous les shots ont été donnés.</p></section>'}</div><section><h2>À boire</h2>${q.length?`<ul class="list">${q.map(d=>`<li><span class="num">${d.n}</span><span class="x"><b>${esc(d.v.n)}</b>${soft(d.v)}<small>${esc(d.why)}</small></span><button class="btn sm" id="dr${d.k}" data-do="drunk" data-k="${d.k}">C'est bu</button></li>`).join('')}</ul>`:'<p class="mut">Tout le monde est à jour.</p>'}</section></div>`:'';
  return `<h1>Les joueurs</h1><div class="duel">${top('given','A donné le plus de shots','var(--f)')}${top('drunk','A bu le plus de shots','var(--g)')}</div>${todo}
  <table><thead><tr><th><span style="padding-left:0">Joueur</span></th>${th('given','Donnés')}${th('drunk','Bus')}${th('todo','À boire')}</tr></thead><tbody>${R.map(r=>`<tr><td><div class="p">${av(r.v)}<span>${esc(r.v.n)}${soft(r.v)}<small>${sh(r.v.s)} sur les ${T[r.v.t]}</small></span></div></td>${['given','drunk','todo'].map(k=>`<td class="${r[k]?'':'z'}">${r[k]}</td>`).join('')}</tr>`).join('')}</tbody></table>`}
};
const golabel=()=>!V.t?'Choisis une équipe':!V.n.trim()?'Entre ton prénom':`Parier ${sh(V.s)} sur les ${T[V.t]}`;

function render(){
  const f=document.activeElement?.id,c=tab(),host=c!=='pari';
  document.body.className=host&&ready&&db.logged()?'':'guest';
  $('demo').hidden=!demo;$('dtxt').textContent='Aperçu, pas encore en ligne';$('dg').toggleAttribute('aria-current',!host);$('do').toggleAttribute('aria-current',host);
  const inn=host&&db.logged()&&E;
  $('nav').innerHTML=inn?tabs.map(([k,l])=>`<a id="n-${k}" href="#${k}" ${k===c?'aria-current="page"':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ico[k]}</svg>${l}</a>`).join(''):'';
  $('nav').hidden=!inn;
  if(host&&!db.logged()){$('hero').innerHTML='';$('view').innerHTML=views.login();return}
  if(!ready){$('hero').innerHTML='';$('view').innerHTML=err?`<div class="empty"><h2>Connexion impossible</h2><p>${err}</p><button class="btn" data-do="retry">Réessayer</button></div>`:'<p class="mut">Chargement…</p>';return}
  const pick=c==='pari'&&E?.st==='open'&&(!mine||edit);
  if(pick){ // garde les deux moitiés en place pour que l'agrandissement s'anime
    if(!$('vs'))$('hero').innerHTML=`<div class="ask w"><p class="fete">${TITRE}</p><h1>Qui va gagner l'olympiade&nbsp;?</h1><p class="mut">Un seul pari pour toute la soirée.</p></div><div class="vs" id="vs">${['F','G'].map(t=>`<button class="${t}" id="v${t}" data-do="team" data-t="${t}">${sex(t)}<span>${T[t]}</span></button>`).join('')}</div>`;
    $('vs').classList.toggle('sel',!!V.t);for(const t of ['F','G'])$('v'+t).setAttribute('aria-pressed',V.t===t)}
  else $('hero').innerHTML=E&&(c==='olympiade'||(c==='pari'&&E.st!=='open'))?hero(phase()):'';
  $('view').innerHTML=views[c]();
  if(f)$(f)?.focus({preventScroll:true})}
function toast(msg,u){undoFn=u||null;$('toast').firstChild.textContent=msg;$('toast').lastChild.hidden=!u;$('toast').classList.remove('hid');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.add('hid'),6000)}
const oops=e=>{toast(e.code===403?'Refusé : les paris sont fermés ou la session a expiré':'Pas enregistré, vérifie la connexion');load()};

let turn=0;
async function load(){
  const my=++turn,c=tab();
  try{
    if(c!=='pari'&&!db.logged())return render();
    let e=await db.etat(),vs=votes,m=mine;
    if(c==='pari')m=await db.mine();
    else{if(!e){e=fresh();await db.saveEtat(e)}vs=await db.list()}
    if(my!==turn||busy)return;
    const same=ready&&JSON.stringify([E,votes,mine])===JSON.stringify([e,vs,m]);
    E=e;votes=vs;mine=m;ready=true;err='';if(!same)render()
  }catch(x){if(my!==turn)return;console.warn(x);if(!ready){err='Vérifie ta connexion internet.';render()}else if(!db.logged())render()}}
/* modification par l'organisateur : affichée tout de suite, annulable */
async function change(msg,fn){const old=copy(E);fn();await push(msg,old)}
async function push(msg,old){busy=true;turn++;render();try{await db.saveEtat(E);busy=false;if(msg)toast(msg,old&&(()=>{E=old;V.g={};push('')}))}catch(e){busy=false;if(old)E=old;render();oops(e)}}
async function voteOp(fn,ok){busy=true;turn++;try{await fn();busy=false;ok?.();await load()}catch(e){busy=false;oops(e)}render()}

const Do={
undo(){const f=undoFn;undoFn=null;$('toast').classList.add('hid');f?.()},retry(){err='';render();load()},
team({t}){V.t=t;render()},
shots({n}){V.s=+n;document.querySelectorAll('.gl button').forEach((b,i)=>{b.setAttribute('aria-pressed',i+1===V.s);b.firstChild.classList.toggle('full',i<V.s)});if(V.t)$('say').textContent=says(V.t,V.s);$('go').textContent=golabel()},
edit(){edit=true;V={...V,t:mine.t,n:mine.n,s:mine.s,soft:mine.soft};render();scrollTo(0,0)},noedit(){edit=false;render()},
vote(){if(busy)return;if(!V.t){$('vs').scrollIntoView({block:'center',behavior:'smooth'});return toast('Choisis Filles ou Garçons')}if(!V.n.trim())return $('fn').focus();
  voteOp(()=>db.put({id:me,n:V.n.trim(),t:V.t,s:V.s,soft:V.soft}),()=>{edit=false;scrollTo(0,0)});if(busy){$('go').disabled=true;$('go').textContent='Envoi…'}},
async login(){const p=$('pw').value;try{await db.login(p);await load();render()}catch(e){toast(e.code===400?'Mot de passe incorrect':'Connexion impossible, réessaie')}},
copy(){const m=`${TITRE} : olympiade Filles contre Garçons ! Parie tes shots sur l'équipe gagnante avant la soirée : ${location.href.split('#')[0]}`;navigator.clipboard.writeText(m).then(()=>toast('Message copié'),()=>toast('Copie impossible, sélectionne le lien'))},
delvote({id}){const v=pl(id);voteOp(()=>db.del(id),()=>toast(`Vote de ${v.n} supprimé`,()=>voteOp(()=>db.put(v))))},
addvote(){const n=V.vn.trim();if(!n)return $('vn').focus();const v={id:rnd(24),n,t:V.vt,s:+V.vs,soft:false};voteOp(()=>db.put(v),()=>{V.vn='';toast(`Vote de ${n} ajouté`)})},
reset(){L={E:fresh(),votes:[]};keep();mine=null;toast('Exemples effacés');load()},
addact(){const n=V.act.trim();if(!n)return $('fact').focus();V.act='';change('',()=>E.acts.push({id:rnd(8),n,win:null}))},
delact({a}){change('Épreuve supprimée',()=>E.acts=E.acts.filter(x=>x.id!==a))},
actwin({a,t}){change('',()=>{const x=E.acts.find(x=>x.id===a);x.win=x.win===t?null:t})},
close(){change('Paris fermés, bonne olympiade !',()=>E.st='live')},reopen(){change('Paris rouverts',()=>E.st='open')},
end({t}){V.g={};change(t==='X'?'Égalité, personne ne boit':`Les ${T[t]} remportent l'olympiade !`,()=>{E.st='done';E.win=t})},
unend(){V.g={};change('Résultat annulé, shots distribués effacés',()=>{E.st='live';E.win=null;E.gifts=[];E.drunk=[]})},
giver({id}){V.giver=id;V.g={};render()},give({id,n}){V.g[id]=(V.g[id]||0)+ +n;render()},
send({id}){const g=V.g,n=sum(Object.values(g),x=>x),v=pl(id);if(!n||n>left(v))return;V.g={};change(`${v.n} donne ${sh(n)}`,()=>{for(const p in g)if(g[p])E.gifts.push({id:rnd(8),from:id,to:p,n:g[p]})})},
drunk({k}){change('Santé !',()=>E.drunk.push(k))},sort({k}){V.sort=k;render()}
};
$('logo').innerHTML=glass(true,'width="21"')+'Cul sec';
document.addEventListener('click',e=>{const b=e.target.closest('button[data-do]');if(b)Do[b.dataset.do](b.dataset)});
document.addEventListener('submit',e=>{e.preventDefault();Do[e.target.dataset.do]()});
document.addEventListener('input',e=>{const k=e.target.dataset.v;if(!k)return;V[k]=e.target.type==='checkbox'?e.target.checked:e.target.value;if(k==='n')$('go').textContent=golabel()});
addEventListener('hashchange',()=>{ready=demo&&ready;render();load();scrollTo(0,0)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
if(!demo)setInterval(()=>{if(!document.hidden&&!busy)load()},30000);
const hot=window.claude?.hot;hot?.snapshot?.(()=>({V,edit}));hot?.ready?.(d=>{if(d?.V){V=d.V;edit=d.edit;render()}});
render();load();
}
