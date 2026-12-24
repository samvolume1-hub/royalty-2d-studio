const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const clone=value=>Array.isArray(value)?value.map(clone):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,clone(v)])):value;
const normalizeAngle=value=>{let angle=finite(value);while(angle>180)angle-=360;while(angle< -180)angle+=360;return angle;};

export function createSkeletonRig({id='rig',name='Untitled rig',bones=[],version=1}={}){
 const source=Array.isArray(bones)?bones.slice(0,512):[];
 const normalized=source.map((bone,index)=>({
  id:String(bone?.id||'bone-'+index).slice(0,100),
  name:String(bone?.name||bone?.id||'Bone '+(index+1)).slice(0,100),
  parent:bone?.parent==null?null:String(bone.parent),
  length:clamp(finite(bone?.length,1),0,100000),
  local:{
   x:finite(bone?.local?.x),y:finite(bone?.local?.y),
   rotation:normalizeAngle(bone?.local?.rotation),
   scaleX:clamp(finite(bone?.local?.scaleX,1),0.001,100),
   scaleY:clamp(finite(bone?.local?.scaleY,1),0.001,100)
  },
  constraints:bone?.constraints&&typeof bone.constraints==='object'?clone(bone.constraints):{}
 }));
 const rig={format:'royalty2d-skeleton',version:Math.max(1,Math.floor(finite(version,1))),id:String(id).slice(0,100),name:String(name).slice(0,100),bones:normalized};
 const validation=validateSkeletonRig(rig);
 if(!validation.valid)throw new Error(validation.errors.join(' '));
 return rig;
}

export function validateSkeletonRig(rig){
 const errors=[];
 if(!rig||rig.format!=='royalty2d-skeleton'||!Array.isArray(rig.bones))return {valid:false,errors:['Invalid skeleton rig document.']};
 if(rig.bones.length>512)errors.push('A rig cannot contain more than 512 bones.');
 const ids=new Set();
 for(const bone of rig.bones){
  if(!bone||typeof bone.id!=='string'||!bone.id)errors.push('Every bone requires an ID.');
  else if(ids.has(bone.id))errors.push('Bone IDs must be unique: '+bone.id+'.');
  else ids.add(bone.id);
 }
 for(const bone of rig.bones){
  if(bone?.parent!=null&&!ids.has(bone.parent))errors.push('Missing parent '+bone.parent+' for bone '+bone.id+'.');
  if(bone?.parent===bone?.id)errors.push('A bone cannot parent itself: '+bone.id+'.');
  const c=bone?.constraints||{};
  if(c.rotation&&(Number.isFinite(c.rotation.min)&&Number.isFinite(c.rotation.max)&&c.rotation.min>c.rotation.max))errors.push('Invalid rotation limits for '+bone.id+'.');
 }
 const byId=new Map(rig.bones.map(b=>[b.id,b]));
 const visiting=new Set(),visited=new Set();
 const visit=id=>{if(visiting.has(id)){errors.push('Skeleton hierarchy contains a cycle at '+id+'.');return;}if(visited.has(id))return;visiting.add(id);const parent=byId.get(id)?.parent;if(parent&&byId.has(parent))visit(parent);visiting.delete(id);visited.add(id);};
 for(const id of ids)visit(id);
 return {valid:errors.length===0,errors};
}

function compose(parent,local){
 const radians=parent.rotation*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
 const x=local.x*parent.scaleX,y=local.y*parent.scaleY;
 return {
  x:parent.x+x*cos-y*sin,y:parent.y+x*sin+y*cos,
  rotation:normalizeAngle(parent.rotation+local.rotation),
  scaleX:parent.scaleX*local.scaleX,scaleY:parent.scaleY*local.scaleY
 };
}

export function evaluateSkeletonPose(rig,pose={}){
 const check=validateSkeletonRig(rig);if(!check.valid)throw new Error(check.errors.join(' '));
 const bones=new Map(rig.bones.map(b=>[b.id,b]));
 const result={};
 const resolve=id=>{
  if(result[id])return result[id];
  const bone=bones.get(id),delta=pose?.[id]||{};
  const c=bone.constraints||{},r=c.rotation||{};
  const local={
   x:finite(delta.x,bone.local.x),y:finite(delta.y,bone.local.y),
   rotation:normalizeAngle(clamp(finite(delta.rotation,bone.local.rotation),finite(r.min,-180),finite(r.max,180))),
   scaleX:clamp(finite(delta.scaleX,bone.local.scaleX),0.001,100),
   scaleY:clamp(finite(delta.scaleY,bone.local.scaleY),0.001,100)
  };
  const parent=bone.parent?resolve(bone.parent):{x:0,y:0,rotation:0,scaleX:1,scaleY:1};
  return result[id]=compose(parent,local);
 };
 for(const bone of rig.bones)resolve(bone.id);
 return result;
}

export function deformWeightedVertices(vertices,weights,worldPose){
 if(!Array.isArray(vertices)||!Array.isArray(weights)||vertices.length!==weights.length)throw new Error('Vertices and weights must be matching arrays.');
 return vertices.map((vertex,index)=>{
  const influences=(weights[index]||[]).filter(w=>worldPose[w.bone]&&finite(w.weight)>0);
  const total=influences.reduce((sum,w)=>sum+finite(w.weight),0);
  if(!total)return {x:finite(vertex.x),y:finite(vertex.y)};
  let x=0,y=0;
  for(const influence of influences){
   const p=worldPose[influence.bone],weight=finite(influence.weight)/total;
   const radians=p.rotation*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
   const px=finite(vertex.x)*p.scaleX,py=finite(vertex.y)*p.scaleY;
   x+=(p.x+px*cos-py*sin)*weight;
   y+=(p.y+px*sin+py*cos)*weight;
  }
  return {x,y};
 });
}

export function createHumanoidSkeleton({id='humanoid',name='Humanoid'}={}){
 const bone=(id,parent,length,x,y)=>({id,name:id,parent,length,local:{x,y,rotation:0,scaleX:1,scaleY:1}});
 return createSkeletonRig({id,name,bones:[
  bone('root',null,0,0,0),bone('torso','root',70,0,0),bone('neck','torso',12,0,-35),bone('head','neck',28,0,-12),
  bone('left_upper_arm','torso',32,-22,-27),bone('left_forearm','left_upper_arm',28,-32,0),bone('left_hand','left_forearm',12,-28,0),
  bone('right_upper_arm','torso',32,22,-27),bone('right_forearm','right_upper_arm',28,32,0),bone('right_hand','right_forearm',12,28,0),
  bone('left_thigh','root',38,-12,0),bone('left_shin','left_thigh',36,0,38),bone('left_foot','left_shin',16,0,36),
  bone('right_thigh','root',38,12,0),bone('right_shin','right_thigh',36,0,38),bone('right_foot','right_shin',16,0,36)
 ]});
}
