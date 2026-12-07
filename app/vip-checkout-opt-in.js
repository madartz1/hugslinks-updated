(() => {
 const version="founding-vip-3333-v1";
 const canonical=location.origin==="https://hugslinks.com";
 const supported=canonical||/^https:\/\/deploy-preview-\d+--hugslinks-web-build\.netlify\.app$/.test(location.origin);
 const account=()=>{try{return JSON.parse(sessionStorage.getItem("hugs-card-sender")||"null");}catch{return null;}};
 const mount=(container,before)=>{
  if(!supported||!container||container.querySelector("[data-vip-opt-in]"))return;
  const wrap=document.createElement("div");wrap.dataset.vipOptIn="1";
  const label=document.createElement("label"),check=document.createElement("input");
  check.type="checkbox";check.style.width="auto";check.value="1";check.dataset.vipTerms="1";
  check.disabled=!canonical||!account()?.session;
  const terms=document.createElement("a");terms.href="/member-terms.html";terms.target="_blank";terms.rel="noopener noreferrer";
  terms.textContent="founding VIP membership terms";
  label.append(check,document.createTextNode(" I am 18 or older and agree to the "),terms,document.createTextNode(" (optional)."));
  wrap.append(label);
  if(!canonical){const p=document.createElement("p");p.textContent="Preview only. No VIP enrollment or payment is activated here.";wrap.append(p);}
  else if(check.disabled){const p=document.createElement("p"),sign=document.createElement("a");sign.href="/app/#account";sign.textContent="Sign in to HUGS Cards";p.append(sign,document.createTextNode(" before checkout to qualify."));wrap.append(p);}
  if(before?.parentNode===container)container.insertBefore(wrap,before);else container.append(wrap);
 };
 const optIn=(container,body={})=>{
  const token=account()?.session;
  const accepted=canonical&&container?.querySelector("[data-vip-terms]")?.checked===true&&typeof token==="string"&&token.length<=8192&&
    !["finish","claim"].includes(body.action)&&body.ownerTest!==true;
  return accepted?{headers:{Authorization:"Bearer "+token},fields:{vipTermsAccepted:true,vipTermsVersion:version}}:{headers:{},fields:{}};
 };
 window.HugsVipCheckout=Object.freeze({mount,optIn});
})();
