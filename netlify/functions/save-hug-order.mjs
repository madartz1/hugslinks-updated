import { getStore } from "@netlify/blobs";
import Stripe from "stripe";
import {randomUUID} from "node:crypto";
import {readSession} from "./_shared/hugs-card-links.mjs";
import {normalizeVipEmail} from "./_shared/vip-membership.mjs";
import {issueVipProof,productionVipRequest,vipAccountSecret,vipLaunchEnabled,vipLiveKey} from "./_shared/vip-checkout-proof.mjs";

export default async (req,context) => {
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({
        error: "Method not allowed"
      }),
      {
        status: 405,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  }

  try {
    const data = await req.json();

    const {
      order_id,
      customer_name,
      customer_email,
      recipient_name,
      sender_name,
      occasion,
      personal_message,
      special_closing,
      special_instructions,
      test_mode
    } = data;

    if (
      !order_id ||
      !customer_name ||
      !customer_email ||
      !recipient_name ||
      !sender_name ||
      !personal_message
    ) {
      return new Response(
        JSON.stringify({
          error: "Missing required personalization fields"
        }),
        {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        }
      );
    }

    // Existing public drafts may not write into the server-generated VIP namespace.
    if(typeof order_id!=="string"||order_id.startsWith("HUG-VIP-"))return Response.json({error:"Invalid order ID."},{status:400});
    const store = getStore({
      name: "hugs-orders",
      consistency: "strong"
    });

    const isTestOrder =
      test_mode === true ||
      order_id.startsWith("HUG-TEST-");

    const vipSecret=vipAccountSecret(process.env),bearer=req.headers.get("authorization")||"";
    const requestedVip=!isTestOrder&&vipLaunchEnabled(process.env)&&vipLiveKey(process.env.STRIPE_SECRET_KEY)&&
      productionVipRequest(req,context,process.env)&&req.headers.get("origin")==="https://hugslinks.com"&&vipSecret&&
      bearer.startsWith("Bearer ")&&bearer.length<=8192&&data.vipTermsAccepted===true;
    const verified=requestedVip?normalizeVipEmail(readSession(bearer.slice(7),vipSecret)):null;
    const vipId=verified?"HUG-VIP-"+randomUUID().replaceAll("-","").toUpperCase():null;
    const binding=vipId&&verified===normalizeVipEmail(customer_email)?issueVipProof(vipSecret,{
      flow:"nyc-personalized-vip",orderId:vipId,amountCents:1699,email:verified,termsAccepted:data.vipTermsAccepted,termsVersion:data.vipTermsVersion
    }):null;
    const effectiveId=binding?vipId:order_id;
    const order = {
      order_id:effectiveId,

      test_mode:
        isTestOrder,

      environment:
        isTestOrder
          ? "test"
          : "live",

      product:
        isTestOrder
          ? "NYC Ride Personalized HUGS Card TEST"
          : "NYC Ride Personalized HUGS Card",

      price:
        "16.99",

      card_asset:
        "https://hugslinks.com/assets/nyc-ride-hugs-full.mp4",

      customer_name,

      customer_email,

      recipient_name,

      sender_name,

      occasion:
        occasion || "Just Because",

      personal_message,

      special_closing:
        special_closing || "",

      special_instructions:
        special_instructions || "",

      payment_status:
        "awaiting-payment",

      render_status:
        "not-started",

      fulfillment_status:
        "pending",

      created_at:
        new Date().toISOString()
    };

    if(binding){
      order.vip_checkout=true;
      const stripe=new Stripe(process.env.STRIPE_SECRET_KEY);
      const session=await stripe.checkout.sessions.create({
        mode:"payment",client_reference_id:effectiveId,customer_email:verified,
        metadata:{hugs_product_type:"nyc-personalized-vip",order_id:effectiveId,hugs_vip_v1:binding},
        line_items:[{quantity:1,price_data:{currency:"usd",unit_amount:1699,product_data:{name:"NYC Ride Personalized HUGS Card"}}}],
        success_url:"https://hugslinks.com/personalize-nyc-ride.html?checkout=returned",
        cancel_url:"https://hugslinks.com/personalize-nyc-ride.html?checkout=cancelled"
      });
      if(session.livemode!==true||new URL(session.url).origin!=="https://checkout.stripe.com")throw Error("Live checkout unavailable.");
      order.stripe_session_id=session.id;
      await store.setJSON(effectiveId,order,{onlyIfNew:true});
      return Response.json({success:true,order_id:effectiveId,checkout_url:session.url},{headers:{"Cache-Control":"no-store"}});
    }
    await store.setJSON(order_id,order);

    console.log(
      "HUG order saved:",
      {
        order_id,
        test_mode:
          isTestOrder,
        environment:
          order.environment
      }
    );

    return new Response(
      JSON.stringify({
        success: true,
        order_id,
        test_mode:
          isTestOrder,
        environment:
          order.environment
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );

  } catch (error) {

    console.error(
      "Save HUG order error:",
      error
    );

    return new Response(
      JSON.stringify({
        error: "Could not save order"
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  }
};
