// Fiabilite des axes du Style de jeu (2026-12-05). Usage : node tools/mesure_fiabilite_style.js <dossier contenant clubs.json> donnees/football-data
// clubs.json = export classements_foot (Supabase REST, cle anon) : team_id, championnat, matchs_joues, buts_pour, buts_contre,
// tirs_cadres, dribbles_reussis, tacles_reussis, duels_gagnes, possession_en_pourcentage, updated_at.
// A) plancher de Poisson (borne HAUTE de la fiabilite) ; B) moities de saison pair / impair sur football-data.
// A) Fiabilité par plancher de Poisson sur les 192 équipes actuelles (Supabase)
const fs=require('fs'), path=require('path');
const SP=process.argv[2], FD=process.argv[3];
const d=require(SP+'/clubs.json').filter(t=>Date.now()-new Date(t.updated_at)<5*864e5 && t.matchs_joues>=5);
const by={}; d.forEach(t=>(by[t.championnat]??=[]).push(t));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length, vr=a=>{const m=mean(a);return mean(a.map(x=>(x-m)**2))};
function fit(x,y){const mx=mean(x),my=mean(y);let b=0,q=0;x.forEach((v,i)=>{b+=(v-mx)*(y[i]-my);q+=(v-mx)**2});b/=q;return{a:my-b*mx,b}}
const axes={
 'Buts pour /m':t=>[t.buts_pour/t.matchs_joues,(t.buts_pour/t.matchs_joues)/t.matchs_joues],
 'Buts contre /m':t=>[t.buts_contre/t.matchs_joues,(t.buts_contre/t.matchs_joues)/t.matchs_joues],
 'Tirs cadrés /m':t=>[+t.tirs_cadres,t.tirs_cadres/t.matchs_joues],
 'Dribbles /m':t=>[+t.dribbles_reussis,t.dribbles_reussis/t.matchs_joues],
 'Tacles /m':t=>[+t.tacles_reussis,t.tacles_reussis/t.matchs_joues],
 'Duels /m':t=>[+t.duels_gagnes,t.duels_gagnes/t.matchs_joues],
};
const out={};
for(const [lg,ts] of Object.entries(by)){
  for(const [k,f] of Object.entries(axes)){
    const v=ts.map(f).filter(p=>p.every(Number.isFinite)); if(v.length<8) continue;
    const V=vr(v.map(p=>p[0])), N=mean(v.map(p=>p[1]));
    (out[k]??=[]).push({V,N,m:mean(v.map(p=>p[0]))});
  }
  // Physique = résidu duels ~ possession ; bruit ≈ même plancher que les duels
  const p=ts.filter(t=>Number.isFinite(+t.duels_gagnes)&&Number.isFinite(+t.possession_en_pourcentage));
  if(p.length>=8){const f=fit(p.map(t=>+t.possession_en_pourcentage),p.map(t=>+t.duels_gagnes));
    const r=p.map(t=>t.duels_gagnes-(f.a+f.b*t.possession_en_pourcentage));
    (out['Physique (résidu duels)']??=[]).push({V:vr(r),N:mean(p.map(t=>t.duels_gagnes/t.matchs_joues)),m:0});}
}
console.log('A) Plancher de Poisson, 192 équipes au', d[0].updated_at.slice(0,10), '— J moyen', mean(d.map(t=>t.matchs_joues)).toFixed(1));
for(const [k,a] of Object.entries(out)){const V=mean(a.map(x=>x.V)),N=mean(a.map(x=>x.N));
 console.log(k.padEnd(26),'SD obs',Math.sqrt(V).toFixed(3),' bruit',Math.sqrt(N).toFixed(3),' fiabilité',((1-N/V)*100).toFixed(0)+' %  (ligues: '+a.map(x=>Math.round((1-x.N/x.V)*100)).join(' ')+')');}

