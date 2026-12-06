// Server-only supplier credential probe. No order, product, or shipment writes.
const TTL_MS = 60_000;
function result(statusCode, data, extraHeaders = {}) {
  return Response.json(data,{status:statusCode,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...extraHeaders}});
}
function state(status) {
  return ({401:"token_rejected",403:"access_denied",404:"store_unavailable",429:"rate_limited"})[status] || "not_verified";
}
export function makeHandler({env=process.env,request=fetch,now=Date.now}={}) {
  let cached, pending;
  async function read(url, token, extra={}, validate) {
    if (!token?.trim()) return "not_configured";
    try {
      const response = await request(url,{
        method:"GET",headers:{Authorization:"Bearer "+token.trim(),Accept:"application/json",...extra},
        redirect:"error",signal:AbortSignal.timeout(7000)
      });
      if (!response.ok) return state(response.status);
      return validate ? validate(await response.json()) : "connected";
    } catch { return "unreachable"; }
  }
  async function probe() {
    const id = env.PRINTFUL_STORE_ID?.trim();
    const extra = id && /^[0-9]+$/.test(id) ? {"X-PF-Store-Id":id} : {};
    const [printful, printify] = await Promise.all([
      read("https://api.printful.com/store/products?limit=1",env.PRINTFUL_API_TOKEN,extra,(data)=>
        Array.isArray(data?.result) ? "connected" : "not_verified"),
      read("https://api.printify.com/v1/shops.json",env.PRINTIFY_API_TOKEN,{},(shops)=>
        Array.isArray(shops) ? (shops.length ? "connected" : "no_stores") : "not_verified")
    ]);
    return {ok:printful==="connected"&&printify==="connected",printful,printify,salesEnabled:false};
  }
  return async (request) => {
    if (request.method !== "GET") return result(405,{ok:false},{Allow:"GET"});
    if (!cached || now() - cached.time >= TTL_MS) {
      pending ??= probe().then(data=>{cached={time:now(),data};return data;}).finally(()=>{pending=undefined;});
      await pending;
    }
    return result(cached.data.ok?200:503,cached.data);
  }
}
const check=makeHandler();
export default async (request,context)=>{
  let url;
  try { url=new URL(request.url); } catch {}
  if(!url || url.protocol!=="https:" || !/^deploy-preview-[1-9][0-9]*--hugslinks-web-build\.netlify\.app$/.test(url.hostname))
    return result(404,{ok:false});
  return check(request);
};
