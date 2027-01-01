// Every unsafe design from the review. None may pass
require('./load.js'); let bad=0;const ok=(n,c,x='')=>{console.log(c?'ok  ':'FAIL',n,x);if(!c)bad++};
const G0={city:'San Francisco, CA',type:'multifamily',occ:400,roof:930,src:{grey:true},use:{toilet:true,laundry:true},bd:{...BL.fresh(),fl:20,L:42,W:22}},B0={...G0,src:{black:true,grey:true}},TX={...B0,city:'Austin, TX'};
const f=(g,t)=>g.nodes.find(n=>n.t===t),run=(i,k,ov,m)=>{const x=go(mk(i),k,ov,m);return x.pre.length?{v:'blocked',m:x.pre[0].msg,x}:{v:x.R.verdict,m:x.R.issues.map(q=>q.sev+' '+q.code+': '+q.msg.slice(0,130)).join(' || '),x}};
const no=(n,r,want=['fail'])=>ok(n,want.includes(r.v),r.v+' | '+r.m.slice(0,240));
const z0=Object.fromEntries(['black','grey'].flatMap(s=>['in','out'].flatMap(o=>[0,1,2,3].map(i=>[`lrt.${s}.${o}.${i}`,0]))));
const zero=g=>{for(const n of g.nodes)if(n.p&&n.p.lr)n.p.lr=[0,0,0,0]};
ok('greywater design passes',run(G0).v==='pass');ok('blackwater design passes',run(B0,'combined').v==='pass',run(B0,'combined').m);
no('no treatment credit and targets typed as 0, California',run(B0,'combined',z0,zero));no('the same in Texas',run(TX,'combined',z0,zero));
no('targets typed as 0, treatment kept',run(TX,'combined',z0),['unver']);no('the same in California',run(B0,'combined',z0),['unver']);
{const a=go(mk(B0),'combined').D,b=go(mk(TX),'combined').D;ok('the criteria are the same in every state',Object.keys(a).filter(k=>/^(lrt|lim|uvt|cl|safe)\./.test(k)).every(k=>a[k]===b[k]))}
for(const s in WRRules.STD.targets)for(const src of[{rain:true},{grey:true},{black:true},{black:true,grey:true}]){const i=mk({...TX,src,use:{toilet:true,irrigation:true},garden:500,std:s}),x=go(i,src.black?'combined':'separate');ok(`${s}, ${Object.keys(src).join('+')}: ready-made design meets the germ targets`,x.R&&x.R.path.length>0&&x.R.path.every(p=>p.ok)&&['pass','warn'].includes(x.R.verdict),x.R?x.R.verdict+' '+x.g.nodes.filter(n=>n.t==='uv').map(n=>n.p.set)+' '+x.R.issues.map(q=>q.msg.slice(0,140)).join('|'):JSON.stringify(x.pre).slice(0,200))}
no('chlorine with no membrane gets no bacteria credit',(()=>{const r=run(TX,'combined',{},g=>{const m=f(g,'mbr');m.t='biof';m.p.lr=[0,0,0,0];f(g,'uv').p.lr=[0,0,0,0]});ok('its bacteria credit is 0',r.x.R.path.every(p=>p.lr[3]===0));return r})());
{const a=run({...B0,use:{toilet:true,cooling:true}},'combined');ok('cooling is warned about, not refused',a.v==='warn'&&/cooling/i.test(a.m),a.v+' '+a.m.slice(0,200))}
{const a=run({...TX,src:{grey:true},kitchen:'grey'});ok('kitchen greywater elsewhere must meet the blackwater target',a.x.R.path.every(p=>p.tgt[0]===8.5)&&['pass','warn'].includes(a.v),a.v+a.m.slice(0,150))}
no('bioreactor credit typed up, disinfection credit 0',run(B0,'combined',{},g=>{for(const t of['uv','cl'])f(g,t).p.lr=[0,0,0,0];f(g,'mbr').p.lr=[6,6,6,6]}),['fail','unver']);
no('credits typed up on every unit',run(B0,'combined',{},g=>{for(const n of g.nodes)if(n.p&&n.p.lr)n.p.lr=[6,6,6,6]}),['unver']);
no('screen in place of the bioreactor with typed credits',run(B0,'combined',{},g=>{const m=f(g,'mbr');m.t='screen';m.p.lr=[6,6,6,6]}),['fail','unver']);
no('all parts removed',run(B0,'combined',{},g=>{g.eq=[]}));no('building details off',run({...B0,bd:{on:false}},'combined'),['unver','fail']);
no('100% of days over capacity allowed, bioreactor at a tenth',run(G0,'separate',{capmargin:100},g=>{f(g,'mbr').p.cap*=.1}));no('bioreactor at half size',run(G0,'separate',{},g=>{f(g,'mbr').p.cap*=.5}));
no('nobody in the building',run({...G0,occ:0}),['fail','blocked']);no('limits typed as 999 and a cartridge filter',run(G0,'separate',Object.fromEntries(['bod','tss','turb'].flatMap(k=>[['lim.'+k+'.avg',999],['lim.'+k+'.max',999]])),g=>{const m=f(g,'mbr');m.t='cart';m.p.lr=[1,2.5,2.5,0]}),['fail','unver']);
no('membrane passes 1 NTU',run(B0,'combined',{},g=>{f(g,'mbr').p.rem[2]=.99}));for(const eq of[true,false])for(const on of[true,false])no(`no ammonia removal (equations ${eq?'on':'off'}, ${on?'Realistic':'Basic'})`,run({...B0,rz:{on,f:{eq}}},'combined',{'mbr.nh':0,'mbr.rem.3':0}));
no('water too cold for chlorine',run(G0,'separate',{'temp.cold':4},g=>{Object.assign(f(g,'cl').p,E.preset('cl',10))}));ok('a ready-made design uses a stronger dose in cold water',(z=>z.v==='pass'&&f(z.x.g,'cl').p.set>10)(run(G0,'separate',{'temp.cold':4})));no('cloudy water stops all reuse',run(G0,'separate',{'uvt.clean':60}));
no('contact tank too small',run(G0,'separate',{},g=>{g.eq.find(c=>c.k==='ctank').p.vol=.4}));no('lowest UV clarity lowered to 40%',run(G0,'separate',{'uvt.min':40}),['unver']);
no('60,000 gal raw blackwater tank is warned about',run({...B0,src:{black:true}},'combined',{},g=>{const n=f(g,'raw');delete n.p.tk;n.p.vol=227}),['warn']);no('200,000 gal treated tank is warned about',run(G0,'separate',{},g=>{const n=f(g,'tt');delete n.p.tk;n.p.vol=757}),['warn']);
{const x=go(mk(B0),'combined');for(const k of P.SAFE){const c=x.g.eq.find(c=>c.k===k);if(!c){console.log('     not in this design:',k);continue}const g=E.clone(x.g);g.eq=g.eq.filter(q=>q.k!==k);const R=E.run(mk(B0),x.D,g);ok('fails without '+P.K[k].n,R.verdict==='fail',R.issues[0].msg.slice(0,110))}}
{const i=mk({...G0,rz:{on:true,f:{eq:true}}}),x=go(i),g=E.clone(x.g);f(g,'mbr').p.sb=true;const R=E.run(i,x.D,g);ok('a standby bioreactor has no down days',R.rz.downDays[f(g,'mbr').id]===0&&x.R.rz.downDays[f(x.g,'mbr').id]>0,x.R.rz.downDays[f(x.g,'mbr').id]+' days without');ok('and costs twice as much',Math.abs(E.capex(f(g,'mbr'),x.D)-2*E.capex(f(x.g,'mbr'),x.D))<1)}
console.log(bad?bad+' FAILED':'ALL PASS');process.exitCode=bad?1:0;
