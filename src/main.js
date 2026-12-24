// Royalty 2D Studio — mount the complete Character & Animation Forge inside the multi-workspace shell.
// The standalone editor is the mature source for drawing, rigging, animation, AI image generation and exports.
const root = document.querySelector('#app');
if (!root) throw new Error('Royalty 2D Studio could not find #app.');
const frame = document.createElement('iframe');
frame.id = 'royalty-character-forge-frame';
frame.src = '/standalone.html';
frame.title = 'Royalty 2D Studio Character Design, Rigging and Animation workspace';
frame.loading = 'eager';
frame.allow = 'clipboard-read; clipboard-write';
frame.referrerPolicy = 'same-origin';
frame.style.cssText = 'display:block;width:100%;height:calc(100vh - 170px);min-height:980px;border:0;border-radius:14px;background:#100e18';
root.replaceChildren(frame);
