exports.handler = async (event) => {
 const headers = {"Content-Type":"application/json","Cache-Control":"no-store"};
 const reply = (statusCode, body) => ({statusCode, headers, body: JSON.stringify(body)});
 if (event.httpMethod !== "GET") return reply(405,{ok:false});
 const token = process.env.PRINTFUL_API_TOKEN;
 if (!token) return reply(503,{ok:false,printful:"not_configured",salesEnabled:false});
 try {
 const response = await fetch("https://api.printful.com/store/products?limit=1", {headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(8000)});
 return reply(response.ok?200:503,{ok:response.ok,printful:response.ok?"connected":"not_verified",salesEnabled:false});
 } catch {return reply(503,{ok:false,printful:"unreachable",salesEnabled:false});}
};