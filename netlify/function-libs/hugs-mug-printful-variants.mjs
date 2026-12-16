// Store 18621017 only: verified in the live read-only Printful preflight.
export const HUGS_MUG_VARIANTS = Object.freeze({
 'hugs-mug:white:11-oz':Object.freeze({productId:505542132,catalogVariantId:1320,externalId:'hugslinks-comfort-mug-v1-s',
   placement:'default',file:'HUGSLinks-Printful-11oz-Mug-Wrap.png',fileId:1135714435}),
 'fluff-mug:white:11-oz':Object.freeze({productId:509533925,catalogVariantId:1320,externalId:'6b22dabba3ff25',
   placement:'default',file:'4c8ae3829be3d157755487cd6f09d494.png',fileId:1034199838})
});
export function withVerifiedMugs(variants,storeId){
 return storeId===18621017?{...variants,...HUGS_MUG_VARIANTS}:variants;
}
