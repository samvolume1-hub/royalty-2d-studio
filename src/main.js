// ROYALTY 2D STUDIO — staged character workflow
// Uses the same-origin Pages Functions API by default; Vite proxies /api locally.
const $ = (s, r=document) => r.querySelector(s);
const app = $('#app');
if (!app) throw new Error('Royalty 2D Studio could not find #app.');
const state = { mode:'2d', image:null, mime:'image/jpeg', approved:false, source:'', name:'royalty-character' };
const styleText = { '2d':'professional 2D animation character illustration, clean confident outlines, appealing shapes, controlled colours', '3d':'polished stylized 3D animated character render, sculpted forms, realistic soft studio lighting, high-quality materials' };
app.innerHTML = app.innerHTML;
