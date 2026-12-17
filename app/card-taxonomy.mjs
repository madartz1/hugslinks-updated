// HUGSLinks Master Card Category & Design System v2 — centralized taxonomy.
// One tag record per existing card. Card permanent IDs are "<source collection>:<index>"
// from netlify/function-libs/ready-made-card-catalog.mjs (the same IDs used by the
// Owner Workspace test-delivery picker), plus "motion-story:<slug>" for motion stories.
// Artwork, copy, layouts, checkout and pricing stay in their existing source files.
// Slugs are permanent: rename a label freely, never change or reuse a slug.

export const TAXONOMY_VERSION = "2.0.0";

const sub = list => list.map(entry => { const [slug, title] = entry.split("|"); return { slug, title }; });

export const COLLECTION_GROUPS = [
  { slug: "occasions", title: "Occasions" },
  { slug: "relationships", title: "Love & Relationships" },
  { slug: "heart-healing", title: "Heart & Healing" },
  { slug: "culture-spirit", title: "Culture & Spirit" },
  { slug: "impact", title: "HUGS Impact & Community" },
  { slug: "fun", title: "Laughs & Modern Life" }
];

export const COLLECTIONS = [
  { slug: "birthday", title: "Birthday", group: "occasions", occasion: true, target: 18, subcategories: sub([
    "funny-birthday|Funny Birthday", "birthday-friend|Friend & Bestie", "birthday-family|Family Birthday", "birthday-kids|Kids & Little Legends",
    "birthday-parent|Mom & Dad", "birthday-grandparent|Grandparent", "birthday-aunt-uncle|Aunt & Uncle", "birthday-partner|Partner",
    "birthday-coworker|Coworker", "birthday-milestone|Milestone Birthdays", "birthday-long-distance|Long-Distance Birthday",
    "birthday-quiet|Soft & Low-Key Birthday", "birthday-belated|Belated Birthday", "birthday-holiday|Holiday Birthday", "birthday-heaven|Birthday in Heaven"]) },
  { slug: "holiday", title: "Holiday", group: "occasions", occasion: true, subcategories: sub([
    "christmas|Christmas", "thanksgiving|Thanksgiving", "friendsgiving|Friendsgiving", "winter-season|Winter Season", "new-year|New Year",
    "hanukkah|Hanukkah", "kwanzaa|Kwanzaa", "diwali|Diwali", "lunar-new-year|Lunar New Year", "ramadan|Ramadan", "eid-al-fitr|Eid al-Fitr",
    "eid-al-adha|Eid al-Adha", "passover|Passover", "easter|Easter", "rosh-hashanah|Rosh Hashanah", "holi|Holi", "juneteenth|Juneteenth",
    "black-history-month|Black History Month", "pride|Pride", "valentines-day|Valentine’s Day", "mothers-day|Mother’s Day", "fathers-day|Father’s Day",
    "indigenous-peoples-day|Indigenous Peoples’ Day", "hispanic-heritage-month|Hispanic Heritage Month", "dia-de-los-muertos|Día de los Muertos",
    "halloween|Halloween", "holiday-humor|Holiday Humor", "holiday-boundaries|Peaceful & Low-Contact Holidays", "holiday-grief|Holidays After a Loss"]) },
  { slug: "celebration", title: "Celebration", group: "occasions", occasion: true, subcategories: sub([
    "anniversary|Anniversary", "wedding|Wedding", "engagement|Engagement", "graduation|Graduation", "new-baby|New Baby", "baby-shower|Baby Shower",
    "adoption|Adoption", "new-home|New Home", "retirement|Retirement", "promotion|Promotion", "congratulations|Congratulations",
    "sobriety-milestone|Sobriety Milestone", "citizenship|Citizenship & Naturalization", "coming-out|Coming Out", "gender-affirmation|Name & Gender Affirmation",
    "quinceanera|Quinceañera", "bar-bat-mitzvah|Bar & Bat Mitzvah"]) },
  { slug: "everyday", title: "Everyday", group: "occasions", occasion: true, target: 18, subcategories: sub([
    "just-because|Just Because", "thinking-of-you|Thinking of You", "checking-in|Checking In", "miss-you|Miss You", "good-vibes|Good Vibes",
    "nostalgia-retro|Retro & Nostalgia", "plans-together|Let’s Make Plans", "nyc-love|New York Love", "quiet-time|Quiet Time"]) },
  { slug: "gratitude-appreciation", title: "Gratitude & Appreciation", group: "relationships", subcategories: sub([
    "thank-you|Thank You", "thanks-for-listening|Thanks for Listening", "thanks-for-showing-up|Thanks for Showing Up", "friend-appreciation|Friend Appreciation",
    "family-appreciation|Family Appreciation", "teacher-appreciation|Teacher Appreciation", "mentor-appreciation|Mentor Appreciation",
    "grateful-season|Seasonal Gratitude", "kindness-remembered|Kindness Remembered"]) },
  { slug: "love-romance", title: "Love & Romance", group: "relationships", occasion: true, subcategories: sub([
    "i-love-you|I Love You", "anniversary-love|Anniversary Love", "partner-appreciation|Partner Appreciation", "date-night|Date Night",
    "long-distance-love|Long-Distance Love", "new-love|New Love", "valentines|Valentine’s"]) },
  { slug: "friendship", title: "Friendship", group: "relationships", subcategories: sub([
    "bestie|Bestie", "old-friends|Old Friends & Memories", "long-distance-friends|Same Crew, Different Zip Codes", "friend-checkin|Friend Check-In",
    "friend-apology|Friend Apology", "friendversary|Friendversary", "new-friends|New Friends"]) },
  { slug: "family-connection", title: "Family Connection", group: "relationships", subcategories: sub([
    "family-love|Family Love", "chosen-family|Chosen Family", "blended-family|Blended Family", "generations|Across Generations", "siblings|Siblings",
    "parents|Parents", "grandparents|Grandparents", "kids|Kids", "aunts-uncles|Aunts & Uncles", "family-traditions|Family Traditions",
    "family-dysfunction|Family Dysfunction & Group Chat Drama", "family-reunion|Reconnecting With Family", "family-far-away|Family Far Away",
    "family-privacy|Privacy at Home", "funny-family|Family Comedy"]) },
  { slug: "truth-heals", title: "Truth Heals", group: "heart-healing", featured: true, target: 18, subcategories: sub([
    "lies-cut-truth-heals|Lies Cut. Truth Heals.", "honest-conversations|Honest Conversations", "accountability|Accountability",
    "i-hear-you|I Hear You", "believing-you|I Believe You", "truth-at-the-table|Truth at the Table", "whole-story|The Whole Story",
    "trust-rebuilding|Rebuilding Trust"]) },
  { slug: "words-i-never-said", title: "Words I Never Said", group: "heart-healing", featured: true, target: 18, subcategories: sub([
    "apologies|Apologies", "i-should-have-spoken-up|I Should Have Spoken Up", "unsaid-thank-you|The Thank You I Never Said",
    "unsaid-love|The Love I Never Said", "regret|Regret & Repair", "glad-you-exist|I’m Glad You Exist", "letters-to-heaven|Words for Someone Gone"]) },
  { slug: "relationship-healing", title: "Relationship Healing", group: "heart-healing", subcategories: sub([
    "reconciliation|Reconciliation", "boundaries|Boundaries", "asking-for-space|Space & Time", "low-contact|Low Contact", "forgiveness|Forgiveness",
    "repair-after-conflict|Repair After Conflict", "listening|Listening Better", "privacy-respect|Respecting Privacy", "starting-over|Starting Over"]) },
  { slug: "loneliness-connection", title: "Loneliness & Connection", group: "heart-healing", subcategories: sub([
    "checking-in-on-you|Checking In on You", "empty-chair|The Empty Chair", "isolation|Isolation & Loneliness", "far-from-home|Far From Home",
    "new-city|New City", "reconnecting|Reconnecting", "seniors|Seniors & Elders", "holidays-alone|Holidays Alone"]) },
  { slug: "get-well-recovery", title: "Get Well & Recovery", group: "heart-healing", subcategories: sub([
    "get-well-soon|Get Well Soon", "surgery|Surgery", "hospital-stay|Hospital Stay", "chronic-illness|Chronic Illness", "cancer-support|Cancer Support",
    "recovery-journey|Recovery Journey", "sobriety|Sobriety & Recovery", "healing-time|Healing Takes Time"]) },
  { slug: "mental-emotional-wellness", title: "Mental & Emotional Wellness", group: "heart-healing", featured: true, target: 18, subcategories: sub([
    "anxiety|Anxiety", "depression-support|Depression Support", "burnout|Burnout", "overwhelm|Overwhelm", "rest|Rest & Recharge",
    "protect-your-peace|Protect Your Peace", "self-care|Self-Care", "therapy-wins|Therapy Wins", "okay-not-okay|It’s Okay Not to Be Okay"]) },
  { slug: "caregiver", title: "Caregiver", group: "heart-healing", featured: true, target: 18, subcategories: sub([
    "caregiver-appreciation|Caregiver Appreciation", "family-caregiver|Family Caregiver", "caregiver-burnout|Caregiver Burnout",
    "practical-help|Practical Help Offers", "sandwich-generation|Sandwich Generation", "dementia-care|Dementia & Memory Care",
    "special-needs-parenting|Special Needs Parenting", "home-health|Nurses & Home Health Aides", "hospice-care|Hospice Care"]) },
  { slug: "sympathy-grief-remembrance", title: "Sympathy, Grief & Remembrance", group: "heart-healing", target: 18, subcategories: sub([
    "sympathy|Sympathy", "loss-of-parent|Loss of a Parent", "loss-of-grandparent|Loss of a Grandparent", "loss-of-child|Loss of a Child",
    "pregnancy-loss|Pregnancy & Infant Loss", "sudden-loss|Sudden Loss", "anniversary-of-loss|Anniversary of a Loss", "holiday-grief|Grief at the Holidays",
    "missing-you|Missing You", "memorial-remembrance|Memorial & Remembrance", "911-remembrance|9/11 Remembrance", "pet-loss|Pet Loss"]) },
  { slug: "resilience-new-beginnings", title: "Resilience & New Beginnings", group: "heart-healing", target: 18, subcategories: sub([
    "fresh-start|Fresh Start", "growth|Growth", "look-how-far|Look How Far You’ve Come", "hard-year|Surviving a Hard Year", "job-loss|Job Loss",
    "housing-loss|Housing Loss & Moving", "divorce-breakup|Divorce & Breakup", "new-chapter|New Chapter", "reentry|Reentry & Second Chances"]) },
  { slug: "self-love-empowerment", title: "Self-Love & Empowerment", group: "heart-healing", subcategories: sub([
    "self-worth|Self-Worth", "you-are-enough|You Are Enough", "confidence|Confidence", "proud-of-you|Proud of You",
    "kemetic-affirmations|Kemetic-Inspired Affirmations", "body-positivity|Body Positivity", "boundaries-for-me|Boundaries for Me"]) },
  { slug: "faith-spiritual", title: "Faith & Spiritual", group: "culture-spirit", target: 18, targetGroup: "faith-ancestral", subcategories: sub([
    "christian-faith|Christian Faith", "nativity|Nativity & the Christmas Story", "prayers-blessings|Prayers & Blessings", "interfaith|Interfaith",
    "muslim-greetings|Muslim Greetings", "jewish-greetings|Jewish Greetings", "spiritual-not-religious|Spiritual, Not Religious",
    "kemetic-spirituality|Kemetic-Inspired Spirituality"]) },
  { slug: "ancestral-cultural", title: "Ancestral & Cultural", group: "culture-spirit", target: 18, targetGroup: "faith-ancestral", subcategories: sub([
    "ancestral-wisdom|Ancestral Wisdom", "black-culture-heritage|Black Culture & Heritage", "indigenous-voices|Indigenous Voices",
    "latino-heritage|Latino & Hispanic Heritage", "asian-pacific-heritage|Asian & Pacific Islander Heritage", "kemetic-heritage|Kemetic Heritage",
    "juneteenth-freedom|Juneteenth & Freedom", "generational-legacy|Generational Legacy", "retro-decades|’70s, ’80s & ’90s Culture",
    "diaspora|Diaspora & Immigration"]) },
  { slug: "hugs-impact", title: "HUGS Impact", group: "impact", featured: true, target: 18, subcategories: sub([
    "hunger|Hunger & Food Security", "housing|Housing & Homelessness", "dignity|Dignity", "kindness|Kindness", "working-families|Working Families",
    "children-wellbeing|Children’s Wellbeing", "planet|Planet & Environment", "give-a-hug|Give a HUG. Get a HUG."]) },
  { slug: "humanitarian-global-peace", title: "Humanitarian & Global Peace", group: "impact", subcategories: sub([
    "global-peace|Global Peace", "peace-on-earth|Peace on Earth", "refugees|Refugees & Displacement", "disaster-relief|Disaster Relief",
    "human-rights|Human Rights", "climate|Climate", "children-in-crisis|Children in Crisis", "empathy-over-ego|Empathy Over Ego"]) },
  { slug: "community-heroes", title: "Community Heroes", group: "impact", subcategories: sub([
    "community-workers|Community Workers", "first-responders|First Responders", "healthcare-workers|Healthcare Workers", "teachers|Teachers",
    "transit-workers|Transit Workers", "sanitation-workers|Sanitation Workers", "food-workers|Food & Delivery Workers", "volunteers|Volunteers",
    "mutual-aid|Mutual Aid & Neighbors", "911-heroes|9/11 Heroes"]) },
  { slug: "inclusion-belonging", title: "Inclusion & Belonging", group: "culture-spirit", subcategories: sub([
    "you-belong|You Belong", "room-at-table|Room at the Table", "lgbtq-love|LGBTQ+ Love", "disability-access|Disability Pride & Access",
    "neurodivergent|Neurodivergent", "sensory-friendly|Sensory-Friendly Spaces", "anxious-welcome|Anxious Hearts Welcome",
    "newcomers|Newcomers & Immigrants", "multicultural-families|Multicultural Families"]) },
  { slug: "comedy-real-talk", title: "Comedy & Real Talk", group: "fun", subcategories: sub([
    "group-chat|Group Chat Chaos", "adulting|Adulting", "nyc-subway-etiquette|NYC Subway Etiquette", "social-discord|Social Discord & Real Talk",
    "cost-of-living-laughs|Cost of Living Laughs", "holiday-comedy|Holiday Comedy", "sarcastic-sweet|Sarcastic but Sweet", "birthday-humor|Birthday Humor"]) },
  { slug: "gen-z-modern-life", title: "Gen Z & Modern Life", group: "fun", subcategories: sub([
    "gen-z-slang|Gen Z Slang", "group-chat-era|Group Chat Era", "soft-life|Soft Life & Protect Your Peace", "gaming|Gaming",
    "screen-time|Social Media & Screen Time", "cost-of-living|Cost of Living", "online-friends|Online Friends"]) },
  { slug: "work-professional", title: "Work & Professional", group: "occasions", subcategories: sub([
    "coworker-thanks|Coworker Thanks", "new-job|New Job", "work-promotion|Promotion", "farewell|Farewell", "workplace-burnout|Workplace Burnout",
    "shift-workers|Shift Workers & Essential Work", "boss-appreciation|Boss & Manager Appreciation", "client-thanks|Client Thanks",
    "business-holiday|Business Holiday Greetings"]) },
  { slug: "invitations-announcements", title: "Invitations & Announcements", group: "occasions", occasion: true, subcategories: sub([
    "party-invite|Party Invitation", "holiday-gathering|Holiday Gathering", "save-the-date|Save the Date", "baby-announcement|Baby Announcement",
    "moving-announcement|Moving Announcement", "memorial-service|Memorial Service", "event-rsvp|Event RSVP", "regrets-rsvp|Regretfully Declining"]) },
  { slug: "art-music-collector", title: "Art, Music & Collector", group: "culture-spirit", subcategories: sub([
    "music-lovers|For Music Lovers", "music-cards|Music Cards", "artist-series|Artist Series", "black-gold|Black Gold Series",
    "luxe|Luxe Collection", "limited-edition|Limited Edition", "community-art|Community Art"]) },
  { slug: "pet-animal", title: "Pet & Animal", group: "fun", subcategories: sub([
    "animal-friends|Animal Friends Stories", "dog-lovers|Dog Lovers", "cat-lovers|Cat Lovers", "pet-birthday|Pet Birthday",
    "new-pet|New Pet & Adoption", "rescue-shelter|Rescue & Shelter", "pet-loss|Pet Loss"]) }
];

