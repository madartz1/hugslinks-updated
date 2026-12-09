import {comfortSandboxNotices} from './hugs-hold-comfort-notices.mjs';
import {SAMPLE_TOTAL,dollars} from './hugs-hold-comfort-pricing.mjs';
const host = 'deploy-preview-91--hugslinks-web-build.netlify.app';
const stages = {
  awaiting_payment:['Stripe has not verified payment yet.',null],
  sandbox_paid:['Stripe verified the '+dollars(SAMPLE_TOTAL)+' test payment, including NYC tax calculated by Stripe. The animated card is included at no extra charge.', 'draft'],
  supplier_simulated:['Printful verified a no-charge quote for the bear and mug. No order was placed.', 'shipment'],
  shipment_simulated:['Test shipment recorded. There is no real tracking number.', 'delivery'],
  delivery_simulated:['Test delivery recorded. No product or card was sent.',null],
};
if(location.protocol==='https:'&&location.hostname===host){
  const panel=document.getElementById('comfort-checkout'), status=document.getElementById('comfort-status');
  const start=document.getElementById('comfort-start'), next=document.getElementById('comfort-next');
  const mailTest=document.getElementById('comfort-email-test'),mailStatus=document.getElementById('comfort-email-status');
  const drafts=document.getElementById('comfort-drafts');
  const direct=document.getElementById('comfort-direct'), reset=document.getElementById('comfort-reset');
  const choose=document.querySelector('[data-sku="comfort-hug"]');
  let step=null;
  panel.hidden=false; choose.hidden=false;

  async function post(payload){
    const res=await fetch('/.netlify/functions/hugs-hold-comfort-checkout',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',redirect:'error'
    });
    const data=await res.json();
    if(!res.ok)throw new Error(typeof data.error==='string'?data.error:'checkout_unavailable');
    return data;
  }
  function display({state,cardUrl,supplierQuoteVerified}) {
    const s=Object.hasOwn(stages,state)&&stages[state];
    if(!s)throw new Error('unverified');
    if(drafts){
      const messages=comfortSandboxNotices(state);
      const list=drafts.querySelector('div');
      list.replaceChildren(...messages.map(m=>{
        const details=document.createElement('details');
        const title=document.createElement('summary');
        const body=document.createElement('p');
        const link=document.createElement('a');
        title.textContent=m.subject; body.textContent=m.body;
        details.append(title,body);
        if(m.kind==='recipient'){
          if(typeof cardUrl==='string'&&/^\/app\/comfort-hug-card-preview\.html#[a-f0-9]{64}\.[0-9]{13}\.[A-Za-z0-9_-]{43}$/.test(cardUrl)){
            link.textContent='Open the private test card'; link.href=cardUrl; link.rel='noreferrer'; details.append(link);
          }else body.textContent='This test card link is unavailable or has expired. Start a new test to check recipient access.';
        }else{link.textContent=m.label; link.href=m.path; details.append(link);}
        return details;
      }));
      drafts.hidden=messages.length===0;
    }
    mailTest.hidden=!(supplierQuoteVerified&&cardUrl);
    status.textContent=s[0]; step=s[1]; next.hidden=!step;
    start.hidden=Boolean(step)||state==='delivery_simulated';
    direct.hidden=true; reset.hidden=!start.hidden;
  }
  const stateKey='comfort-hold-test-token';
  start.onclick=async()=>{
    start.disabled=true; status.textContent='Preparing the secure Stripe test page…';
    try {
      const attempt=sessionStorage.getItem('comfort-test-attempt')||crypto.randomUUID();
      sessionStorage.setItem('comfort-test-attempt',attempt);
      const data=await post({action:'start',attempt});
      const url=new URL(data.url);
      if(url.origin!=='https://checkout.stripe.com'||!(/^[A-Za-z0-9_-]{43}$/.test(data.token)))throw new Error('unverified');
      sessionStorage.setItem(stateKey,data.token);
      direct.href=url.href; direct.hidden=false; start.hidden=true;
      status.textContent='Your test checkout is ready. If Stripe doesn’t open, tap Continue to Stripe test checkout.';
      try{location.assign(url.href);}catch{}
    }catch(error){
      sessionStorage.removeItem('comfort-test-attempt');
      status.textContent=['sandbox_key_missing','sandbox_account_mismatch','sandbox_permission_denied'].includes(error?.message)
        ?'The new Stripe test sandbox is not connected to this preview yet. Nothing was charged.'
        :'Stripe test checkout is unavailable. Nothing was charged.';
      start.disabled=false;
    }
  };
  reset.onclick=()=>{
    sessionStorage.removeItem(stateKey);
    sessionStorage.removeItem('comfort-test-attempt');
    step=null; direct.hidden=true; next.hidden=true; reset.hidden=true; start.hidden=false; start.disabled=false;
    if(drafts)drafts.hidden=true;
    mailTest.hidden=true;mailTest.textContent='Test card email delivery';mailStatus.hidden=true;
    status.textContent='Ready for a fresh test.';
  };
  next.onclick=async()=>{
    next.disabled=true;
    try{display(await post({action:'advance',step,token:sessionStorage.getItem(stateKey)}));}
    catch(e){
      if(['supplier_quote_unverified','supplier_quote_already_attempted'].includes(e?.message)){
        status.textContent='Printful’s sample quote could not be verified. No order was placed. Start a new test to retry.';
        reset.hidden=false;next.hidden=true;
      }else status.textContent='The rehearsal step wasn’t saved. Try again.';
    }
    finally{next.disabled=false;}
  };
  mailTest.onclick=async()=>{
    mailTest.disabled=true;mailStatus.hidden=false;mailStatus.textContent='Checking the email with the delivery simulator…';
    try{
      const r=await post({action:'test_email',token:sessionStorage.getItem(stateKey)});
      if(r.mailState==='delivered'){
        mailStatus.textContent='Resend verified simulated delivery. No customer email was sent.';mailTest.hidden=true;
      }else if(r.mailState==='failed'){
        mailStatus.textContent='The simulator did not deliver the test email. No customer email was sent.';mailTest.hidden=true;
      }else{
        mailStatus.textContent='Resend accepted the sample for simulation. Check delivery status in a moment. No customer email was sent.';
        mailTest.textContent='Check test email status';
      }
    }catch(e){
      mailStatus.textContent=e?.message==='sandbox_mail_limit'?'The preview email test has reached its daily limit. No customer email was sent.':
        'The email simulator could not verify this test. No customer email was sent.';
      mailTest.hidden=true;
    }finally{mailTest.disabled=false;}
  };
  const params=new URLSearchParams(location.search);
  if(params.get('comfort')==='return'&&params.has('session_id')){
    start.disabled=true;
    const sessionId=params.get('session_id');
    history.replaceState(null,'',location.pathname+'#comfort-checkout');
    sessionStorage.removeItem('comfort-test-attempt');
    const token=sessionStorage.getItem(stateKey);
    if(token)post({action:'verify',sessionId,token}).then(display).catch(()=>{
      status.textContent='The test payment or NYC tax could not be verified. Use the sample shipping address for the test; no fulfillment was started.';
    }).finally(()=>{start.disabled=false;});
    else{status.textContent='This test checkout wasn’t started in this tab.';start.disabled=false;}
  }else if(params.get('comfort')==='cancel'){
    sessionStorage.removeItem('comfort-test-attempt');
    status.textContent='Test checkout canceled.';
  }else{
    const token=sessionStorage.getItem(stateKey);
    if(token)post({action:'status',token}).then(display).catch(()=>{});
  }
}
