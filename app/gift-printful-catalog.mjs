// Supplier catalog mapping only. This file contains no checkout or fulfillment code.
export const printfulCatalog=Object.freeze({
  mug:Object.freeze({productId:19,name:"White Glossy Mug · 11 oz",color:"White",placement:"default",technique:"Sublimation",variants:Object.freeze({standard:1320}),catalogUrl:"https://www.printful.com/custom/products/all/white-glossy-mug",blankImage:"https://files.cdn.printful.com/products/19/1320_1663762583.jpg"}),
  tee:Object.freeze({productId:71,name:"Bella + Canvas 3001 Unisex Tee",color:"White",placement:"front",technique:"DTG",variants:Object.freeze({S:4011,M:4012,L:4013,XL:4014,"2XL":4015}),catalogUrl:"https://www.printful.com/custom/mens/t-shirts/unisex-staple-t-shirt-bella-canvas-3001",blankImage:"https://files.cdn.printful.com/products/71/4011_1752236284.jpg"})
});
const item=(key,size)=>Object.freeze({key,variantId:printfulCatalog[key].variants[size]});
export function printfulItems(packageId,size){
 if(packageId==="little-hug" && size===undefined)return [item("mug","standard")];
 if(!["wear-a-hug","warm-hug"].includes(packageId) || typeof size!=="string" || !Object.hasOwn(printfulCatalog.tee.variants,size))return null;
 const tee=item("tee",size);
 return packageId==="wear-a-hug"?[tee]:[tee,item("mug","standard")];
}