export const FACETS = {
  emotion: sub(["joy|Joy", "love|Love", "gratitude|Gratitude", "comfort|Comfort", "hope|Hope", "peace|Peace", "humor|Humor", "healing|Healing",
    "apology|Apology", "honesty|Honesty", "encouragement|Encouragement", "pride|Pride", "nostalgia|Nostalgia", "empathy|Empathy",
    "remembrance|Remembrance", "solidarity|Solidarity"]),
  recipient: sub(["anyone|Anyone", "friend|Friend", "partner|Partner", "parent|Parent", "kid|Kid", "sibling|Sibling", "grandparent|Grandparent",
    "aunt-uncle|Aunt or Uncle", "family|Family", "chosen-family|Chosen Family", "caregiver|Caregiver", "coworker|Coworker", "community|Community"]),
  character: sub(["hugs-bears|HUGS Bears", "animal-friends|Animal Friends", "penguins|Penguins", "retro-crew|Retro Crew",
    "illustrated-people|Illustrated People", "scenery|Scenery & Still Life"])
};

// Formats: only "offered" formats can be shown to customers, and only when a public record carries them.
export const FORMATS = [
  { slug: "classic", title: "Classic three-page card", offered: true },
  { slug: "animated", title: "Animated", offered: true },
  { slug: "talking", title: "Talking", offered: false },
  { slug: "musical", title: "Music", offered: true },
  { slug: "cinematic", title: "Cinematic", offered: true },
  { slug: "comedy", title: "Comedy", offered: true },
  { slug: "spoken-word", title: "Spoken word", offered: false },
  { slug: "meditation", title: "Meditation", offered: false },
  { slug: "gif", title: "GIF upload", offered: true, note: "Create Your Own accepts GIF images." },
  { slug: "photo", title: "Photo upload", offered: true, note: "Create Your Own only." },
  { slug: "voice", title: "Voice message", offered: false },
  { slug: "video", title: "Video upload", offered: true, note: "Create Your Own only." },
  { slug: "interactive", title: "Interactive story", offered: true },
  { slug: "memory", title: "Memory book", offered: false },
  { slug: "group", title: "Group signing", offered: false },
  { slug: "invitation", title: "Invitation with RSVP", offered: false },
  { slug: "gift", title: "Gift add-on", offered: false },
  { slug: "collector", title: "Collector edition", offered: false },
  { slug: "multilingual", title: "English or Spanish message", offered: true, note: "Create Your Own message language only; ready cards are English." },
  { slug: "accessible", title: "Accessibility-certified", offered: false, note: "Not claimed until an accessibility audit of every card viewer." },
  { slug: "custom", title: "Custom / personalized", offered: true }
];

