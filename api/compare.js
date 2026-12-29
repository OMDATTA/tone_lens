export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).end();
  const text=req.body?.text;
  if(typeof text!=='string'||!text.trim()||text.length>1200)return res.status(400).end();
  const url=process.env.TONELENS_API?.trim().replace(/\/$/,'');
  if(!/^https:\/\/[a-z0-9-]+\.hf\.space$/i.test(url||''))return res.status(503).json({error:'Configure TONELENS_API'});
  try{
    const headers={'Content-Type':'application/json'};
    if(process.env.HF_TOKEN)headers.Authorization='Bearer '+process.env.HF_TOKEN;
    const r=await fetch(url+'/predict',{method:'POST',headers,body:JSON.stringify({text}),redirect:'error',signal:AbortSignal.timeout(25000)});
    if(!r.ok)return res.status(502).end();
    return res.status(200).json(await r.json());
  }catch{return res.status(502).end()}
}
