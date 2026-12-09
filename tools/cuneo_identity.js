// Proves the Cuneo drives exactly as in version 29 (its three physics files, by their blob ids: a commit id changes
// whenever history is rewritten, a file's content id never does): same scripted 14 s drive on four surfaces,
// positions, heading, speed, rpm and gear compared to 9 decimals. node tools/cuneo_identity.js
const fs=require('fs'), cp=require('child_process'), os=require('os'), path=require('path');
const BASE=fs.mkdtempSync(path.join(os.tmpdir(),'qg-v29-'));
const V29={'a_core.js':'31b7268113c23f20a00e29c829305aafb0a5c3f3','d_car.js':'35ee8ce341296b602efc06615e6ec2169cbbb3b9','d3_cars.js':'41efaa2be1fe486cb5eae2dcabed3f55b4267b1d'};
for (const f in V29) fs.writeFileSync(path.join(BASE,f), cp.execSync('git cat-file blob '+V29[f],{cwd:path.join(__dirname,'..')}));
const stub=()=>new Proxy(function(){},{get:(t,k)=>k==='prototype'?{}:stub(),construct:()=>stub(),apply:()=>stub()});global.THREE=stub();
function load(dir, files, extra){ const src=files.map(f=>fs.readFileSync(dir+'/'+f,'utf8')).join('\n'); return new Function(src+'\n'+extra+'\nreturn {Car,applyCarPhysics,SURF_IDX,CARP};')(); }
const P=path.join(__dirname,'..','src');
const old=load(BASE,['a_core.js','d_car.js','d3_cars.js'],'');
const neu=load(P,['a_core.js','a2_tune.js','d_car.js','d3_cars.js'],'TUNE.load({});');
function trace(api, surface){
  api.applyCarPhysics('cuneo'); const si=api.SURF_IDX.indexOf(surface);
  const st={half:1e6,surf:new Proxy({},{get:()=>si}),project:(x,z)=>({i:0,lat:0,s:z}),heightAt:()=>0,terrainAt:()=>0,biome:{off:{name:'off',mu:0.78,B:6.2,C:1.35,roll:150,loose:1}}};
  const W={colliders:{query:()=>[]},knHash:{query:()=>[]}}, EV={shift(){},land(){},impact(){},knock(){}};
  const c=new api.Car(); c.reset(0,0,0,0); const out=[];
  for(let k=0;k<120*14;k++){ const t=k/120;
    const inp={up:t<6||t>7.5, down:t>=6&&t<=7.5, left:t>2&&t<3.2, right:t>4&&t<4.6, hb:t>2.3&&t<2.6};
    c.step(1/120,inp,st,W,{weather:'clear'},EV); if(k%60===0) out.push([c.x,c.z,c.yaw,c.vx,c.vz,c.rpm,c.gear].map(v=>+v.toFixed(9)).join(','));
  }
  return out;
}
let diff=0; for(const s of ['gravel','tarmac','snow','mud']){ const a=trace(old,s), b=trace(neu,s); a.forEach((r,i)=>{ if(r!==b[i]) { diff++; if(diff<4) console.log(s,i,'\n old',r,'\n new',b[i]); } }); }
if (diff) process.exitCode = 1;
console.log(diff===0?'CUNEO IDENTICAL on all 4 surfaces (14 s scripted drive incl. handbrake drift, braking, gear changes)':'DIFFS '+diff);