export const SHOP_BY = [
  { slug: "occasion", title: "Shop by Occasion" },
  { slug: "emotion", title: "Shop by Emotion" },
  { slug: "recipient", title: "Shop by Recipient" },
  { slug: "character", title: "Shop by Character" },
  { slug: "animated", title: "Exclusive Animated" },
  { slug: "create", title: "Create Your Own" }
];

export const SYNONYMS = {
  bday: ["birthday"], birth: ["birthday"], cumpleanos: ["birthday"], xmas: ["christmas"], navidad: ["christmas"], holidays: ["holiday"],
  turkey: ["thanksgiving"], friendsgiving: ["thanksgiving"], mom: ["parent", "mother"], mother: ["parent"], mama: ["parent"], dad: ["parent"],
  father: ["parent"], papa: ["parent"], grandma: ["grandparent"], grandpa: ["grandparent"], nana: ["grandparent"], auntie: ["aunt"],
  uncle: ["aunt"], bestie: ["friend", "bestie"], bff: ["friend", "bestie"], homie: ["friend"], wife: ["partner"], husband: ["partner"],
  boyfriend: ["partner"], girlfriend: ["partner"], bae: ["partner"], spouse: ["partner"], romance: ["love"], romantic: ["love"],
  sorry: ["apology", "apologies"], apologize: ["apology"], apologise: ["apology"], forgive: ["forgiveness"], thanks: ["gratitude", "thank"],
  thankyou: ["gratitude"], grateful: ["gratitude"], funny: ["humor", "comedy"], lol: ["humor"], joke: ["humor"], hilarious: ["humor"],
  sad: ["comfort"], grief: ["sympathy", "remembrance"], loss: ["sympathy", "remembrance"], died: ["sympathy"], passed: ["sympathy"],
  memorial: ["remembrance"], rip: ["remembrance"], sick: ["get well"], illness: ["get well", "chronic"], hospital: ["get well"],
  anxious: ["anxiety"], stress: ["burnout", "overwhelm"], stressed: ["burnout", "overwhelm"], tired: ["rest", "burnout"], exhausted: ["burnout", "rest"],
  selfcare: ["self-care"], therapy: ["wellness"], lonely: ["loneliness"], alone: ["loneliness"], isolated: ["loneliness"],
  boundary: ["boundaries"], space: ["boundaries"], nc: ["low contact"], lc: ["low contact"], truth: ["truth heals", "honesty"],
  honest: ["honesty"], lie: ["truth heals"], lies: ["truth heals"], evicted: ["housing"], eviction: ["housing"], rent: ["housing"],
  homeless: ["housing"], moving: ["housing", "moving"], hungry: ["hunger"], food: ["hunger"], laidoff: ["job loss"], fired: ["job loss"],
  church: ["faith"], god: ["faith"], jesus: ["faith", "nativity"], pray: ["faith"], prayer: ["faith"], blessed: ["faith"],
  ancestors: ["ancestral"], heritage: ["ancestral", "cultural"], kemet: ["kemetic"], egypt: ["kemetic"], subway: ["nyc", "train"],
  mta: ["nyc", "train"], newyork: ["nyc"], ny: ["nyc"], video: ["animated"], animation: ["animated"], moving_card: ["animated"],
  music: ["musical", "music"], song: ["music"], playlist: ["music"], genz: ["gen z"], slang: ["gen z"], nocap: ["gen z"],
  work: ["coworker", "professional"], boss: ["coworker"], colleague: ["coworker"], caregiving: ["caregiver"], nurse: ["caregiver"],
  bear: ["hugs bears"], bears: ["hugs bears"], penguin: ["penguins"], animals: ["animal"], retro: ["nostalgia", "retro"],
  "80s": ["retro"], "90s": ["retro"], "70s": ["retro"], invite: ["invitation"], rsvp: ["invitation"], custom: ["create your own"],
  personalize: ["create your own"], personalized: ["create your own"], diy: ["create your own"], free: ["free"]
};

// Source collections: where each existing card lives, how it is previewed and the price its page shows today.
export const SOURCES = {
  "winter-hug": { page: "/app/winter-hug.html", deepLink: false, characters: [], formats: ["animated"], availableUntil: "2027-01-02T05:00:00Z" },
  birthday: { page: "/app/birthday-hugs.html", deepLink: "?card={i}&preview=1", characters: ["hugs-bears"], formats: ["classic"] },
  "anytime-hugs": { page: "/app/anytime-hugs.html", deepLink: "?card={i}", characters: ["retro-crew"], formats: ["classic"] },
  "thanksgiving-truth": { page: "/app/thanksgiving-truth.html", deepLink: "?card={i}", characters: ["hugs-bears"], formats: ["classic"] },
  "all-infinity": { page: "/app/all-infinity.html", deepLink: "?card={i}", characters: ["animal-friends"], formats: ["classic"] },
  "gen-z-holiday-hugs": { page: "/app/gen-z-holiday-hugs.html", deepLink: "?card={i}", characters: ["hugs-bears"], formats: ["classic"] },
  christmas: { page: "/app/christmas-2026.html", deepLink: "?card={i}", characters: [], formats: ["classic"] },
  thanksgiving: { page: "/app/thanksgiving-2026.html", deepLink: "?card={i}", characters: [], formats: ["classic"] },
  "thinking-of-you": { page: "/app/thinking-of-you.html", deepLink: "?card={i}&preview=1", characters: ["hugs-bears"], formats: ["classic"] },
  motion: { page: null, characters: ["hugs-bears"], formats: ["animated"] },
  memorial: { page: "/free-911-hugs-card.html", deepLink: false, characters: ["scenery"], formats: ["classic"] },
  "motion-story": { page: "/motion-hug.html", characters: [], formats: ["animated", "musical", "interactive"] }
};

