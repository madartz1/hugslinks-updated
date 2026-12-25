export const SIGNATURE_CARD_ID = "signature-cinematic:0";
const tokenPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function recipientToken(hash) {
  const token = new URLSearchParams(String(hash).replace(/^#/, "")).get("complimentary") || "";
  return tokenPattern.test(token) ? token : null;
}
export function matchingCard(result) {
  return result?.card?.collection === "signature-cinematic" && result.card.card === 0 && result.design?.title === "I’m Right Here." && result.design?.ownerTestOnly === true;
}
export async function openSignatureRecipient({
  doc = document, loc = location, storage = sessionStorage, fetcher = fetch
} = {}) {
  const main = doc.getElementById("recipientReader"), gate = doc.getElementById("recipientGate");
  const token = recipientToken(loc.hash);
  if (!token) { gate.textContent = "This HUG requires a valid invitation link."; return false; }
  let account;
  try { account = JSON.parse(storage.getItem("hugs-card-sender") || "null"); } catch { account = null; }
  function signIn() {
    try { storage.setItem("hugs-pending-complimentary", JSON.stringify({ token })); }
    catch { gate.textContent = "Unable to continue to sign-in. Please open your invitation in a browser that allows session storage."; return false; }
    loc.replace("/app/#account"); return false;
  }
  if (!account?.session) return signIn();
  try {
    const response = await fetcher("/.netlify/functions/admin-send-birthday-hug?hug=" + encodeURIComponent(token), {
      headers: { Authorization: "Bearer " + account.session }, cache: "no-store", referrerPolicy: "no-referrer"
    });
    if (response.status === 401) { storage.removeItem("hugs-card-sender"); return signIn(); }
    if (!response.ok) { gate.textContent = "This HUG is unavailable to this account."; return false; }
    const data = await response.json();
    if (!matchingCard(data)) { gate.textContent = "This HUG could not be found."; return false; }
    const { card } = data;
    const note = doc.getElementById("personalNote");
    const parts = [card.recipient && "For " + card.recipient, card.message, card.sender && "With care, " + card.sender].filter(Boolean);
    note.textContent = parts.join("\n");
    note.style.whiteSpace = "pre-wrap";
    note.hidden = parts.length === 0;
    gate.hidden = true;
    main.hidden = false;
    return true;
  } catch { gate.textContent = "Your HUG could not be opened. Please try again."; return false; }
}
