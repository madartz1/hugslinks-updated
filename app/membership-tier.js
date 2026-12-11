(() => {
 const tiers=Object.freeze({
  gold:Object.freeze({key:"gold",en:"Gold Original Founding Member",es:"Miembro fundador original de oro",art:"/assets/membership-gold-333.webp"}),
  silver:Object.freeze({key:"silver",en:"Silver Club Member",es:"Miembro del club de plata",art:"/assets/membership-silver-club-3333.webp"})
 });
 window.HugsMemberTier=Object.freeze({
  fromNumber(number){
   if(!Number.isSafeInteger(number)||number<1||number>3333)return null;
   return Object.freeze({...tiers[number<=333?"gold":"silver"],number:String(number).padStart(4,"0")});
  }
 });
})();