export const PRICE_TIERS = {
  free: "Free", classic: "Classic", "featured-holiday": "Featured holiday", animated: "Signature animated", "legacy-premium": "Existing premium price (kept)"
};

// Displayed price exactly as each existing product page shows it today. Checkout amounts are set by the card app.
export function priceFor(id, now = Date.now()) {
  if (id === "winter-hug:0") return { label: "Free", tier: "free" };
  if (id === "christmas:18") return { label: "$3.33", tier: "featured-holiday" };
  if (id === "memorial:0") return { label: "Free", tier: "free" };
  if (id === "birthday:18") return now < Date.parse("2026-12-26T05:00:00Z") ? { label: "$3.33", tier: "featured-holiday" } : { label: "$4.44", tier: "animated" };
  if (id === "motion:0") return { label: "$3.99", tier: "legacy-premium" };
  if (id === "motion:1") return { label: "$6.99", tier: "legacy-premium" };
  if (id === "motion-story:heres-a-hug-original") return { label: "$6.99", tier: "legacy-premium" };
  return { label: "$2.22", tier: "classic" };
}

// [primary, secondary[], subcategories[], emotions[], recipients[], overrides?]
const T = (p, s, sc, e, r, o = {}) => ({ primary: p, secondary: s, subcategories: sc, emotions: e, recipients: r, ...o });
export const CARD_TAGS = {
  "winter-hug:0": T("holiday", ["mental-emotional-wellness"], ["winter-season", "self-care"], ["peace", "comfort"], ["anyone"]),

  "birthday:0": T("birthday", ["friendship", "comedy-real-talk"], ["funny-birthday", "birthday-friend", "bestie", "birthday-humor"], ["joy", "humor"], ["friend"]),
  "birthday:1": T("birthday", ["gen-z-modern-life", "comedy-real-talk"], ["funny-birthday", "gen-z-slang", "birthday-humor"], ["humor", "joy"], ["friend", "anyone"]),
  "birthday:2": T("birthday", ["friendship", "gen-z-modern-life"], ["birthday-friend", "gen-z-slang"], ["joy", "encouragement"], ["friend"]),
  "birthday:3": T("birthday", ["family-connection"], ["birthday-kids", "kids"], ["joy", "love"], ["kid"]),
  "birthday:4": T("birthday", ["friendship"], ["birthday-long-distance", "long-distance-friends"], ["humor", "love"], ["friend"]),
  "birthday:5": T("birthday", ["friendship"], ["birthday-friend", "bestie"], ["joy"], ["friend"]),
  "birthday:6": T("birthday", ["family-connection"], ["birthday-family", "birthday-parent", "parents"], ["love", "gratitude"], ["parent", "family"]),
  "birthday:7": T("birthday", ["mental-emotional-wellness"], ["birthday-quiet", "rest"], ["comfort", "peace"], ["friend", "anyone"]),
  "birthday:8": T("birthday", ["family-connection", "comedy-real-talk"], ["birthday-family", "siblings", "funny-family", "birthday-humor"], ["humor", "love"], ["sibling", "family"]),
  "birthday:9": T("birthday", ["family-connection", "gratitude-appreciation"], ["birthday-aunt-uncle", "aunts-uncles", "family-appreciation"], ["gratitude", "love"], ["aunt-uncle"]),
  "birthday:10": T("birthday", ["family-connection"], ["birthday-kids", "kids"], ["joy"], ["kid"]),
  "birthday:11": T("birthday", ["friendship"], ["birthday-quiet", "birthday-friend"], ["love", "comfort"], ["friend", "partner"]),
  "birthday:12": T("birthday", ["comedy-real-talk"], ["funny-birthday", "nyc-subway-etiquette", "birthday-humor"], ["humor"], ["friend", "anyone"]),
  "birthday:13": T("birthday", ["gratitude-appreciation", "art-music-collector"], ["funny-birthday", "thank-you", "music-lovers"], ["gratitude", "joy"], ["friend"]),
  "birthday:14": T("birthday", ["gratitude-appreciation"], ["birthday-friend", "friend-appreciation"], ["love", "nostalgia"], ["friend", "family"]),
  "birthday:15": T("birthday", ["gen-z-modern-life", "comedy-real-talk"], ["funny-birthday", "gaming", "birthday-humor"], ["humor", "joy"], ["friend", "kid"]),
  "birthday:16": T("birthday", ["words-i-never-said", "gratitude-appreciation"], ["birthday-friend", "glad-you-exist", "unsaid-thank-you"], ["gratitude", "love"], ["friend", "anyone"]),
  "birthday:17": T("birthday", ["mental-emotional-wellness"], ["birthday-quiet", "rest"], ["peace", "comfort"], ["friend"]),
  "birthday:18": T("birthday", ["holiday"], ["birthday-holiday", "christmas"], ["joy", "love"], ["anyone"], { characters: [], formats: ["animated"] }),

  "anytime-hugs:0": T("everyday", ["ancestral-cultural"], ["good-vibes", "nostalgia-retro", "retro-decades", "black-culture-heritage"], ["peace", "nostalgia"], ["anyone"]),
  "anytime-hugs:1": T("family-connection", ["everyday", "ancestral-cultural"], ["family-traditions", "nostalgia-retro", "retro-decades"], ["nostalgia", "love"], ["family"], { characters: ["hugs-bears"] }),
  "anytime-hugs:2": T("family-connection", ["ancestral-cultural"], ["generations", "generational-legacy", "ancestral-wisdom"], ["love", "gratitude"], ["grandparent", "family"]),
  "anytime-hugs:3": T("self-love-empowerment", ["art-music-collector", "ancestral-cultural"], ["self-worth", "music-lovers", "retro-decades"], ["encouragement", "hope"], ["anyone", "friend"]),
  "anytime-hugs:4": T("everyday", ["mental-emotional-wellness"], ["thinking-of-you", "good-vibes", "self-care"], ["comfort"], ["anyone"]),
  "anytime-hugs:5": T("love-romance", ["everyday"], ["i-love-you", "nostalgia-retro"], ["love", "nostalgia"], ["partner"]),
  "anytime-hugs:6": T("friendship", ["everyday"], ["old-friends", "nostalgia-retro"], ["nostalgia", "joy"], ["friend"]),
  "anytime-hugs:7": T("gratitude-appreciation", ["caregiver", "mental-emotional-wellness"], ["thank-you", "caregiver-appreciation", "rest"], ["gratitude", "comfort"], ["friend", "caregiver"]),
  "anytime-hugs:8": T("love-romance", [], ["partner-appreciation", "i-love-you"], ["love"], ["partner"]),
  "anytime-hugs:9": T("resilience-new-beginnings", ["self-love-empowerment"], ["fresh-start", "confidence"], ["encouragement", "hope"], ["anyone"]),
  "anytime-hugs:10": T("family-connection", ["loneliness-connection"], ["family-far-away", "far-from-home"], ["love"], ["family"]),
  "anytime-hugs:11": T("friendship", ["art-music-collector"], ["old-friends", "music-lovers"], ["nostalgia", "joy"], ["friend", "partner"]),
  "anytime-hugs:12": T("everyday", ["loneliness-connection"], ["checking-in", "checking-in-on-you"], ["empathy", "comfort"], ["friend"]),
  "anytime-hugs:13": T("truth-heals", ["friendship"], ["honest-conversations", "i-hear-you"], ["empathy", "love"], ["friend"]),
  "anytime-hugs:14": T("self-love-empowerment", ["everyday"], ["you-are-enough", "thinking-of-you"], ["love", "encouragement"], ["anyone"]),
  "anytime-hugs:15": T("friendship", ["inclusion-belonging"], ["bestie", "room-at-table"], ["joy", "gratitude"], ["friend"]),
  "anytime-hugs:16": T("friendship", [], ["old-friends"], ["nostalgia", "joy"], ["friend"]),
  "anytime-hugs:17": T("friendship", ["loneliness-connection"], ["long-distance-friends", "far-from-home"], ["nostalgia", "love"], ["friend"]),

  "thanksgiving-truth:0": T("truth-heals", ["relationship-healing", "holiday"], ["accountability", "trust-rebuilding", "thanksgiving"], ["honesty", "hope"], ["family"]),
  "thanksgiving-truth:1": T("truth-heals", ["holiday", "family-connection"], ["truth-at-the-table", "whole-story", "thanksgiving"], ["honesty", "love"], ["family"]),
  "thanksgiving-truth:2": T("words-i-never-said", ["truth-heals", "holiday"], ["apologies", "accountability", "thanksgiving"], ["apology"], ["family", "friend"]),
  "thanksgiving-truth:3": T("truth-heals", ["relationship-healing"], ["i-hear-you", "truth-at-the-table", "listening"], ["honesty"], ["family"]),
  "thanksgiving-truth:4": T("ancestral-cultural", ["truth-heals", "holiday", "inclusion-belonging"], ["indigenous-voices", "whole-story", "thanksgiving", "room-at-table"], ["honesty", "empathy"], ["family", "community"]),
  "thanksgiving-truth:5": T("truth-heals", ["relationship-healing"], ["accountability", "repair-after-conflict"], ["honesty", "hope"], ["family"]),
  "thanksgiving-truth:6": T("relationship-healing", ["holiday", "mental-emotional-wellness"], ["boundaries", "holiday-boundaries", "protect-your-peace"], ["peace"], ["family"]),
  "thanksgiving-truth:7": T("relationship-healing", ["family-connection"], ["boundaries", "asking-for-space", "family-dysfunction"], ["love", "peace"], ["family"]),
  "thanksgiving-truth:8": T("loneliness-connection", ["holiday"], ["empty-chair", "holidays-alone", "thanksgiving"], ["comfort", "empathy"], ["family", "anyone"]),
  "thanksgiving-truth:9": T("comedy-real-talk", ["relationship-healing", "holiday"], ["group-chat", "boundaries", "holiday-comedy"], ["humor", "peace"], ["family", "friend"]),
  "thanksgiving-truth:10": T("relationship-healing", ["mental-emotional-wellness"], ["boundaries", "repair-after-conflict", "protect-your-peace"], ["peace", "honesty"], ["family"]),
  "thanksgiving-truth:11": T("relationship-healing", [], ["reconciliation", "starting-over"], ["hope", "peace"], ["family", "friend"]),
  "thanksgiving-truth:12": T("gratitude-appreciation", ["loneliness-connection"], ["thanks-for-showing-up", "checking-in-on-you"], ["gratitude"], ["friend", "family"]),
  "thanksgiving-truth:13": T("hugs-impact", ["holiday", "inclusion-belonging"], ["kindness", "dignity", "thanksgiving", "room-at-table"], ["empathy", "solidarity"], ["community", "anyone"]),
  "thanksgiving-truth:14": T("words-i-never-said", ["truth-heals"], ["i-should-have-spoken-up", "apologies", "accountability"], ["apology"], ["friend", "family"]),
  "thanksgiving-truth:15": T("gratitude-appreciation", ["truth-heals", "friendship"], ["friend-appreciation", "honest-conversations"], ["gratitude", "honesty"], ["friend"]),
  "thanksgiving-truth:16": T("truth-heals", ["relationship-healing"], ["whole-story", "honest-conversations", "listening"], ["empathy", "honesty"], ["family"]),
  "thanksgiving-truth:17": T("truth-heals", ["relationship-healing"], ["accountability", "trust-rebuilding"], ["hope", "honesty"], ["family"]),

  "all-infinity:0": T("truth-heals", ["comedy-real-talk", "pet-animal"], ["accountability", "sarcastic-sweet", "animal-friends"], ["honesty", "humor"], ["family"]),
  "all-infinity:1": T("relationship-healing", ["truth-heals", "pet-animal"], ["repair-after-conflict", "honest-conversations", "animal-friends"], ["peace", "honesty"], ["family"]),
  "all-infinity:2": T("words-i-never-said", ["relationship-healing", "pet-animal"], ["apologies", "listening", "animal-friends"], ["apology"], ["family", "kid"]),
  "all-infinity:3": T("sympathy-grief-remembrance", ["family-connection", "pet-animal"], ["loss-of-grandparent", "missing-you", "animal-friends"], ["comfort", "remembrance"], ["kid", "family"]),
  "all-infinity:4": T("caregiver", ["family-connection", "pet-animal"], ["family-caregiver", "practical-help", "caregiver-burnout", "animal-friends"], ["gratitude", "empathy"], ["caregiver", "family"]),
  "all-infinity:5": T("words-i-never-said", ["family-connection", "pet-animal"], ["apologies", "siblings", "regret", "animal-friends"], ["apology"], ["kid", "sibling"]),
  "all-infinity:6": T("comedy-real-talk", ["gen-z-modern-life", "relationship-healing", "pet-animal"], ["group-chat", "group-chat-era", "boundaries", "animal-friends"], ["peace", "humor"], ["family"]),
  "all-infinity:7": T("relationship-healing", ["family-connection", "pet-animal"], ["privacy-respect", "family-privacy", "animal-friends"], ["apology"], ["kid"]),
  "all-infinity:8": T("words-i-never-said", ["family-connection", "pet-animal"], ["apologies", "family-dysfunction", "animal-friends"], ["apology"], ["kid", "family"]),
  "all-infinity:9": T("loneliness-connection", ["holiday", "pet-animal"], ["empty-chair", "holidays-alone", "animal-friends"], ["comfort"], ["family"]),
  "all-infinity:10": T("words-i-never-said", ["truth-heals", "pet-animal"], ["i-should-have-spoken-up", "apologies", "animal-friends"], ["apology"], ["family", "friend"]),
  "all-infinity:11": T("relationship-healing", ["pet-animal"], ["asking-for-space", "boundaries", "animal-friends"], ["apology", "peace"], ["family", "friend"]),
  "all-infinity:12": T("relationship-healing", ["words-i-never-said", "pet-animal"], ["privacy-respect", "apologies", "animal-friends"], ["apology"], ["family"]),
  "all-infinity:13": T("truth-heals", ["relationship-healing", "pet-animal"], ["trust-rebuilding", "accountability", "animal-friends"], ["apology", "hope"], ["anyone"]),
  "all-infinity:14": T("caregiver", ["pet-animal"], ["practical-help", "caregiver-appreciation", "animal-friends"], ["empathy"], ["caregiver", "friend"]),
  "all-infinity:15": T("mental-emotional-wellness", ["relationship-healing", "pet-animal"], ["overwhelm", "repair-after-conflict", "animal-friends"], ["honesty", "peace"], ["family"]),
  "all-infinity:16": T("words-i-never-said", ["friendship", "pet-animal"], ["apologies", "regret", "friend-apology", "animal-friends"], ["apology"], ["friend"]),
  "all-infinity:17": T("self-love-empowerment", ["resilience-new-beginnings", "pet-animal"], ["proud-of-you", "hard-year", "animal-friends"], ["pride", "encouragement"], ["anyone", "kid"]),

  "gen-z-holiday-hugs:0": T("gen-z-modern-life", ["holiday", "love-romance"], ["gen-z-slang", "winter-season", "i-love-you"], ["love", "joy"], ["partner", "friend"]),
  "gen-z-holiday-hugs:1": T("gen-z-modern-life", ["holiday", "friendship"], ["gen-z-slang", "winter-season", "bestie"], ["joy", "love"], ["friend"]),
  "gen-z-holiday-hugs:2": T("gratitude-appreciation", ["gen-z-modern-life", "holiday"], ["thank-you", "gen-z-slang", "winter-season"], ["gratitude"], ["friend", "anyone"]),
  "gen-z-holiday-hugs:3": T("gen-z-modern-life", ["friendship", "self-love-empowerment"], ["gen-z-slang", "bestie", "proud-of-you"], ["pride"], ["friend"]),
  "gen-z-holiday-hugs:4": T("family-connection", ["holiday"], ["kids", "winter-season"], ["joy"], ["kid"]),
  "gen-z-holiday-hugs:5": T("loneliness-connection", ["holiday"], ["far-from-home", "holidays-alone", "winter-season"], ["love", "comfort"], ["anyone", "family"]),
  "gen-z-holiday-hugs:6": T("loneliness-connection", ["holiday", "mental-emotional-wellness"], ["holidays-alone", "checking-in-on-you", "self-care"], ["comfort"], ["anyone"]),
  "gen-z-holiday-hugs:7": T("everyday", ["gen-z-modern-life", "holiday"], ["plans-together", "gen-z-slang"], ["love"], ["friend", "family"]),
  "gen-z-holiday-hugs:8": T("humanitarian-global-peace", ["hugs-impact"], ["climate", "planet"], ["hope", "solidarity"], ["community"]),
  "gen-z-holiday-hugs:9": T("hugs-impact", ["work-professional", "resilience-new-beginnings", "gen-z-modern-life"], ["working-families", "shift-workers", "cost-of-living", "hard-year"], ["empathy", "solidarity"], ["friend", "coworker"]),
  "gen-z-holiday-hugs:10": T("humanitarian-global-peace", ["hugs-impact"], ["children-in-crisis", "children-wellbeing"], ["empathy", "solidarity"], ["community"]),
  "gen-z-holiday-hugs:11": T("humanitarian-global-peace", ["relationship-healing", "inclusion-belonging"], ["empathy-over-ego", "listening", "you-belong"], ["empathy", "apology"], ["anyone"], { characters: ["hugs-bears", "illustrated-people"] }),
  "gen-z-holiday-hugs:12": T("mental-emotional-wellness", ["get-well-recovery"], ["okay-not-okay", "healing-time"], ["comfort", "healing"], ["friend"]),
  "gen-z-holiday-hugs:13": T("gratitude-appreciation", ["hugs-impact", "gen-z-modern-life"], ["kindness-remembered", "kindness", "gen-z-slang"], ["gratitude"], ["friend"]),
  "gen-z-holiday-hugs:14": T("mental-emotional-wellness", ["gen-z-modern-life", "relationship-healing"], ["protect-your-peace", "soft-life", "group-chat-era", "boundaries"], ["peace"], ["friend"]),
  "gen-z-holiday-hugs:15": T("hugs-impact", ["resilience-new-beginnings"], ["housing", "dignity", "housing-loss"], ["empathy", "solidarity"], ["anyone", "community"]),
  "gen-z-holiday-hugs:16": T("mental-emotional-wellness", [], ["rest", "burnout", "self-care"], ["comfort", "peace"], ["friend", "anyone"]),
  "gen-z-holiday-hugs:17": T("hugs-impact", ["loneliness-connection"], ["hunger", "dignity", "isolation"], ["empathy", "solidarity"], ["community", "anyone"]),

  "christmas:0": T("holiday", ["comedy-real-talk", "family-connection"], ["christmas", "holiday-humor", "holiday-comedy", "funny-family"], ["humor"], ["family"], { characters: ["penguins"], formats: ["classic", "animated"] }),
  "christmas:1": T("holiday", ["mental-emotional-wellness"], ["christmas", "self-care"], ["peace"], ["anyone"], { characters: ["scenery"] }),
  "christmas:2": T("holiday", ["gratitude-appreciation", "hugs-impact"], ["christmas", "grateful-season", "kindness", "give-a-hug"], ["gratitude"], ["family", "community"], { characters: ["illustrated-people"] }),
  "christmas:3": T("faith-spiritual", ["holiday"], ["christian-faith", "nativity", "prayers-blessings", "christmas"], ["hope", "peace"], ["anyone"], { characters: ["illustrated-people"] }),
  "christmas:4": T("holiday", ["love-romance", "family-connection"], ["christmas", "i-love-you", "family-love"], ["love"], ["family", "partner"], { characters: ["hugs-bears"] }),
  "christmas:5": T("holiday", ["hugs-impact", "pet-animal"], ["christmas", "kindness", "animal-friends"], ["love"], ["anyone"], { characters: ["animal-friends"] }),
  "christmas:6": T("holiday", ["comedy-real-talk", "family-connection", "pet-animal"], ["christmas", "holiday-humor", "funny-family", "animal-friends"], ["humor", "love"], ["family"], { characters: ["animal-friends"] }),
  "christmas:7": T("sympathy-grief-remembrance", ["holiday"], ["holiday-grief", "missing-you", "christmas"], ["remembrance", "comfort"], ["anyone"], { characters: ["scenery"] }),
  "christmas:8": T("mental-emotional-wellness", ["holiday", "get-well-recovery"], ["christmas", "healing-time", "self-care"], ["healing", "comfort"], ["anyone"], { characters: ["hugs-bears"] }),
  "christmas:9": T("mental-emotional-wellness", ["holiday"], ["okay-not-okay", "christmas", "holiday-grief"], ["comfort"], ["anyone"], { characters: ["penguins"] }),
  "christmas:10": T("resilience-new-beginnings", ["holiday", "self-love-empowerment"], ["look-how-far", "christmas", "proud-of-you"], ["hope", "pride"], ["anyone"], { characters: ["animal-friends"] }),
  "christmas:11": T("family-connection", ["holiday", "inclusion-belonging", "pet-animal"], ["blended-family", "christmas", "multicultural-families", "animal-friends"], ["love"], ["family"], { characters: ["animal-friends"] }),
  "christmas:12": T("family-connection", ["holiday"], ["family-love", "family-far-away", "christmas"], ["love", "gratitude"], ["family"], { characters: ["illustrated-people"] }),
  "christmas:13": T("faith-spiritual", ["holiday"], ["nativity", "christian-faith", "christmas"], ["hope", "joy"], ["anyone"], { characters: ["illustrated-people"] }),
  "christmas:14": T("mental-emotional-wellness", ["holiday", "get-well-recovery"], ["christmas", "rest", "healing-time"], ["peace", "healing"], ["anyone"], { characters: ["scenery"] }),
  "christmas:15": T("family-connection", ["holiday"], ["chosen-family", "family-love", "christmas"], ["love", "gratitude"], ["family", "chosen-family"], { characters: ["hugs-bears"] }),
  "christmas:16": T("holiday", ["family-connection"], ["christmas", "family-love"], ["joy"], ["anyone", "family"], { characters: ["illustrated-people"] }),
  "christmas:17": T("holiday", [], ["christmas"], ["love"], ["anyone"], { kind: "create", formats: ["custom"] }),
  "christmas:18": T("holiday", ["mental-emotional-wellness", "family-connection"], ["christmas", "holiday-grief", "okay-not-okay"], ["comfort", "love"], ["anyone", "family"], { characters: ["illustrated-people"] }),

  "thanksgiving:0": T("holiday", ["comedy-real-talk", "pet-animal"], ["thanksgiving", "holiday-humor", "holiday-comedy", "animal-friends"], ["humor"], ["family"], { characters: ["animal-friends"] }),
  "thanksgiving:1": T("holiday", ["gratitude-appreciation", "comedy-real-talk"], ["thanksgiving", "grateful-season", "holiday-comedy"], ["gratitude", "joy"], ["anyone"], { characters: ["animal-friends"] }),
  "thanksgiving:2": T("comedy-real-talk", ["holiday", "pet-animal"], ["holiday-comedy", "thanksgiving", "animal-friends"], ["humor"], ["family"], { characters: ["animal-friends"] }),
  "thanksgiving:3": T("gratitude-appreciation", ["holiday", "family-connection"], ["family-appreciation", "thanksgiving", "family-love"], ["gratitude"], ["family"], { characters: ["illustrated-people"] }),
  "thanksgiving:4": T("relationship-healing", ["holiday", "family-connection"], ["reconciliation", "thanksgiving", "family-reunion"], ["hope"], ["family"], { characters: ["illustrated-people"] }),
  "thanksgiving:5": T("family-connection", ["holiday"], ["family-dysfunction", "thanksgiving"], ["gratitude", "humor"], ["family"], { characters: ["illustrated-people"] }),
  "thanksgiving:6": T("family-connection", ["holiday", "inclusion-belonging"], ["blended-family", "family-traditions", "thanksgiving", "multicultural-families"], ["love", "joy"], ["family"], { characters: ["illustrated-people"] }),
  "thanksgiving:7": T("family-connection", ["inclusion-belonging", "holiday", "friendship"], ["chosen-family", "you-belong", "friendsgiving", "thanksgiving"], ["gratitude", "love"], ["chosen-family", "friend"], { characters: ["illustrated-people"] }),
  "thanksgiving:8": T("loneliness-connection", ["holiday", "family-connection"], ["far-from-home", "family-far-away", "thanksgiving"], ["love"], ["family", "friend"], { characters: ["illustrated-people"] }),
  "thanksgiving:9": T("mental-emotional-wellness", ["holiday"], ["protect-your-peace", "holiday-boundaries", "thanksgiving"], ["peace"], ["anyone"], { characters: ["scenery"] }),
  "thanksgiving:10": T("relationship-healing", ["holiday", "self-love-empowerment"], ["boundaries", "boundaries-for-me", "holiday-boundaries"], ["peace", "encouragement"], ["anyone"], { characters: ["scenery"] }),
  "thanksgiving:11": T("relationship-healing", ["holiday", "family-connection"], ["low-contact", "holiday-boundaries", "family-dysfunction"], ["peace"], ["anyone"], { characters: ["illustrated-people"] }),
  "thanksgiving:12": T("sympathy-grief-remembrance", ["holiday"], ["holiday-grief", "memorial-remembrance", "missing-you", "thanksgiving"], ["remembrance", "comfort"], ["anyone"], { characters: ["scenery"] }),
  "thanksgiving:13": T("mental-emotional-wellness", ["inclusion-belonging", "holiday"], ["anxiety", "anxious-welcome", "thanksgiving"], ["comfort"], ["anyone"], { characters: ["hugs-bears"] }),
  "thanksgiving:14": T("relationship-healing", ["mental-emotional-wellness"], ["forgiveness", "self-care"], ["healing", "peace"], ["anyone"], { characters: ["scenery"] }),
  "thanksgiving:15": T("gratitude-appreciation", ["mental-emotional-wellness", "friendship"], ["thanks-for-listening", "friend-appreciation"], ["gratitude", "empathy"], ["friend"], { characters: ["illustrated-people"] }),
  "thanksgiving:16": T("resilience-new-beginnings", ["self-love-empowerment", "holiday"], ["growth", "proud-of-you", "thanksgiving"], ["pride", "hope"], ["anyone"], { characters: ["scenery"] }),
  "thanksgiving:17": T("resilience-new-beginnings", ["holiday"], ["fresh-start", "new-chapter", "thanksgiving"], ["hope"], ["anyone"], { characters: ["scenery"] }),

  "thinking-of-you:0": T("comedy-real-talk", ["family-connection", "mental-emotional-wellness"], ["group-chat", "family-dysfunction", "protect-your-peace"], ["humor", "peace"], ["friend", "sibling"]),
  "thinking-of-you:1": T("truth-heals", ["relationship-healing"], ["believing-you", "lies-cut-truth-heals", "boundaries"], ["empathy", "comfort"], ["friend"]),
  "thinking-of-you:2": T("truth-heals", ["family-connection"], ["i-hear-you", "lies-cut-truth-heals", "family-dysfunction"], ["empathy", "honesty"], ["family", "sibling"]),
  "thinking-of-you:3": T("truth-heals", ["relationship-healing", "comedy-real-talk"], ["lies-cut-truth-heals", "privacy-respect", "social-discord"], ["empathy", "humor"], ["friend"]),
  "thinking-of-you:4": T("comedy-real-talk", ["gen-z-modern-life"], ["cost-of-living-laughs", "cost-of-living", "adulting"], ["humor"], ["friend"]),
  "thinking-of-you:5": T("truth-heals", ["mental-emotional-wellness"], ["honest-conversations", "lies-cut-truth-heals", "self-care"], ["comfort"], ["friend"]),
  "thinking-of-you:6": T("words-i-never-said", ["truth-heals"], ["apologies", "i-should-have-spoken-up", "lies-cut-truth-heals"], ["apology"], ["friend", "family"]),
  "thinking-of-you:7": T("relationship-healing", ["mental-emotional-wellness"], ["boundaries", "protect-your-peace"], ["comfort", "peace"], ["friend"]),
  "thinking-of-you:8": T("relationship-healing", ["loneliness-connection"], ["asking-for-space", "checking-in-on-you"], ["love", "peace"], ["friend", "family"]),
  "thinking-of-you:9": T("comedy-real-talk", ["work-professional", "mental-emotional-wellness"], ["adulting", "shift-workers", "burnout"], ["humor"], ["friend"]),
  "thinking-of-you:10": T("truth-heals", ["loneliness-connection", "comedy-real-talk"], ["lies-cut-truth-heals", "checking-in-on-you", "group-chat", "social-discord"], ["empathy"], ["friend"]),
  "thinking-of-you:11": T("resilience-new-beginnings", ["hugs-impact", "loneliness-connection"], ["housing-loss", "housing", "checking-in-on-you"], ["comfort", "solidarity"], ["friend"]),
  "thinking-of-you:12": T("friendship", ["comedy-real-talk", "loneliness-connection"], ["friend-checkin", "adulting", "reconnecting"], ["humor", "love"], ["friend"]),
  "thinking-of-you:13": T("inclusion-belonging", ["comedy-real-talk", "mental-emotional-wellness"], ["sensory-friendly", "neurodivergent", "social-discord", "overwhelm"], ["empathy", "humor"], ["friend", "family"]),
  "thinking-of-you:14": T("words-i-never-said", ["family-connection", "inclusion-belonging"], ["apologies", "you-belong"], ["apology"], ["family", "friend"]),
  "thinking-of-you:15": T("caregiver", ["comedy-real-talk", "work-professional"], ["practical-help", "caregiver-burnout", "workplace-burnout"], ["empathy", "humor"], ["caregiver", "friend"]),
  "thinking-of-you:16": T("words-i-never-said", ["relationship-healing"], ["apologies", "listening"], ["apology"], ["partner", "friend", "family"]),
  "thinking-of-you:17": T("relationship-healing", ["family-connection", "everyday"], ["reconciliation", "family-traditions", "plans-together"], ["hope", "nostalgia"], ["family"]),

  "motion:0": T("celebration", ["love-romance"], ["anniversary", "anniversary-love"], ["love", "joy"], ["partner"], { page: "/anniversary-motion.html" }),
  "motion:1": T("everyday", ["comedy-real-talk"], ["nyc-love", "just-because", "nyc-subway-etiquette"], ["joy"], ["anyone", "friend"], { page: "/nyc-ride-hugs-card.html", formats: ["animated", "cinematic"] }),
  "memorial:0": T("sympathy-grief-remembrance", ["community-heroes"], ["911-remembrance", "memorial-remembrance", "911-heroes"], ["remembrance", "solidarity"], ["community"]),
  "motion-story:heres-a-hug-original": T("everyday", ["art-music-collector"], ["thinking-of-you", "music-cards"], ["love", "comfort"], ["anyone"])
};

