// Served only after the admin Access assertion is verified.
export const marketDesk = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Staging · Markets</title>
<style>
body{background:#f6f4ee;color:#1b1a18;max-width:52rem;margin:4vh auto;padding:1rem;font:16px/1.5 system-ui}
h1,h2{font:2.5rem Georgia;margin:1rem 0 .5rem}h2{font-size:1.65rem}
nav,footer{display:flex;align-items:center;gap:1rem;flex-wrap:wrap}
a{color:#1f3b2e}p{margin:.5rem 0 1rem}strong,[data-error]{color:#983820}
section{border-top:1px solid;margin-top:1.5rem}
fieldset{padding:0;margin:0;border:0;min-width:0}
input,select,button{font:inherit;box-sizing:border-box;min-height:44px;padding:.5rem;border:1px solid #746e62;background:#fffef9;color:inherit}
input[type=number],select{display:block;width:100%;margin-top:.25rem}
input[type=number]{font-family:monospace;text-align:right}
input[type=checkbox]{width:1.25rem;vertical-align:middle;accent-color:#1f3b2e}
button{background:#1f3b2e;color:white;border:0;cursor:pointer;padding:.7rem 1.2rem}
button:hover{background:#305a46}button:disabled{opacity:.6}
:focus-visible{outline:3px solid #b54836;outline-offset:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:.75rem}
.row{border-top:1px solid #cdc9bf;padding:.8rem 0}
legend{font-weight:600;padding:.4rem 0 0}
footer{margin-top:2rem;border-top:1px solid;padding:1rem 0}
footer span{flex:1 1 12rem}
</style>
<nav><a href="/admin/">Vendure orders</a><a href="/admin/inspection">Bale inspection</a></nav>
<main>
<h1>Markets</h1>
<p><strong>Staging only.</strong> Rates, taxes and prices are test values. Duties and DDP delivery are unconfirmed.</p>
<form id="editor">
<fieldset id="fields" disabled>
<label>Destination<select id="country"></select></label>
<div id="settings" hidden>
<label><input id="enabled" type="checkbox"> Enable quotes and checkout</label>
<section>
<h2>Currency and tax</h2>
<p id="policy"></p>
<div id="terms" class="grid"></div>
</section>
<section>
<h2>Freight per bale</h2>
<p>Enter US cents for this destination. The remote surcharge applies to eligible postal codes.</p>
<div id="rates"></div>
</section>
<section>
<h2 id="channel"></h2>
<p id="scope"></p>
<div id="prices" class="grid"></div>
</section>
</div>
<footer><button>Save changes</button><span role="status" id="message">Loading markets…</span></footer>
</fieldset>
</form>
</main>
<script>
const el=id=>document.getElementById(id);
const country=el("country"), fields=el("fields"), message=el("message");
let rules=[], current, dirty=false;
function number(parent,title,object,key,min=0,max=1000000,step=1){
  const label=document.createElement("label"), input=document.createElement("input");
  label.textContent=title;
  input.type="number";
  input.name=key;
  input.required=true;
  input.min=min;
  input.max=max;
  input.step=step;
  input.value=object[key];
  input.oninput=()=>{object[key]=input.valueAsNumber};
  label.append(input);
  parent.append(label);
}
function render(){
  current=structuredClone(rules.find(r=>r.code===country.value));
  const {currency,rates,prices}=current;
  dirty=false;
  el("enabled").checked=current.enabled;
  el("terms").replaceChildren();
  el("policy").textContent=currency==="USD"
    ?"USD · Pre-tax prices. Sales tax is fixed at 0% for this test market. Freight uses USD directly."
    :currency+" · VAT is included in goods and freight. The exchange rate and buffer only affect freight.";
  if(currency!=="USD"){
    number(el("terms"),currency+" per USD",current,"fx",.01,5,.000001);
    number(el("terms"),"FX buffer (%)",current,"buffer",0,100,.01);
    number(el("terms"),"Included VAT (%)",current,"vat",0,100,.01);
  }
  el("rates").replaceChildren();
  for(const row of rates){
    const group=document.createElement("fieldset"), legend=document.createElement("legend");
    group.className="row grid";
    legend.textContent=row.minWeightKg+"–"+row.maxWeightKg+" kg";
    group.append(legend);
    number(group,"Standard",row,"standardUsdCents");
    number(group,"Express",row,"expressUsdCents");
    number(group,"Remote surcharge",row,"remoteSurchargeUsdCents");
    el("rates").append(group);
  }
  el("channel").textContent=currency+" channel prices";
  el("scope").textContent="Enter "+(currency==="GBP"?"pence":"cents")+". Changes affect every destination in the "+currency+" channel.";
  el("prices").replaceChildren();
  for(const sku of Object.keys(prices).sort())number(el("prices"),sku,prices,sku,1);
  el("settings").hidden=false;
}
async function request(action){
  fields.disabled=true;
  message.removeAttribute("data-error");
  const save=action==="save";
  message.textContent=save?"Saving…":"Loading markets…";
  try{
    const response=await fetch("/admin/markets",{
      method:"POST",headers:{"content-type":"application/json"},redirect:"error",
      body:JSON.stringify(save?{action,rule:current}:{action})
    });
    if(!response.ok)throw Error();
    rules=(await response.json()).rules;
    country.replaceChildren(...rules.map(r=>new Option(r.name+" · "+r.currency+(r.enabled?"":" · Disabled"),r.code)));
    if(current)country.value=current.code;
    render();
    message.textContent=save?"Saved changes for "+current.name+".":"";
  }catch{
    message.setAttribute("data-error","");
    message.textContent=save?"Could not confirm the save. Copy your edits, then reload to check the latest values.":"Could not load markets. Check your admin sign-in and reload.";
  }finally{
    fields.disabled=!current;
  }
}
fields.oninput=e=>{
  if(e.target!==country){dirty=true;message.textContent="Unsaved changes";}
};
country.onchange=()=>{
  if(dirty&&!confirm("Discard unsaved changes?")){country.value=current.code;return}
  render();
  message.textContent="";
};
el("editor").onsubmit=e=>{
  e.preventDefault();
  if(fields.disabled)return;
  current.enabled=el("enabled").checked;
  if(Object.keys(current.prices).some(sku=>current.prices[sku]!==rules.find(r=>r.code===current.code).prices[sku])
     &&!confirm("Update prices across the entire "+current.currency+" channel?"))return;
  request("save");
};
request("list");
</script></html>`;