// B) Split-half pair/impair sur football-data, 13 premiers matchs de chaque équipe, corrélation intra-championnat-saison
function csv(f){const L=fs.readFileSync(f,'latin1').split(/\r?\n/).filter(Boolean);const h=L[0].split(',');return L.slice(1).map(l=>{const c=l.split(',');const o={};h.forEach((k,i)=>o[k]=c[i]);return o})}
function pd(s){const [d,m,y]=s.split('/');return new Date((y.length==2?'20'+y:y)+'-'+m+'-'+d)}
const corr=(x,y)=>{const mx=mean(x),my=mean(y);let a=0,b=0,c=0;x.forEach((v,i)=>{a+=(v-mx)*(y[i]-my);b+=(v-mx)**2;c+=(y[i]-my)**2});return a/Math.sqrt(b*c)};
const R={};
const push=(k,r,n)=>(R[k]??=[]).push({z:Math.atanh(r),n});
for(const s of fs.readdirSync(FD).filter(x=>/^\d{4}$/.test(x)&&x>='1415'&&x<='2526')){
 for(const f of fs.readdirSync(path.join(FD,s)).filter(x=>x.endsWith('.csv'))){
  const M=csv(path.join(FD,s,f)).filter(m=>m.HomeTeam&&m.FTHG!==''&&m.Date).sort((a,b)=>pd(a.Date)-pd(b.Date));
  const T={};
  for(const m of M){const gh=+m.FTHG,ga=+m.FTAG,sh=m.HST===''?NaN:+m.HST,sa=m.AST===''?NaN:+m.AST;
   const ph=gh>ga?3:gh==ga?1:0,pa=gh<ga?3:gh==ga?1:0;
   (T[m.HomeTeam]??=[]).push({gf:gh,ga:ga,st:sh,pts:ph});(T[m.AwayTeam]??=[]).push({gf:ga,ga:gh,st:sa,pts:pa});}
  const teams=Object.values(T).filter(a=>a.length>=18); if(teams.length<12) continue;
  const half=(a,k,par)=>mean(a.slice(0,13).filter((_,i)=>i%2==par).map(x=>x[k]));
  for(const k of ['gf','ga','st']){const ok=teams.filter(a=>a.slice(0,13).every(x=>Number.isFinite(x[k]))); if(ok.length<12)continue;
   push(k,corr(ok.map(a=>half(a,k,0)),ok.map(a=>half(a,k,1))),ok.length);}
  // Forme : pts sur les matchs 9-13 vs 14-18 ; et pts/m sur 1-13 vs 14-18 (le niveau de saison prédit-il mieux ?)
  const sum=(a,i,j,k)=>a.slice(i,j).reduce((s,x)=>s+x[k],0);
  push('forme5->5',corr(teams.map(a=>sum(a,8,13,'pts')),teams.map(a=>sum(a,13,18,'pts'))),teams.length);
  push('saison13->5',corr(teams.map(a=>sum(a,0,13,'pts')),teams.map(a=>sum(a,13,18,'pts'))),teams.length);
  push('saison8->5 (sans les 5 derniers)',corr(teams.map(a=>sum(a,0,8,'pts')),teams.map(a=>sum(a,13,18,'pts'))),teams.length);
  push('pts split pair/impair 13',corr(teams.map(a=>half(a,'pts',0)),teams.map(a=>half(a,'pts',1))),teams.length);
 }}
console.log('\nB) football-data 2014/15 -> 2025/26, corrélation intra championnat-saison (Fisher, pondérée)');
for(const [k,a] of Object.entries(R)){const W=a.reduce((s,x)=>s+x.n-3,0),z=a.reduce((s,x)=>s+x.z*(x.n-3),0)/W,se=1/Math.sqrt(W);
 const r=Math.tanh(z),lo=Math.tanh(z-1.96*se),hi=Math.tanh(z+1.96*se);
 const sb=k.length<3?'  -> fiabilité sur 13 matchs (Spearman-Brown) '+(2*r/(1+r)*100).toFixed(0)+' %':'';
 console.log(k.padEnd(34),'r',r.toFixed(3),'['+lo.toFixed(3)+' ; '+hi.toFixed(3)+']',a.length,'champ.-saisons'+sb);}
