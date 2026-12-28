// Served only after the admin Access assertion is verified.
export const desk = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Staging · Bale inspection</title>
<style>
body{background:#f6f4ee;color:#1b1a18;max-width:38rem;margin:6vh auto;padding:1rem;font:16px/1.5 system-ui}
h1{font:2.4rem Georgia}a{color:#1f3b2e}label{display:block;margin:1rem 0}
input,button{font:inherit;padding:.7rem;box-sizing:border-box;max-width:100%}
button{background:#1f3b2e;color:white;border:0;cursor:pointer}button:disabled{opacity:.6}
p{white-space:pre-line}section{border-top:1px solid;margin-top:2rem}
</style>
<a href="/admin/">Vendure orders</a>
<a href="/admin/markets">Markets</a><h1>Bale inspection</h1>
Staging only · Synthetic files and orders. No carrier will be contacted.
<form id="search"><label>Order code <input id="code" required></label><button>Look up order</button></form>
<p role="status" id="status"></p>
<section hidden id="details"><p id="summary"></p>
<form id="upload">
<p>Include every bale listed above. A new version replaces the previous approval. Buyers have 48 hours to respond.</p>
<label>Photo · JPEG up to 1 MiB <input required type="file" accept="image/jpeg" id="photo"></label>
<label>Video · MP4 up to 1 MiB <input required type="file" accept="video/mp4" id="video"></label>
<button>Publish for buyer review</button></form>
<button id="ship">Simulate shipment</button></section>
<script>
const el=id=>document.getElementById(id);
let order;
function read(id){
 const file=el(id).files[0];
 if(!file||file.size>1048576)throw Error();
 return new Promise((resolve,reject)=>{
 const reader=new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=reject; reader.readAsDataURL(file);
 });
}
async function submit(action){
 el("details").hidden=true;
 el("status").textContent="Checking order…";
 document.querySelectorAll("button,#code").forEach(b=>b.disabled=true);
 try{
 const body=action==="lookup"?{code:el("code").value.trim()}:{code:order.code,version:order.version};
 if(action==="publish"){body.photo=await read("photo");body.video=await read("video")}
 const r=await fetch("/admin/inspection",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...body,action}),redirect:"error"});
 if(!r.ok)throw Error();
 order=await r.json();
 el("summary").textContent="#"+order.code+" · "+order.state+" · v"+order.version+"\\n"+order.items.join("\\n");
 el("upload").reset();
 el("upload").hidden=!["PaymentSettled","AwaitingBuyerApproval","InspectionApproved","InspectionDisputed"].includes(order.state);
 el("ship").hidden=order.state!=="InspectionApproved";
 el("details").hidden=false;
 el("status").textContent="";
 }catch{el("status").textContent="Check the order code, current version and file limits. Look up the order again."}
 finally{document.querySelectorAll("button,#code").forEach(b=>b.disabled=false)}
}
el("code").oninput=()=>el("details").hidden=true;
el("search").onsubmit=e=>{e.preventDefault();submit("lookup")};
el("upload").onsubmit=e=>{e.preventDefault();submit("publish")};
el("ship").onclick=()=>submit("ship");
</script></html>`;
