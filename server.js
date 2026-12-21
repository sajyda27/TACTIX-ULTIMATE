import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app=express(), here=path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({limit:'1mb'}));
app.use(express.static(path.join(here,'public')));
const API='https://v3.football.api-sports.io';

async function apiFootball(url){
  if(!process.env.API_FOOTBALL_KEY) throw Object.assign(new Error('API_FOOTBALL_KEY تنظیم نشده است. فایل .env را بسازید.'),{status:503});
  const r=await fetch(API+url,{headers:{'x-apisports-key':process.env.API_FOOTBALL_KEY}});
  const data=await r.json().catch(()=>({}));
  if(!r.ok) throw Object.assign(new Error(data?.errors?.token || data?.message || `API-Football HTTP ${r.status}`),{status:r.status});
  return data;
}
async function fotmobPartner(q){
  const base=process.env.FOTMOB_PROVIDER_URL, token=process.env.FOTMOB_PROVIDER_TOKEN;
  if(!base) return {available:false,source:'FotMob partner',message:'اتصال FotMob فعال نیست؛ FotMob API عمومی رسمی ندارد. برای اتصال واقعی، endpoint یک ارائه‌دهنده مجاز را در FOTMOB_PROVIDER_URL قرار دهید.'};
  const u=new URL(base); u.searchParams.set('q',q);
  const r=await fetch(u,{headers:token?{Authorization:`Bearer ${token}`}:{},signal:AbortSignal.timeout(12000)});
  if(!r.ok) throw Object.assign(new Error(`FotMob partner HTTP ${r.status}`),{status:r.status});
  return {available:true,source:'FotMob partner',data:await r.json()};
}
app.get('/api/health',(_,res)=>res.json({ok:true,providers:{apiFootball:!!process.env.API_FOOTBALL_KEY,fotmobPartner:!!process.env.FOTMOB_PROVIDER_URL}}));
app.get('/api/search',async(req,res)=>{
  const q=String(req.query.q||'').trim(), provider=String(req.query.provider||'both');
  if(q.length<2) return res.status(400).json({error:'عبارت جست‌وجو باید حداقل ۲ نویسه باشد.'});
  try{
    const out={query:q,results:[],sources:[]};
    if(provider==='api'||provider==='both'){
      try{
        const d=await apiFootball(`/players?search=${encodeURIComponent(q)}&season=${new Date().getFullYear()}`);
        out.sources.push({name:'API-Football',available:true});
        out.results.push(...(d.response||[]).map(x=>({source:'API-Football',id:x.player?.id,name:x.player?.name,age:x.player?.age,nationality:x.player?.nationality,photo:x.player?.photo,position:x.statistics?.[0]?.games?.position,team:x.statistics?.[0]?.team?.name,league:x.statistics?.[0]?.league?.name,statistics:x.statistics?.[0]||{}})));
      }catch(e){out.sources.push({name:'API-Football',available:false,error:e.message});}
    }
    if(provider==='fotmob'||provider==='both'){
      try{
        const f=await fotmobPartner(q); out.sources.push({name:'FotMob partner',available:f.available,message:f.message});
        if(f.data){const rows=Array.isArray(f.data)?f.data:(f.data.results||f.data.players||[]);out.results.push(...rows.map(p=>({source:'FotMob partner',...p})));}
      }catch(e){out.sources.push({name:'FotMob partner',available:false,error:e.message});}
    }
    res.json(out);
  }catch(e){res.status(e.status||500).json({error:e.message});}
});
app.get('/api/player/:id',async(req,res)=>{
  try{const d=await apiFootball(`/players?id=${encodeURIComponent(req.params.id)}&season=${new Date().getFullYear()}`);res.json(d.response?.[0]||null);}
  catch(e){res.status(e.status||500).json({error:e.message});}
});
app.listen(process.env.PORT||3000,()=>console.log(`TACTIX ULTIMATE: http://localhost:${process.env.PORT||3000}`));
