"use strict";
// Shared HUGS Music invitation contract: byte-identical in website and card app.
const SITE = "https://hugslinks.com";
const TITLE = "Love & Light (They Can’t Break Us Up)";
function esc(value) { return String(value ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function recordInvitation({link, note: dedication = "", test = false}) {
  const title=esc(TITLE);
  const cover=SITE+"/assets/music/pass-the-mic/they-cant-break-us-up-record.jpg";
  const note=dedication ? '<div style="border-left:3px solid #d9b46b;background:#14283e;padding:16px;text-align:left;margin:24px 0;color:#fff3d9;font-size:16px;line-height:1.6"><b style="color:#eacb90;font-size:12px;letter-spacing:1px">A PERSONAL DEDICATION</b><br>'+esc(dedication).replace(/\r?\n/g,'<br>')+'</div>' : '';
  const text="A HUGS Music record was shared with you. "+TITLE+". "+(dedication?"Dedication: "+dedication+"\n":"")+"Sign in with your recipient email to listen to the entire record and keep it in My Cards → Music. No purchase required. "+link;
  return {subject:(test?"[TEST] ":"")+"A record was shared with you · "+TITLE,text,html:'<div style="background:#040c18;padding:18px 8px;font-family:Arial,sans-serif;color:#f7f1e5"><div style="max-width:520px;margin:auto;background:#0b1c31;border:1px solid #957341;border-radius:16px;padding:24px;text-align:center"><p style="color:#7bd7ff;font-size:12px;letter-spacing:3px;font-weight:bold">HUGS MUSIC • PRIVATE RECORD</p><h1 style="font-family:Georgia,serif;color:#f5d89a;font-size:30px;margin:18px 0 6px">A record, just for you.</h1><p style="color:#d9e9f3;line-height:1.5">Someone thought of you and shared a song.</p><a href="'+link+'"><img src="'+cover+'" alt="'+title+'" width="400" style="display:block;width:100%;max-width:400px;height:auto;margin:20px auto;border:1px solid #ac884b;border-radius:10px"></a><h2 style="font-size:20px;color:#ffe6b5">'+title+'</h2>'+note+'<p style="color:#d9e9f3;line-height:1.6">Open your record, enjoy the full song and save it to <b>My Cards → Music</b>. Sign in with the email that received this invitation.</p><p><a href="'+link+'" style="background:#e5bd79;border:1px solid #ffe1a0;color:#08182c;padding:15px 28px;font-size:17px;font-weight:bold;text-decoration:none;border-radius:10px;display:inline-block">Open your record</a></p><p style="font-size:13px;color:#b9d7e9">No payment required. Your access is tied to your verified email.</p><p style="color:#86d8ff;font-size:13px;margin-top:26px">Give a Hug. Get a Hug. &nbsp; | &nbsp; HUGSLinks.com</p></div></div>'};
}

module.exports={recordInvitation};
