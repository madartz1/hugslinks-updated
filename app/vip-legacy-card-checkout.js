(() => {
 const target='https://buy.stripe.com/cNi4gy1yA0s00e30488ww04';
 const attach=()=>{
  if(!window.HugsVipCheckout)return;
  for(const link of document.querySelectorAll('a[href]')){
   if(link.href!==target)continue;
   const row=document.createElement('div');row.dataset.vipLegacyCheckout='1';link.before(row);row.append(link);
   window.HugsVipCheckout.mount(row,link);
   const status=document.createElement('p');status.role='status';row.append(status);
   let pending=false;
   link.addEventListener('click',async event=>{
    const optIn=window.HugsVipCheckout.optIn(row);
    if(!optIn.fields.vipTermsAccepted)return;
    event.preventDefault();
    if(pending)return;
    pending=true;status.textContent='Verifying VIP eligibility for this checkout…';
    try{
     const response=await fetch('/.netlify/functions/vip-legacy-card-checkout',{method:'POST',headers:{...optIn.headers,'Content-Type':'application/json'},cache:'no-store',referrerPolicy:'no-referrer',body:JSON.stringify(optIn.fields)});
     const data=await response.json(),url=new URL(data.url);
     if(!response.ok||url.origin!=='https://buy.stripe.com'||url.pathname!==new URL(target).pathname||!/^vip1_[0-9]{10}_[a-f0-9]{24}_[a-f0-9]{64}$/.test(url.searchParams.get('client_reference_id')||''))throw Error();
     location.assign(url);
    }catch{status.textContent='VIP checkout could not be verified. You can try again or uncheck VIP membership to continue with the regular checkout.';}
    finally{pending=false;}
   });
  }
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attach);else attach();
})();