// Here’s a Hug is paused; its taxonomy tags stay reserved for a future return.
export const SUPPLEMENTAL_CARDS = [];
// Motion-story slugs that are the same product as a catalog record (not counted twice).
export const MOTION_STORY_ALIASES = { "anniversary-motion": "motion:0", "heres-a-hug-original": "motion-story:heres-a-hug-original" };

// Create Your Own paths (services, not ready-to-send inventory).
export const CREATE_YOUR_OWN = [
  { id: "create:studio", title: "Create Your Own HUGS Card", url: "/app/create-card.html", price: null,
    description: "Add your own photo, video, GIF images, music you own and a message in English or Spanish.", formats: ["custom", "photo", "video", "gif", "musical", "multilingual"] },
  { id: "christmas:17", title: "Create Your Own Christmas HUG", url: "/app/christmas-2026.html?card=17", price: "$2.22",
    description: "Write your own Christmas message on the three-page HUG.", formats: ["custom"] },
  { id: "create:personalized", title: "Make it personal", url: "/personalized-hugs-card.html", price: "$16.99",
    description: "Names, a message and a HUG made for someone special.", formats: ["custom"] },
  { id: "create:custom", title: "Your idea, a HUG", url: "/contact.html?type=custom-hug#request", price: "From $39",
    description: "Request a custom card design from a HUGSLinks artist.", formats: ["custom"] }
];

