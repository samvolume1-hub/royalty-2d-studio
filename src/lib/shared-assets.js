export function upsertSharedCharacterAsset(collection,value){
 if(!value||typeof value!=='object')return Array.isArray(collection)?collection:[];
 const id=String(value.id||'').slice(0,100),name=String(value.name||'').slice(0,48),svg=String(value.svg||'').slice(0,500000);
 if(!id||!name||!svg.startsWith('<svg')||!svg.includes('</svg>'))return Array.isArray(collection)?collection:[];
 const asset={id,name,prompt:String(value.prompt||'').slice(0,1200),style:String(value.style||'').slice(0,20),view:String(value.view||'').slice(0,12),svg,updatedAt:String(value.updatedAt||'').slice(0,40)};
 if(value.rig&&value.rig.format==='royalty2d-skeleton'&&Array.isArray(value.rig.bones))asset.rig=value.rig;
 const items=Array.isArray(collection)?collection.filter(x=>x&&typeof x.id==='string'):[];
 const index=items.findIndex(x=>x.id===id);
 if(index<0)items.unshift(asset);else items[index]={...items[index],...asset,rig:asset.rig||items[index].rig};
 return items.slice(0,100);
}
export function sharedCharacterById(items,id){return (Array.isArray(items)?items:[]).find(x=>x.id===id)||null;}
