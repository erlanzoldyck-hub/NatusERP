export type AffiliateMarketplace = "shopee" | "blibli" | "lazada";

export const affiliateAccounts: Record<AffiliateMarketplace,{affiliateId:string;label:string;generatorReady:boolean}> = {
  shopee:{affiliateId:"11393331057",label:"Shopee",generatorReady:true},
  blibli:{affiliateId:"6a7b694de0bc110921e8e46a",label:"Blibli",generatorReady:true},
  lazada:{affiliateId:"493630302",label:"Lazada",generatorReady:true}
};

const domains:Record<AffiliateMarketplace,string[]> = {
  shopee:["shopee.co.id","s.shopee.co.id","shope.ee"],
  blibli:["blibli.com","s.blibli.com"],
  lazada:["lazada.co.id","s.lazada.co.id"]
};

export function resolveAffiliateMarketplace(raw:string){
  if(typeof raw!=="string"||raw.length>4096) return null;
  let url:URL;
  try{url=new URL(/^https?:\/\//i.test(raw.trim())?raw.trim():"https://"+raw.trim())}catch{return null}
  if(url.protocol!=="https:"&&url.protocol!=="http:")return null;
  if(url.username||url.password||!url.hostname)return null;
  const host=url.hostname.toLowerCase().replace(/^www\./,"");
  const marketplace=(Object.keys(domains) as AffiliateMarketplace[]).find(key=>domains[key].some(domain=>host===domain||host.endsWith("."+domain)));
  if(!marketplace)return null;
  return {marketplace,url:url.toString(),...affiliateAccounts[marketplace]};
}