export const collectionBySlug = slug => COLLECTIONS.find(c => c.slug === slug);

export function previewUrlFor(id, tags = CARD_TAGS[id]) {
  if (tags?.page) return tags.page;
  const [source, index] = id.split(":");
  const config = SOURCES[source];
  if (!config?.page) return null;
  return config.deepLink ? config.page + config.deepLink.replace("{i}", index) : config.page;
}

// Merge the existing catalog (titles/artwork) with taxonomy tags. One record per card.
export function buildRecords(catalogCollections, now = Date.now()) {
  const records = [];
  const unmapped = [];
  const add = (id, design) => {
    if (design.ownerTestOnly === true) return;
    const tags = CARD_TAGS[id];
    if (!tags) { unmapped.push({ id, title: design.title }); return; }
    const source = id.split(":")[0];
    const config = SOURCES[source] || {};
    const formats = [...new Set([...(tags.formats || config.formats || ["classic"]),
      ...(tags.primary === "comedy-real-talk" || tags.secondary.includes("comedy-real-talk") ? ["comedy"] : [])])];
    const price = priceFor(id, now);
    const available = !config.availableUntil || now < Date.parse(config.availableUntil);
    records.push({
      id, title: design.title, cover: design.cover, description: design.description || design.wish || "",
      previewUrl: design.previewUrl || previewUrlFor(id, tags), kind: tags.kind || "ready", available,
      price: price.label, priceTier: price.tier, primary: tags.primary, secondary: tags.secondary,
      collections: [tags.primary, ...tags.secondary], subcategories: tags.subcategories, emotions: tags.emotions,
      recipients: tags.recipients, characters: tags.characters || config.characters || [], formats,
      animated: formats.includes("animated")
    });
  };
  for (const collection of catalogCollections) collection.cards.forEach((design, index) => add(collection.id + ":" + index, design));
  for (const card of SUPPLEMENTAL_CARDS) add(card.id, card);
  return { records, unmapped };
}

