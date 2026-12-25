// One featured animation slot per main category. A selected still is a production
// candidate, never an animated product until its public card actually has video.
export const ANIMATION_POLICY = Object.freeze({
  version: 1,
  featuredPerCategory: 1,
  insideDurationSeconds: 8,
  buyerUpgrade: 'paid-quote-before-checkout',
  automaticGenerationEnabled: false
});

export const FEATURED_ANIMATION_CANDIDATES = Object.freeze({
  birthday: 'birthday:18',
  holiday: 'christmas:0',
  celebration: 'motion:0',
  everyday: 'motion:1',
  'gratitude-appreciation': 'thanksgiving-truth:12',
  'love-romance': 'anytime-hugs:8',
  friendship: 'anytime-hugs:11',
  'family-connection': 'anytime-hugs:2',
  'truth-heals': 'anytime-hugs:13',
  'words-i-never-said': 'thanksgiving-truth:14',
  'relationship-healing': 'thanksgiving-truth:11',
  'loneliness-connection': 'all-infinity:9',
  'get-well-recovery': 'gen-z-holiday-hugs:12',
  'mental-emotional-wellness': 'gen-z-holiday-hugs:14',
  caregiver: 'all-infinity:14',
  'sympathy-grief-remembrance': 'thanksgiving:12',
  'resilience-new-beginnings': 'anytime-hugs:9',
  'self-love-empowerment': 'anytime-hugs:14',
  'faith-spiritual': 'christmas:3',
  'ancestral-cultural': 'thanksgiving-truth:4',
  'hugs-impact': 'gen-z-holiday-hugs:15',
  'humanitarian-global-peace': 'gen-z-holiday-hugs:10',
  'community-heroes': 'memorial:0',
  'inclusion-belonging': 'thinking-of-you:13',
  'comedy-real-talk': 'thinking-of-you:0',
  'gen-z-modern-life': 'gen-z-holiday-hugs:0',
  'work-professional': 'gen-z-holiday-hugs:9',
  'invitations-announcements': null,
  'art-music-collector': 'birthday:13',
  'pet-animal': 'all-infinity:1'
});

export function animationRequestUrl(cardId) {
  const query = new URLSearchParams({ type: 'animate-ready-card', card: cardId });
  return '/contact.html?' + query + '#request';
}

export function animationUpgradeFor(card) {
  if (card.animated || card.kind && card.kind !== 'ready' || card.available === false) return null;
  return {
    mode: 'request-quote', paid: true, priceCents: null,
    requestUrl: animationRequestUrl(card.id),
    label: 'Request animation',
    disclosure: 'Paid upgrade. We confirm the extra price and delivery time before payment.'
  };
}

export function categoryAnimationPlan(categories, cards) {
  return categories.map(category => {
    const candidateId = FEATURED_ANIMATION_CANDIDATES[category.slug] || null;
    const card = cards.find(card => card.id === candidateId &&
      (card.primary === category.slug || card.secondary.includes(category.slug)));
    return {
      category: category.slug, title: category.title, candidateId: card?.id || null,
      candidateTitle: card?.title || null,
      status: !card ? 'design-needed' : card.animated ? 'ready' : 'animation-needed',
      featuredCardId: card?.animated ? card.id : null,
      previewUrl: card?.previewUrl || null
    };
  });
}