export function collectionCounts(records) {
  const ready = records.filter(r => r.kind === "ready" && r.available);
  return COLLECTIONS.map(c => ({
    slug: c.slug, title: c.title, group: c.group, featured: !!c.featured,
    primary: ready.filter(r => r.primary === c.slug).length,
    total: ready.filter(r => r.collections.includes(c.slug)).length,
    subcategories: c.subcategories.map(s => ({ ...s, count: ready.filter(r => r.collections.includes(c.slug) && r.subcategories.includes(s.slug)).length }))
  }));
}

const normalize = value => String(value || "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[’']/g, "");
export function expandQuery(query) {
  return normalize(query).split(/[^a-z0-9-]+/).filter(Boolean).map(word => [word, ...(SYNONYMS[word] || []).map(normalize)]);
}
export function searchText(record) {
  const label = (list, facet) => list.map(slug => (facet.find(f => f.slug === slug)?.title || slug) + " " + slug.replace(/-/g, " "));
  const collections = record.collections || [record.primary, ...(record.secondary || [])];
  const subs = collections.flatMap(c => collectionBySlug(c)?.subcategories || []).filter(s => record.subcategories.includes(s.slug));
  return normalize([record.title, record.description, ...collections.map(c => collectionBySlug(c)?.title || c),
    ...subs.map(s => s.title + " " + s.slug.replace(/-/g, " ")), ...label(record.emotions, FACETS.emotion),
    ...label(record.recipients, FACETS.recipient), ...label(record.characters, FACETS.character),
    ...record.formats.map(f => FORMATS.find(x => x.slug === f)?.title || f)].join(" "));
}
export function matchesQuery(record, query) {
  const groups = expandQuery(query);
  if (!groups.length) return true;
  const text = record._search || (record._search = searchText(record));
  return groups.every(options => options.some(option => text.includes(option)));
}

// Admin gap report. Proposed target: 18 cards per priority collection (Faith + Ancestral share one target).
export function gapReport(records, unmapped = []) {
  const ready = records.filter(r => r.kind === "ready");
  const counts = collectionCounts(records);
  const targets = [];
  const seen = new Set();
  for (const c of COLLECTIONS.filter(c => c.target)) {
    const key = c.targetGroup || c.slug;
    if (seen.has(key)) continue;
    seen.add(key);
    const members = c.targetGroup ? COLLECTIONS.filter(x => x.targetGroup === key).map(x => x.slug) : [c.slug];
    const qualifying = ready.filter(r => r.collections.some(slug => members.includes(slug)));
    const primary = ready.filter(r => members.includes(r.primary));
    targets.push({ key, title: members.map(m => collectionBySlug(m).title).join(" / "), target: c.target,
      qualifying: qualifying.length, primary: primary.length, gap: Math.max(0, c.target - qualifying.length) });
  }
  return {
    version: TAXONOMY_VERSION,
    draftBacklog: draftBacklog(targets, counts),
    totals: { records: records.length, ready: ready.length, create: records.length - ready.length,
      animated: ready.filter(r => r.animated).length, unmapped: unmapped.length },
    collections: counts.map(c => ({ ...c, status: c.total ? "live" : "coming-soon",
      emptySubcategories: c.subcategories.filter(s => !s.count).map(s => s.slug) })),
    targets,
    untaggedCharacters: ready.filter(r => !r.characters.length).map(r => ({ id: r.id, title: r.title })),
    formats: FORMATS.map(f => ({ ...f, records: records.filter(r => r.formats.includes(f.slug)).length })),
    priceTiers: Object.keys(PRICE_TIERS).map(tier => ({ tier, title: PRICE_TIERS[tier], records: records.filter(r => r.priceTier === tier).length })),
    unmapped
  };
}

// Draft production backlog for the 18-card targets. These are planning slots only: no artwork,
// no copy, no price and never shown to customers or counted as inventory. Slots go to the
// subcategories with the fewest existing cards first.
export const CHARACTER_GUIDANCE = {
  "hugs-impact": "Characters optional. No bear required; real-world, illustrated-people or scenery art preferred.",
  "faith-spiritual": "Characters optional. No bear required; respectful symbolic or illustrated-people art.",
  "ancestral-cultural": "Characters optional. No bear required; culturally grounded art reviewed by the owner.",
  "art-music-collector": "Characters optional. No bear required; artist-led work.",
  default: "Approved original characters may be used: Moma & Poppa Bear, HUGS Bear, Turkey / Jive Turkey, Penguins, optional Meditating Sunshine."
};
export function draftBacklog(targets, counts) {
  const slots = [];
  for (const target of targets.filter(t => t.gap > 0)) {
    const members = COLLECTIONS.filter(c => (c.targetGroup || c.slug) === target.key);
    const subs = members.flatMap(c => counts.find(x => x.slug === c.slug).subcategories.map(s => ({ collection: c.slug, ...s })))
      .sort((a, b) => a.count - b.count);
    for (let i = 0; i < target.gap; i++) {
      const sub = subs[i % subs.length];
      slots.push({ id: "draft:" + target.key + ":" + String(i + 1).padStart(2, "0"), target: target.key, collection: sub.collection,
        subcategory: sub.slug, subcategoryTitle: sub.title, existingInSubcategory: sub.count,
        characters: CHARACTER_GUIDANCE[sub.collection] || CHARACTER_GUIDANCE.default,
        status: "draft-backlog", artwork: null, purchasable: false });
    }
  }
  return slots;
}
