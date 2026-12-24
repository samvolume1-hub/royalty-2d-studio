import { createSceneStage } from './lib/scene-stage.js';
/* Royalty 2D Studio — unified production workspace.
   Consolidates the existing creative tools into one viewport-led environment.
   Existing editor and workspace DOM is moved, not recreated, so its event handlers and project state remain live. */
const shell=document.querySelector('.royalty-shell');
if(!shell) throw new Error('Production workspace could not find the studio shell.');
const forge=shell.querySelector('[data-pane="forge"]');
const frame=forge?.querySelector('iframe');
if(!frame) throw new Error('Character editor frame is missing.');

const style=document.createElement('style');
style.textContent=`
html,body,#app{margin:0!important;min-height:100%!important;background:#171a1d!important;color:#e6e8e8!important}
body{overflow-x:hidden!important}
.royalty-shell{max-width:none!important;width:100%!important;margin:0!important;padding:12px clamp(12px,1.8vw,28px) 24px!important;color:#e6e8e8!important;background:#171a1d!important}
.royalty-head{display:flex!important;align-items:center!important;min-height:46px;margin:0 0 10px!important;padding:0 2px!important}
.royalty-brand strong{color:#f2f1eb!important;letter-spacing:1.6px!important}
.royalty-brand small{color:#9da2a4!important}
.royalty-mark{width:34px!important;height:34px!important;border-radius:8px!important;background:#b99a59!important;color:#171717!important}
.royalty-production{display:grid;grid-template-columns:minmax(0,3fr) 6px minmax(220px,1fr);grid-template-rows:auto minmax(0,1fr) auto;gap:7px;height:calc(100dvh - 105px);min-height:520px}
.royalty-production-bar{grid-column:1/-1;display:flex;align-items:center;gap:8px;min-height:40px;padding:6px 9px;border:1px solid #383e40;border-radius:8px;background:#202528}
.royalty-production-bar strong{font-size:11px;letter-spacing:1.3px;color:#e8e8e2}
.royalty-production-bar .project-name{flex:1;min-width:100px;background:#171c1f;border:1px solid #41494b;border-radius:5px;padding:7px 9px;color:#e6e8e8;font-size:11px}
.royalty-production button{font:600 9px/1.15 inherit;cursor:pointer;min-height:24px}
.royalty-production-bar button{padding:4px 7px!important;min-height:25px!important}
.royalty-production-bar .project-name{padding:4px 7px!important;min-height:25px!important}
.royalty-production-bar{gap:5px;min-height:32px;padding:4px 7px}
.rp-button{border:1px solid #4b5355;background:#2a3033;color:#dce0df;border-radius:4px;padding:4px 7px;font-size:9px;line-height:1.1;min-height:23px}
.rp-button[aria-pressed=true],.rp-button.active{background:#454c4f;border-color:#929b9d;color:#fff}
.rp-viewport{min-width:0;min-height:0;height:100%;position:relative;overflow:hidden;border:1px solid #454d4f;border-radius:9px;background:#777d80}
.rp-viewport-main{grid-column:1;grid-row:2;min-height:0;height:100%}
.rp-main-host{position:absolute;inset:0;overflow:hidden}
.rp-divider{grid-column:2;grid-row:2;cursor:col-resize;position:relative;touch-action:none;border-radius:5px;background:#3e4649;min-height:100%;outline:none}
.rp-divider:after{content:'';position:absolute;left:2px;top:45%;height:10%;width:2px;border-radius:3px;background:#aeb6b7}
.rp-divider:focus-visible{outline:2px solid #c3a467;outline-offset:2px}
.rp-viewport-side{grid-column:3;grid-row:2;display:flex;flex-direction:column;min-height:0}
.royalty-production.rp-side-hidden{grid-template-columns:minmax(0,1fr)}
.royalty-production.rp-side-hidden .rp-viewport-main{grid-column:1/-1}
.royalty-production.rp-side-hidden .rp-divider{display:none!important}
.royalty-production.rp-main-expanded{grid-template-columns:minmax(0,1fr)}
.royalty-production.rp-main-expanded .rp-viewport-main{grid-column:1/-1}
.royalty-production.rp-main-expanded .rp-viewport-side,.royalty-production.rp-main-expanded .rp-divider{display:none!important}
.rp-viewport-label{position:absolute;z-index:3;left:12px;top:10px;padding:5px 7px;background:#252a2cbb;color:#e4e7e7;border:1px solid #aeb5b644;border-radius:4px;font-size:9px;letter-spacing:1px;pointer-events:none}
.rp-frame{position:absolute;inset:0;width:100%;height:100%;min-height:0;border:0;display:block;background:#777d80}
.rp-side-controls{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:4px;padding:7px;background:#252b2e;border-bottom:1px solid #4a5153}
.rp-side-controls span{font-size:9px;color:#d5d9d9;letter-spacing:1px}
.rp-side-controls .rp-button{padding:3px 6px;min-height:21px}
.rp-side-stage{position:relative;flex:1;min-height:0;display:grid;place-items:center;overflow:hidden;background-color:#777d80;background-image:linear-gradient(#a8adaf35 1px,transparent 1px),linear-gradient(90deg,#a8adaf35 1px,transparent 1px);background-size:28px 28px}
.rp-side-stage svg{width:90%;height:90%;max-height:100%;overflow:visible}
.rp-side-stage .empty{font-size:11px;color:#e2e5e5}
.rp-dock{grid-column:1/-1;min-width:0;border:1px solid #3c4446;border-radius:6px;background:#202629;overflow:hidden;max-height:30vh}
.rp-dock.rp-collapsed{max-height:38px}
.rp-dock.rp-collapsed .rp-dock-panel{display:none!important}
.rp-dock-tabs{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:4px;border-bottom:1px solid #3d4547;background:#252c2f}
.rp-dock-tabs .rp-button{min-width:0;padding:4px 7px;min-height:23px}
.rp-dock-panel{padding:7px;max-height:22vh;overflow:auto;font-size:11px}
.rp-dock-panel[hidden]{display:none!important}
.rp-dock-panel>.royalty-pane{display:block!important}
.rp-dock-panel .royalty-hero{margin:0 0 10px;padding:12px 15px;background:#292f32;border:1px solid #454d4f;border-radius:6px}
.rp-dock-panel .royalty-hero h1{font-size:15px;margin:4px 0}
.rp-dock-panel .royalty-hero p,.rp-dock-panel .royalty-card p{color:#b6bdbf}
.rp-dock-panel .royalty-card{background:#282f32;border-color:#485154;border-radius:6px;padding:8px}
.rp-dock-panel button,.rp-dock-panel input,.rp-dock-panel select{font-size:10px!important;padding:4px 7px!important;min-height:23px}
.rp-dock-panel .royalty-item,.rp-dock-panel .royalty-step{background:#202629;border-color:#414a4d}
.rp-dock-panel .royalty-action{background:#333b3e;border-color:#5b6568;color:#e5e8e8;border-radius:5px}
.rp-dock-panel .royalty-action.primary{background:#c3a467;border-color:#d6bd8e;color:#191919}
.rp-dock-panel .royalty-form input,.rp-dock-panel .royalty-form select{background:#171c1f;border-color:#4a5355;color:#edf0ef}
.rp-dock-panel .royalty-kicker,.rp-dock-panel .royalty-status{color:#d3bc8a}
.rp-assets{display:grid;grid-template-columns:minmax(180px,260px) 1fr;gap:12px}
.rp-assets form{display:grid;gap:8px;align-content:start}
.rp-assets input,.rp-assets select{width:100%;padding:8px;background:#171c1f;color:#e7e9e9;border:1px solid #4b5557;border-radius:5px}
.rp-assets-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}
.rp-asset-card{padding:9px;border:1px solid #465053;border-radius:6px;background:#252c2f;min-width:0}
.rp-asset-card img{width:100%;height:90px;object-fit:contain;background:#777d80;border-radius:4px}
.rp-asset-card b,.rp-asset-card small{display:block;overflow-wrap:anywhere}
.rp-asset-card small{color:#aeb7b8;margin:4px 0 8px}
.rp-asset-card button{margin:2px 4px 0 0}
.rp-dock-status{font-size:10px;color:#cbb987;margin-top:7px;min-height:14px}
.royalty-nav,.royalty-pane[data-pane="home"],.royalty-pane[data-pane="forge"]{display:none!important}
@media(max-width:900px){.royalty-production{grid-template-columns:minmax(0,1fr) minmax(190px,.38fr);height:calc(100dvh - 100px);min-height:480px}.rp-viewport{min-height:0}.rp-frame{min-height:0}}
@media(max-width:680px){.royalty-shell{padding:8px!important}.royalty-production{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) 190px auto;gap:6px;height:auto;min-height:calc(100dvh - 85px)}.rp-viewport-main{grid-column:1;grid-row:2;min-height:52vh}.rp-viewport-side{grid-column:1;grid-row:3;min-height:190px}.rp-frame{min-height:0}.rp-viewport{min-height:0}.rp-dock{grid-column:1;grid-row:4;max-height:32vh}.rp-dock-panel{max-height:22vh}.rp-assets{grid-template-columns:1fr}.royalty-production-bar{flex-wrap:wrap}.royalty-production-bar .project-name{flex:1 1 100%;order:2}}
@media(prefers-reduced-motion:reduce){.royalty-production *{transition:none!important;animation:none!important}}
/* Desktop application frame: keep every workspace region inside the available window. */
html,body{height:100%;overflow:hidden!important}
#app{height:100dvh;min-height:0!important;overflow:hidden!important}
.royalty-shell{box-sizing:border-box!important;height:100dvh!important;min-height:0!important;max-height:100dvh!important;display:flex!important;flex-direction:column!important;overflow:hidden!important;padding:12px clamp(20px,2.4vw,36px) 18px!important}
.royalty-head{flex:0 0 44px!important;min-height:44px!important;margin:0 0 8px!important}
.royalty-production{box-sizing:border-box;flex:1 1 auto;min-height:0!important;height:auto!important;max-height:calc(100dvh - 76px)!important;grid-template-rows:36px minmax(0,1fr) auto;overflow:hidden}
.rp-viewport{height:auto!important;min-height:0!important}
.rp-dock{max-height:min(28vh,220px);min-height:36px;flex:0 0 auto}
.rp-dock.rp-collapsed{height:36px;max-height:36px}
.rp-dock-panel{max-height:min(22vh,170px);overscroll-behavior:contain}
.rp-dock-tabs{min-height:34px;box-sizing:border-box;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;scrollbar-width:thin}
.rp-dock-tabs .rp-button{white-space:nowrap;flex:0 0 auto}
.rp-window-tools{position:absolute;z-index:5;top:7px;right:8px;display:flex;gap:4px}
.rp-window-tools .rp-button{min-width:27px;padding:3px 7px}
.rp-viewport-main>.rp-window-tools{top:7px;right:8px}
.rp-viewport-side>.rp-side-controls{padding:5px 7px;min-height:32px;box-sizing:border-box}
.rp-window-toggle[aria-pressed=true]{border-color:#c3a467;color:#f1dfb8}
.rp-viewport[hidden]{display:none!important}
.royalty-production.rp-main-hidden{grid-template-columns:minmax(0,1fr)}
.royalty-production.rp-main-hidden .rp-viewport-main,.royalty-production.rp-main-hidden .rp-divider{display:none!important}
.royalty-production.rp-main-hidden .rp-viewport-side{grid-column:1/-1}
.royalty-production.rp-side-hidden .rp-viewport-main{grid-column:1/-1}
.royalty-production.rp-main-expanded .rp-viewport-main{grid-column:1/-1}
.royalty-production-bar .rp-button,.rp-side-controls .rp-button,.rp-dock-tabs .rp-button{font:600 11px/1.2 Inter,system-ui,sans-serif!important;min-height:28px!important;padding:5px 9px!important;letter-spacing:.1px}
.rp-button{box-sizing:border-box;font:600 11px/1.2 Inter,system-ui,sans-serif!important;min-height:28px;padding:5px 9px;letter-spacing:.1px}
.rp-viewport-label{font-size:10px;line-height:1.2;padding:5px 8px}
.rp-dock-panel,.rp-dock-panel *{font-size:12px}
.rp-dock-panel h1{font-size:19px!important}.rp-dock-panel h2{font-size:16px!important}.rp-dock-panel h3{font-size:14px!important}
.rp-dock-panel button,.rp-dock-panel input,.rp-dock-panel select{font:500 12px/1.25 Inter,system-ui,sans-serif!important;min-height:30px!important;padding:6px 9px!important}
.rp-dock-panel label{font-size:12px;line-height:1.35}
.rp-asset-card{font-size:12px}.rp-asset-card b{font-size:13px}.rp-asset-card small{font-size:11px}
@media(max-width:900px) and (min-width:681px){
 .royalty-shell{padding:10px 16px 14px!important}
 .royalty-production{max-height:calc(100dvh - 72px)!important;grid-template-rows:36px minmax(0,1fr) auto}
 .rp-dock{max-height:24vh}.rp-dock-panel{max-height:18vh}
}
@media(max-width:680px){
 html,body,#app{height:auto!important;min-height:100%!important;overflow:auto!important}
 .royalty-shell{height:auto!important;min-height:100dvh!important;max-height:none!important;overflow:visible!important;padding:10px!important}
 .royalty-head{flex-basis:auto!important}
 .royalty-production{flex:0 0 auto;max-height:none!important;height:auto!important;min-height:calc(100dvh - 75px)!important;overflow:visible;grid-template-rows:auto minmax(340px,58vh) minmax(150px,24vh) auto}
 .rp-viewport-main{grid-column:1;grid-row:2;min-height:340px!important}
 .rp-viewport-side{grid-column:1;grid-row:3;min-height:150px!important}
 .rp-dock{grid-column:1;grid-row:4;max-height:38vh}
 .rp-dock-panel{max-height:30vh}
 .rp-dock-tabs{flex-wrap:nowrap}
 .rp-window-tools{top:5px;right:5px}
}

/* Premium desktop fit + consistent control scale (final cascade overrides earlier exploratory sizing). */
@media(min-width:681px){
 html,body,#app{width:100%;height:100dvh;max-height:100dvh;overflow:hidden!important}
 .royalty-shell{width:100%!important;height:100dvh!important;max-height:100dvh!important;min-height:0!important;box-sizing:border-box!important;overflow:hidden!important;padding:14px clamp(20px,2.2vw,34px) 18px!important;gap:0!important}
 .royalty-head{flex:0 0 46px!important;height:46px!important;min-height:46px!important;margin:0 0 8px!important}
 .royalty-production{flex:1 1 0!important;height:auto!important;min-height:0!important;max-height:none!important;box-sizing:border-box!important;overflow:hidden!important;grid-template-rows:auto minmax(0,1fr) auto!important;gap:8px!important}
 .royalty-production-bar{display:flex!important;flex-wrap:wrap!important;align-content:center!important;gap:6px!important;min-height:38px!important;max-height:76px!important;box-sizing:border-box!important;padding:5px 8px!important;overflow:hidden!important}
 .royalty-production-bar strong{font:700 12px/1.2 Inter,system-ui,sans-serif!important;letter-spacing:1px!important;white-space:nowrap}
 .royalty-production-bar .project-name{flex:1 1 150px!important;min-width:120px!important;max-width:260px!important;font:500 12px/1.25 Inter,system-ui,sans-serif!important;min-height:32px!important;padding:6px 9px!important;box-sizing:border-box!important}
 .rp-button,.royalty-production-bar .rp-button,.rp-side-controls .rp-button,.rp-dock-tabs .rp-button{box-sizing:border-box!important;font:600 12px/1.2 Inter,system-ui,sans-serif!important;min-height:32px!important;padding:6px 10px!important;white-space:nowrap!important}
 .rp-viewport{min-height:0!important;height:auto!important;overflow:hidden!important}
 .rp-viewport-main,.rp-viewport-side{min-height:0!important}
 .rp-dock{min-height:38px!important;max-height:min(25vh,210px)!important;box-sizing:border-box!important;overflow:hidden!important}
 .rp-dock.rp-collapsed{height:38px!important;max-height:38px!important}
 .rp-dock-tabs{box-sizing:border-box!important;min-height:38px!important;max-height:38px!important;display:flex!important;align-items:center!important;gap:5px!important;padding:4px 6px!important;flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden!important}
 .rp-dock-panel{box-sizing:border-box!important;max-height:min(20vh,165px)!important;overflow:auto!important;padding:10px!important;font:400 13px/1.4 Inter,system-ui,sans-serif!important}
 .rp-dock-panel *{line-height:1.35}
 .rp-dock-panel h1{font-size:20px!important}.rp-dock-panel h2{font-size:17px!important}.rp-dock-panel h3{font-size:15px!important}
 .rp-dock-panel button,.rp-dock-panel input,.rp-dock-panel select,.rp-dock-panel textarea{box-sizing:border-box!important;font:500 12px/1.25 Inter,system-ui,sans-serif!important;min-height:32px!important;padding:6px 9px!important}
 .rp-dock-panel label{font-size:13px!important;line-height:1.4!important}
 .rp-viewport-label{font:600 11px/1.2 Inter,system-ui,sans-serif!important;padding:6px 9px!important}
 .rp-side-controls{min-height:38px!important;padding:5px 8px!important;gap:6px!important}
 .rp-side-controls span{font:600 11px/1.2 Inter,system-ui,sans-serif!important}
 .rp-assets{gap:14px!important;grid-template-columns:minmax(210px,290px) minmax(0,1fr)!important}
 .rp-asset-card b{font-size:14px!important}.rp-asset-card small{font-size:12px!important;line-height:1.4!important}
}
@media(min-width:681px) and (max-height:700px){
 .royalty-shell{padding-top:9px!important;padding-bottom:10px!important}
 .royalty-head{flex-basis:38px!important;height:38px!important;min-height:38px!important;margin-bottom:5px!important}
 .royalty-production-bar{min-height:34px!important;max-height:62px!important}
 .rp-dock{max-height:min(22vh,150px)!important}
 .rp-dock-panel{max-height:min(17vh,110px)!important;padding:7px!important}
}


/* Viewport camera system: clean perspective floor and independent XYZ axes. */
.rp-camera-control{display:inline-flex!important;align-items:center;justify-content:center;gap:5px}.rp-camera-control svg{width:17px;height:17px;display:block;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.rp-3d-guides{position:absolute;inset:0;z-index:2;pointer-events:none;display:none;overflow:hidden}.rp-mode-3d .rp-3d-guides{display:block!important}.rp-mode-2d .rp-3d-guides{display:none!important}
.rp-3d-floor{position:absolute;left:-5%;top:43%;width:110%;height:100%;transform:perspective(700px) rotateX(58deg);transform-origin:top center;background-image:linear-gradient(#b9c6d066 1px,transparent 1px),linear-gradient(90deg,#b9c6d066 1px,transparent 1px);background-size:42px 42px;border-top:1px solid #c3a46799}
.rp-3d-axis{position:absolute;left:50%;top:57%;width:38%;height:2px;transform-origin:left center;border-radius:2px;box-shadow:0 0 4px #101418}.rp-3d-axis.x{transform:rotate(0deg);background:#e35e57}.rp-3d-axis.y{width:27%;transform:rotate(-90deg);background:#83bd78}.rp-3d-axis.z{transform:rotate(90deg);background:#6e9fe5}
.rp-3d-axis-label{position:absolute;font:700 11px Inter,system-ui,sans-serif;text-shadow:0 1px 3px #171a1d}.rp-3d-axis-label.x{right:8%;top:55%;color:#ef776d}.rp-3d-axis-label.y{left:49%;top:18%;color:#a5d897}.rp-3d-axis-label.z{left:52%;top:78%;color:#8bb7f1}
.rp-orientation-cube{position:relative;z-index:1;flex:0 0 66px;width:66px;height:66px;perspective:240px;pointer-events:auto!important;overflow:visible}.rp-cube-3d{position:absolute;left:12px;top:12px;width:42px;height:42px;transform-style:preserve-3d;transform:translateZ(-21px) rotateX(-18deg) rotateY(-32deg);transition:transform .45s cubic-bezier(.2,.75,.25,1)}.rp-cube-face{position:absolute;display:grid;place-items:center;box-sizing:border-box;width:42px;height:42px;border:1px solid #f0dfb8;border-radius:3px;background:#b99a59;color:#171a1d;font:700 9px/1 Inter,system-ui,sans-serif;letter-spacing:.3px;backface-visibility:hidden;cursor:pointer;user-select:none;box-shadow:inset 0 0 0 1px #171a1d22}.rp-cube-face:focus-visible{outline:2px solid #fff;outline-offset:2px}.rp-cube-face.front{transform:rotateY(0deg) translateZ(21px);background:#b99a59}.rp-cube-face.side{transform:rotateY(90deg) translateZ(21px);background:#8e784c}.rp-cube-face.back{transform:rotateY(180deg) translateZ(21px);background:#75613c;color:#fff}.rp-cube-face.left{transform:rotateY(-90deg) translateZ(21px);background:#9b824f}.rp-cube-face.top{transform:rotateX(90deg) translateZ(21px);background:#e0c78e}.rp-cube-face.bottom{transform:rotateX(-90deg) translateZ(21px);background:#685638;color:#fff}.rp-cube-side .rp-cube-3d{transform:translateZ(-21px) rotateX(-8deg) rotateY(-90deg)}.rp-cube-back .rp-cube-3d{transform:translateZ(-21px) rotateX(-8deg) rotateY(-180deg)}.rp-cube-top .rp-cube-3d{transform:translateZ(-21px) rotateX(-90deg) rotateY(0deg)}.rp-side-controls{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:74px!important;padding:4px 9px!important}.rp-side-view-buttons{display:flex;align-items:center;gap:5px;flex-wrap:wrap}.rp-side-view-buttons .rp-button{min-width:48px}.rp-side-stage{min-height:0}.rp-camera-front .rp-3d-floor{transform:perspective(700px) rotateX(58deg)}.rp-camera-left .rp-3d-floor{transform:perspective(700px) rotateX(58deg) rotateZ(90deg)}.rp-camera-bottom .rp-3d-floor{transform:perspective(700px) rotateX(180deg)}.rp-camera-side .rp-3d-floor{transform:perspective(700px) rotateX(58deg) rotateZ(-18deg)}.rp-camera-back .rp-3d-floor{transform:perspective(700px) rotateX(58deg) rotateZ(180deg)}.rp-camera-top .rp-3d-floor{top:0;height:100%;transform:none;border:0;background-size:30px 30px}
`;
document.head.append(style);
style.textContent+=`
/* Compact, legible controls and a single Save menu. */
.rp-save-menu{position:relative;display:inline-flex;align-items:center;z-index:20}
.rp-save-menu-popover{position:absolute;top:calc(100% + 7px);left:0;min-width:178px;padding:5px;background:#202629;border:1px solid #756344;border-radius:8px;box-shadow:0 12px 30px #0008;display:grid;gap:3px;z-index:50}
.rp-save-menu-popover[hidden]{display:none!important}
.rp-save-menu-popover button{width:100%;text-align:left;white-space:nowrap;border:0;border-radius:5px;background:transparent;color:#f0eee7;padding:9px 10px;font:700 12px/1.25 Inter,system-ui,sans-serif;cursor:pointer}
.rp-save-menu-popover button:hover,.rp-save-menu-popover button:focus-visible{background:#3b4142;outline:1px solid #c3a467}
.rp-dock-tabs{gap:5px!important;flex-wrap:wrap!important;overflow:visible!important;min-height:0!important;max-height:none!important}
.rp-dock-tabs .rp-button{flex:0 0 auto!important;min-width:0!important;padding:7px 11px!important;font-weight:800!important;letter-spacing:.1px}
.rp-dock-tabs .rp-button[aria-selected=true],.rp-dock-tabs .rp-button.active{border-color:#c3a467!important;color:#f4dfb5!important;background:#39332a!important}
.rp-library-heading{display:block;font-size:13px!important;font-weight:900!important;letter-spacing:.9px;color:#f1dfb8;margin-bottom:8px}
.rp-assets form label{display:grid;gap:5px;color:#e8e9e6;font-size:12px;font-weight:600;line-height:1.35}
.rp-assets form label b{font-size:12px;font-weight:850;color:#f4f2eb}
.rp-asset-card{display:flex;flex-direction:column;align-items:stretch;gap:6px}
.rp-asset-card b{font-size:14px!important;font-weight:850!important;color:#fff;line-height:1.35}
.rp-asset-card small{font-size:11px!important;font-weight:600;line-height:1.5;color:#d0d5d4!important}
.rp-asset-card button{font-weight:800!important;text-align:left;min-height:32px!important}
.rp-asset-card button:disabled{opacity:.48;cursor:not-allowed}
.rp-dock-status{font-weight:650;line-height:1.45}
@media(max-width:680px){.rp-dock-tabs{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px!important}.rp-dock-tabs .rp-button{white-space:normal!important;min-height:34px!important}.rp-save-menu-popover{left:auto;right:0}}
`;


/* Precision repairs: preserve dock navigation, hidden-state semantics, and reachable controls. */
(()=>{
 const precisionStyle=document.createElement('style');
 precisionStyle.textContent=`
  /* A hidden panel must remain hidden even inside the expanded workspace. */
  .rp-dock-panel[hidden],
  .rp-focus-host>.rp-dock-panel[hidden],
  .rp-dock-panel>.royalty-pane[hidden],
  .rp-focus-host[hidden]{display:none!important}
  .rp-dock-panel>.royalty-pane{display:revert!important}
  /* Hide Main expands the selected workspace but keeps its tab rail available. */
  .royalty-production.rp-main-hidden .rp-dock{display:block!important;grid-column:1/-1!important;grid-row:3!important;min-height:38px!important;max-height:38px!important;overflow:visible!important}
  .royalty-production.rp-main-hidden .rp-dock-tabs{display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden!important;min-height:38px!important;max-height:38px!important}
  .royalty-production.rp-main-hidden .rp-dock-panel{display:none!important}
  .royalty-production.rp-main-hidden .rp-viewport-main{display:flex!important;min-width:0!important;min-height:0!important}
  .rp-focus-host{min-width:0!important;max-width:100%!important;overflow:auto!important}
  .rp-focus-host>.rp-dock-panel{display:block!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
  /* Keep the top command bar clickable instead of clipping controls at the viewport edge. */
  .royalty-production-bar{position:relative!important;z-index:30!important;box-sizing:border-box!important;min-width:0!important;max-width:100%!important;max-height:none!important;height:auto!important;overflow:visible!important;display:flex!important;flex-wrap:wrap!important;align-items:center!important}
  .rp-save-menu{position:relative!important;z-index:80!important;flex:0 0 auto!important;pointer-events:auto!important}
  .rp-save-menu>[data-save-menu-toggle]{position:relative!important;z-index:81!important;pointer-events:auto!important}
  .rp-save-menu-popover{z-index:82!important;pointer-events:auto!important}
  /* Inner editor toolbar wraps inside the canvas; it cannot push beyond the left viewport. */
  .canvas-tools{box-sizing:border-box!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:6px!important;flex-wrap:wrap!important;width:100%!important;max-width:100%!important;min-width:0!important;overflow:visible!important}
  .canvas-tools>div{display:flex!important;align-items:center!important;gap:4px!important;flex-wrap:wrap!important;min-width:0!important;max-width:100%!important}
  .canvas-card,.workspace,.stage{box-sizing:border-box!important;min-width:0!important;max-width:100%!important}
  /* Restore readable text on the compact inner workspace switches. */
  .royalty-inner-tabs{display:flex!important;align-items:center!important;flex-wrap:wrap!important;gap:5px!important;min-width:0!important;max-width:100%!important}
  .royalty-inner-tabs button{display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important;width:auto!important;min-width:58px!important;height:auto!important;min-height:30px!important;padding:6px 10px!important;overflow:visible!important;white-space:nowrap!important;text-indent:0!important;font:700 11px/1.2 Inter,system-ui,sans-serif!important;color:#f0eee7!important;letter-spacing:.1px!important}
  .royalty-inner-tabs button::before,.royalty-inner-tabs button::after{content:none!important}
  @media(max-width:680px){
   .royalty-production-bar{gap:5px!important}
   .royalty-inner-tabs button{min-width:0!important;padding:6px 8px!important}
   .canvas-tools{align-items:flex-start!important}
  }
 `;
 document.head.append(precisionStyle);
})();

const production=document.createElement('section');
production.className='royalty-production';
production.innerHTML=`
 <div class="royalty-production-bar">
  <strong>ROYALTY 2D STUDIO</strong>
  <input class="project-name" aria-label="Project name" value="Untitled Character Project">
  <div class="rp-save-menu"><button class="rp-button" type="button" data-save-menu-toggle aria-expanded="false" aria-haspopup="menu">💾 Save ▾</button><div class="rp-save-menu-popover" role="menu" hidden><button type="button" role="menuitem" data-editor-action="save-project">💾 Save Project</button><button type="button" role="menuitem" data-editor-action="export-png-top">🖼 Save as PNG</button><button type="button" role="menuitem" data-editor-action="export">✦ Save as SVG</button></div></div>
  <button class="rp-button" data-editor-action="undo" title="Undo last change">↶ Undo</button>
  <button class="rp-button" data-editor-action="redo" title="Redo last undone change">↷ Redo</button>
  <button class="rp-button" data-editor-action="reset" title="Reset the current workspace">⟲ Reset</button>
  <button class="rp-button" data-editor-action="import-png-top" title="Import a PNG image">＋ Import PNG</button>
  <button class="rp-button active" data-mode="2d" aria-pressed="true">2D</button><button class="rp-button rp-camera-control" data-mode="3d" aria-pressed="false" title="Switch to 3D view" aria-label="Toggle 3D view"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5h4l1.5-2h6l1.5 2h4v11h-17z"/><circle cx="12" cy="13" r="4"/><path d="M19 4.5v2"/></svg></button>
  
  <button class="rp-button" data-window-toggle="main" aria-pressed="false">Hide Main</button><button class="rp-button" data-window-toggle="side" aria-pressed="false">Hide Side</button>
 </div>
 <section class="rp-viewport rp-viewport-main"><div class="rp-main-host"></div><div class="rp-focus-host" hidden></div><div class="rp-input-hints" aria-label="Viewport mouse and keyboard controls"><strong>VIEWPORT</strong><span><kbd>Wheel</kbd> Zoom</span><span><kbd>MMB drag</kbd> Pan</span><span><kbd>Click</kbd> Select</span><span><kbd>V</kbd> Select tool</span><span><kbd>Space</kbd> + drag Pan</span><span><kbd>0</kbd> Fit</span></div></section>
 <div class="rp-divider" role="separator" aria-orientation="vertical" aria-label="Resize main and secondary viewports" tabindex="0"></div>
 <section class="rp-viewport rp-viewport-side">
  <div class="rp-side-controls"><div class="rp-side-view-buttons"><button class="rp-button active" data-side-view="side" aria-pressed="true">SIDE</button><button class="rp-button" data-side-view="back" aria-pressed="false">BACK</button><button class="rp-button" data-side-view="top" aria-pressed="false">TOP</button></div><div class="rp-orientation-cube rp-cube-side" role="group" aria-label="Viewport orientation cube"><div class="rp-cube-3d"><button class="rp-cube-face front" type="button" data-camera-view="front" aria-label="Select front view">FRONT</button><button class="rp-cube-face side" type="button" data-camera-view="side" aria-label="Select side view">SIDE</button><button class="rp-cube-face back" type="button" data-camera-view="back" aria-label="Select back view">BACK</button><button class="rp-cube-face left" type="button" data-camera-view="left" aria-label="Select left view">LEFT</button><button class="rp-cube-face top" type="button" data-camera-view="top" aria-label="Select top view">TOP</button><button class="rp-cube-face bottom" type="button" data-camera-view="bottom" aria-label="Select bottom view">BOTTOM</button></div></div><button class="rp-button" data-window-toggle="side" aria-pressed="false" title="Close secondary viewport">Hide</button></div>
  <div class="rp-side-stage"><div class="empty">Loading synchronized view…</div></div>
 </section>
 <section class="rp-dock">
  <div class="rp-dock-tabs" role="tablist" aria-label="Production dock">
   <button class="rp-button active" data-dock="animation" role="tab" aria-label="Animation library" title="Animation library">🎞 Motion</button>
   <button class="rp-button" data-dock="film" role="tab" aria-label="Film workspace" title="Film workspace">🎬 Film</button>
   <button class="rp-button" data-dock="game" role="tab" aria-label="Game workspace" title="Game workspace">🎮 Game</button>
   <button class="rp-button" data-dock="assets" role="tab" aria-label="Smart asset library" title="Smart asset library">▧ Library</button>
   <button class="rp-button" data-dock="backup" role="tab" aria-label="Project backup" title="Project backup">↥ Backup</button><button class="rp-button" data-dock-collapse aria-expanded="false" title="Expand or collapse production dock">⌄ Dock</button>
  </div>
  <div class="rp-dock-panel" data-dock-panel="animation"></div>
  <div class="rp-dock-panel" data-dock-panel="film" hidden></div>
  <div class="rp-dock-panel" data-dock-panel="game" hidden></div>
  <div class="rp-dock-panel" data-dock-panel="assets" hidden></div>
  <div class="rp-dock-panel" data-dock-panel="backup" hidden></div>
 </section>`;
shell.append(production);
const mainHost=production.querySelector('.rp-main-host');
frame.style.cssText='position:absolute;inset:0;display:block;width:100%;height:100%;min-height:0;border:0;border-radius:0;background:#777d80';
mainHost.append(frame);
const panes={animation:shell.querySelector('[data-pane="animation"]'),film:shell.querySelector('[data-pane="film"]'),game:shell.querySelector('[data-pane="game"]')};
for(const name of ['animation','film','game']){
 const pane=panes[name],target=production.querySelector('[data-dock-panel="'+name+'"]');
 if(pane)target.append(pane);
}
const backupPanel=production.querySelector('[data-dock-panel="backup"]');
const backupButtons=[...shell.querySelector('.royalty-head').querySelectorAll('button,input')];
const backupWrap=document.createElement('div');backupWrap.className='royalty-card';
backupWrap.innerHTML='<h3>Project portability</h3><p class="royalty-muted">Export a complete workspace backup before moving to another device. Import restores the saved film, game, animation and character project records supported by the current backup format.</p>';
backupButtons.forEach(el=>backupWrap.append(el));
backupPanel.append(backupWrap);

const assetPanel=production.querySelector('[data-dock-panel="assets"]');
assetPanel.innerHTML=`
 <div class="rp-assets">
  <form id="rp-asset-form">
   <strong class="rp-library-heading">▧ SMART ASSET LIBRARY</strong>
   <label><b>Asset name</b><input id="rp-asset-name" maxlength="80" required placeholder="e.g. Royalty Hero — side pose"></label>
   <label><b>Version</b><input id="rp-asset-version" maxlength="24" value="1.0.0" required></label>
   <label><b>Prepared by / provenance</b><input id="rp-asset-provenance" maxlength="100" value="Royalty Studio" required></label>
   <label><b>Usage / licence note</b><input id="rp-asset-license" maxlength="120" placeholder="Royalty Studio internal use" required></label>
   <label><b>Category</b><select id="rp-asset-category"><option>Characters</option><option>Body parts</option><option>Rigging</option><option>Animation</option><option>Environments</option><option>Objects</option><option>Effects</option><option>Audio</option></select></label>
   <label><b>Asset file (SVG, PNG or audio)</b><input id="rp-asset-file" type="file" accept=".svg,.png,.mp3,.wav,.ogg,image/svg+xml,image/png,audio/mpeg,audio/wav,audio/ogg" required></label>
   <label><input id="rp-asset-tested" type="checkbox"> I have manually tested this asset</label>
   <button class="rp-button" type="submit">Add to library</button>
   <div class="rp-dock-status" id="rp-asset-status" role="status">Only assets prepared and approved by our team belong here. No AI generation is used to populate this library.</div>
  </form>
  <div class="rp-assets-list" id="rp-assets-list"></div>
 </div>`;
const assetKey='royalty-smart-assets-v1';
let assets=[];try{const saved=JSON.parse(localStorage.getItem(assetKey)||'[]');if(Array.isArray(saved))assets=saved.filter(x=>x&&typeof x.id==='string'&&typeof x.data==='string');}catch{}
const assetList=assetPanel.querySelector('#rp-assets-list');
const assetStatus=assetPanel.querySelector('#rp-asset-status');
function renderAssets(){
 assetList.replaceChildren();
 if(!assets.length){assetList.innerHTML='<p class="royalty-muted">Your curated library is empty. Add a prepared SVG or PNG, test it, then approve it for reuse.</p>';return;}
 for(const item of assets){
  const card=document.createElement('article');card.className='rp-asset-card';
  const preview=item.format==='audio'?document.createElement('audio'):document.createElement('img');preview.src=item.data;if(item.format==='audio'){preview.controls=true;preview.preload='metadata';}else preview.alt=item.name;
  const title=document.createElement('b');title.textContent=item.name;
  const meta=document.createElement('small');meta.textContent=item.category+' · v'+(item.version||'1.0.0')+' · '+(item.tested?'Tested':'Not tested')+' · '+(item.approved?'Approved':'Draft')+' · '+(item.provenance||'Unknown source')+' · '+(item.license||'Licence not recorded');
  const approve=document.createElement('button');approve.className='rp-button';approve.textContent=item.approved?'✕ Revoke approval':'✓ Approve';approve.disabled=!item.tested&&!item.approved;approve.title=approve.disabled?'Mark this asset as tested before approval.':'';approve.onclick=()=>{if(!item.tested){assetStatus.textContent='Test this asset before approving it for reuse.';return;}item.approved=!item.approved;saveAssets();};
  const download=document.createElement('button');download.className='rp-button';download.textContent='↓ Download';download.onclick=()=>{const a=document.createElement('a');a.href=item.data;a.download=item.filename||'royalty-asset';a.click();};
  const addToScene=document.createElement('button');addToScene.className='rp-button';addToScene.textContent='＋ Add to Scene';addToScene.disabled=item.format==='audio';addToScene.title=item.format==='audio'?'Audio assets cannot be placed as visual scene objects.':'Place this 2D asset in the scene with independent X/Y/Z depth.';addToScene.onclick=()=>{const scene=frame.contentWindow?.royaltySceneStage;const result=scene?.addObject({id:'asset-'+item.id,name:item.name,src:item.data});assetStatus.textContent=result?.ok?'Added '+item.name+' to the scene. Adjust its X/Y/Z position in Scene Stage.':(result?.reason||'Open the editor before adding scene objects.');};
  const remove=document.createElement('button');remove.className='rp-button';remove.textContent='✕ Remove';remove.onclick=()=>{assets=assets.filter(x=>x.id!==item.id);saveAssets();};
  card.append(preview,title,meta,approve,download,addToScene,remove);assetList.append(card);
 }
}
function saveAssets(){try{localStorage.setItem(assetKey,JSON.stringify(assets));renderAssets();}catch{assetStatus.textContent='Library storage is full. Remove large assets or export files individually.';}}
assetPanel.querySelector('#rp-asset-form').addEventListener('submit',async event=>{
 event.preventDefault();const file=assetPanel.querySelector('#rp-asset-file').files?.[0],name=assetPanel.querySelector('#rp-asset-name').value.trim(),category=assetPanel.querySelector('#rp-asset-category').value,tested=assetPanel.querySelector('#rp-asset-tested').checked,version=assetPanel.querySelector('#rp-asset-version').value.trim(),provenance=assetPanel.querySelector('#rp-asset-provenance').value.trim(),license=assetPanel.querySelector('#rp-asset-license').value.trim();
 if(!file||!name)return;
 if(file.size>2_000_000){assetStatus.textContent='Choose an SVG, PNG or audio file smaller than 2 MB.';return;}
 const isSvg=file.type==='image/svg+xml'||file.name.toLowerCase().endsWith('.svg'),isPng=file.type==='image/png'||file.name.toLowerCase().endsWith('.png'),isAudio=file.type.startsWith('audio/')||/\.(mp3|wav|ogg)$/i.test(file.name);
 if(!isSvg&&!isPng&&!isAudio){assetStatus.textContent='Supported formats: SVG, PNG, MP3, WAV and OGG.';return;}
 const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
 if(isSvg){const source=await file.text();if(!/^\s*<svg[\s>]/i.test(source)||!/<\/svg>\s*$/i.test(source)||/<script|foreignObject|on\w+\s*=|javascript:/i.test(source)){assetStatus.textContent='SVG rejected: it must be a valid, script-free SVG document.';return;}}
 assets.unshift({id:crypto.randomUUID?.()||String(Date.now()),name,category,tested,approved:false,version,provenance,license,format:isSvg?'svg':isAudio?'audio':'png',filename:file.name,data,createdAt:new Date().toISOString()});
 saveAssets();assetStatus.textContent='Asset added as a draft. Approve only after reviewing and testing it.';event.target.reset();
});
renderAssets();

let mainFocus=false;
const focusHost=production.querySelector('.rp-focus-host');
const dockPanelHome=new Map();
production.querySelectorAll('[data-dock-panel]').forEach(panel=>{const anchor=document.createComment('dock-panel-home-'+panel.dataset.dockPanel);panel.parentNode.insertBefore(anchor,panel);dockPanelHome.set(panel,{parent:panel.parentNode,anchor});});
function restoreDockPanel(panel){const home=dockPanelHome.get(panel);if(home?.anchor?.parentNode)home.anchor.parentNode.insertBefore(panel,home.anchor.nextSibling);}
function syncDockFocus(){
 const selected=production.querySelector('[data-dock].active')?.dataset.dock||'animation';
 production.querySelectorAll('[data-dock-panel]').forEach(panel=>{if(panel.parentNode===focusHost)restoreDockPanel(panel);if(mainFocus&&panel.dataset.dockPanel===selected){focusHost.append(panel);panel.hidden=false;}else panel.hidden=panel.dataset.dockPanel!==selected;});
 focusHost.hidden=!mainFocus;
}
function activateDock(name){
 production.querySelectorAll('[data-dock]').forEach(button=>{const active=button.dataset.dock===name;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));});
 if(mainFocus)syncDockFocus();else production.querySelectorAll('[data-dock-panel]').forEach(panel=>panel.hidden=panel.dataset.dockPanel!==name);
}
production.addEventListener('click',event=>{
 const button=event.target.closest('button,[data-camera-view]');if(!button)return;
 if(button.hasAttribute('data-save-menu-toggle')){const menu=production.querySelector('.rp-save-menu-popover'),open=menu.hidden;menu.hidden=!open;button.setAttribute('aria-expanded',String(open));return;}
 if(button.dataset.editorAction&&button.closest('.rp-save-menu-popover')){const menu=production.querySelector('.rp-save-menu-popover');menu.hidden=true;production.querySelector('[data-save-menu-toggle]')?.setAttribute('aria-expanded','false');const doc=frame.contentDocument;doc?.getElementById(button.dataset.editorAction)?.click();return;}
 if(button.dataset.dock){activateDock(button.dataset.dock);production.querySelector('.rp-dock').classList.remove('rp-collapsed');production.querySelector('[data-dock-collapse]').textContent='Dock −';production.querySelector('[data-dock-collapse]').setAttribute('aria-expanded','true');}
 if(button.hasAttribute('data-dock-collapse')){const dock=production.querySelector('.rp-dock'),collapsed=dock.classList.toggle('rp-collapsed');button.textContent=collapsed?'Dock +':'Dock −';button.setAttribute('aria-expanded',String(!collapsed));}
 if(button.dataset.editorAction){const doc=frame.contentDocument;doc?.getElementById(button.dataset.editorAction)?.click();}
 if(button.dataset.mode){
  const is3d=button.dataset.mode==='3d';
  production.querySelectorAll('[data-mode]').forEach(control=>{const active=control.dataset.mode===button.dataset.mode;control.classList.toggle('active',active);control.setAttribute('aria-pressed',String(active));});
  production.classList.toggle('rp-mode-3d',is3d);production.classList.toggle('rp-mode-2d',!is3d);
  const doc=frame.contentDocument,stage=doc?.querySelector('.stage'),svg=doc?.querySelector('#canvas');
  if(stage){stage.classList.toggle('rp-mode-3d',is3d);stage.classList.toggle('rp-mode-2d',!is3d);}
  doc?.defaultView?.royaltySceneStage?.setMode(button.dataset.mode);

  production.querySelectorAll('.rp-camera-views button').forEach(control=>control.disabled=!is3d);
  production.dataset.cameraView=is3d?'front':'2d';
 }
 if(button.dataset.sideView)selectSideView(button.dataset.sideView);
 if(button.dataset.cameraView){
  const view=button.dataset.cameraView;
  if(['side','back','top'].includes(view))selectSideView(view);else if(['front','left','bottom'].includes(view))selectSideView(view);
 }
 if(button.dataset.windowToggle){
  const target=button.dataset.windowToggle,main=production.querySelector('.rp-viewport-main'),side=production.querySelector('.rp-viewport-side');
  const hiding=target==='main'? !production.classList.contains('rp-main-hidden') : !production.classList.contains('rp-side-hidden');
  if(target==='main'){
   mainFocus=hiding;
   production.classList.toggle('rp-main-hidden',hiding);
   if(hiding&&production.classList.contains('rp-side-hidden'))production.classList.remove('rp-side-hidden');
   syncDockFocus();
  }else{
   production.classList.toggle('rp-side-hidden',hiding);
   if(hiding&&production.classList.contains('rp-main-hidden'))production.classList.remove('rp-main-hidden');
  }
  production.querySelectorAll('[data-window-toggle="'+target+'"]').forEach(control=>{control.textContent=hiding?(target==='main'?'Show Main':'Show Side'):(target==='main'?'Hide Main':'Hide Side');control.setAttribute('aria-pressed',String(hiding));control.title=(hiding?'Open ':'Close ')+(target==='main'?'main':'secondary')+' viewport';});
 }
 if(button.dataset.expand==='main'){
  const expanded=production.classList.toggle('rp-main-expanded');
  production.querySelectorAll('[data-expand="main"]').forEach(control=>control.textContent=expanded?'Restore':'Maximize');
  production.classList.remove('rp-side-hidden','rp-main-hidden');
  production.style.gridTemplateColumns=expanded?'minmax(0,1fr)':'';
 }
 if(button.dataset.expand==='side')production.classList.toggle('rp-side-hidden');
});
production.addEventListener('keydown',event=>{const face=event.target.closest('[data-camera-view]');if(!face||!['Enter',' '].includes(event.key))return;event.preventDefault();face.click();});
function selectSideView(view){
 if(!['front','side','back','left','top','bottom'].includes(view))view='side';
 production.querySelectorAll('[data-side-view]').forEach(button=>{const active=button.dataset.sideView===view;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
 const cube=production.querySelector('.rp-viewport-side .rp-orientation-cube');
 if(cube){cube.classList.remove('rp-cube-front','rp-cube-side','rp-cube-back','rp-cube-left','rp-cube-top','rp-cube-bottom');cube.classList.add('rp-cube-'+view);cube.dataset.orientation=view;}
 production.classList.remove('rp-camera-front','rp-camera-side','rp-camera-back','rp-camera-left','rp-camera-top','rp-camera-bottom');production.classList.add('rp-camera-'+view);
 frame.contentWindow?.royaltySceneStage?.setCamera(view);
 const stage=production.querySelector('.rp-side-stage');if(!stage)return;
 const cubeInStage=stage.querySelector('.rp-orientation-cube');stage.replaceChildren();
 const message=document.createElement('div');message.className='empty';
 message.textContent='No scene loaded. Create or import an object to inspect it here.';
 stage.append(message);if(cubeInStage)stage.append(cubeInStage);
}

let syncing=false,refreshTimer=0,canvasObserver=null;
function scheduleSideSync(){if(syncing)return;clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>selectSideView(production.querySelector('[data-side-view].active')?.dataset.sideView||'side'),90);}
function installEditor(){
 const doc=frame.contentDocument;if(!doc||!doc.querySelector('.app-shell'))return false;
 if(doc.documentElement.dataset.royaltyUnified==='yes')return true;
 const appShell=doc.querySelector('.app-shell'),workspace=doc.querySelector('.workspace'),canvasCard=doc.querySelector('.canvas-card');
 if(!appShell||!workspace||!canvasCard)return false;
 const dock=doc.createElement('section');dock.className='royalty-inner-dock';dock.innerHTML='<div class="royalty-inner-tabs"><button data-inner="tools">Tools</button><button data-inner="brief">Character</button><button data-inner="ai">AI Forge</button><button data-inner="rig">Rig</button><button data-inner="motion">Motion</button><button data-inner="sheet">Assets</button></div><div class="royalty-inner-panels"><div data-inner-panel="tools"></div><div data-inner-panel="brief" hidden></div><div data-inner-panel="ai" hidden></div><div data-inner-panel="rig" hidden></div><div data-inner-panel="motion" hidden></div><div data-inner-panel="sheet" hidden></div></div>';
 const innerStyle=doc.createElement('style');innerStyle.textContent=`
 html,body,#app{background:#777d80!important;color:#e7e9e9!important;max-width:none!important;width:100%!important;height:100%!important;min-height:0!important;margin:0!important;padding:0!important;overflow:hidden!important}
 .app-shell{display:flex!important;flex-direction:column!important;gap:0!important;height:100%!important;min-height:0!important}
 .topbar,.brief,.ai-generator,.sheet-card,.project-tools,.pro-lab,#character-rig-studio{display:none}
 .workspace{display:flex!important;flex:1 1 auto!important;flex-direction:column!important;min-height:0!important;height:100%!important;margin:0!important;padding:0!important}
 .canvas-card{display:flex!important;flex:1 1 auto!important;flex-direction:column!important;min-height:0!important;height:100%!important;width:100%!important;margin:0!important;padding:5px!important;border:0!important;border-radius:0!important;background:#777d80!important;box-shadow:none!important}
 .canvas-heading{padding:3px 5px!important;margin:0 0 5px!important}
 .canvas-heading h2{font-size:12px!important;color:#202527!important}
 .canvas-export-actions{display:none!important}
 .canvas-tools{padding:0 5px!important;margin:0 0 4px!important}
 .canvas-card button,.royalty-inner-dock button,.canvas-card select,.royalty-inner-dock select{font:500 11px/1.25 Inter,system-ui,sans-serif!important;padding:5px 9px!important;min-height:28px!important}
 .stage{flex:1 1 auto!important;width:100%!important;height:auto!important;min-height:0!important;max-height:none!important;border-radius:3px!important;background-color:#777d80!important;background-image:linear-gradient(#a8adaf45 1px,transparent 1px),linear-gradient(90deg,#a8adaf45 1px,transparent 1px)!important;background-size:28px 28px!important}
 .stage svg{width:100%!important;height:100%!important;max-height:none!important;object-fit:contain!important;transform-origin:center!important}
 .stage #canvas{position:relative;z-index:1}
 .stage-tags{display:none!important}
 .control-heading,.view-tabs,.stats,.callout{display:none!important}
 .royalty-inner-dock{flex:0 0 auto;margin-top:4px;border:1px solid #4b5355;border-radius:6px;background:#202629;color:#e6e8e8;overflow:hidden}
 .royalty-inner-tabs{display:flex;flex-wrap:wrap;gap:3px;padding:3px;background:#252c2f;border-bottom:1px solid #454d50}
 .royalty-inner-tabs button{border:1px solid #4b5557;border-radius:4px;background:#30383b;color:#e3e7e7;padding:5px 9px;font:600 11px/1.2 Inter,system-ui,sans-serif;min-height:28px}
 .royalty-inner-tabs button.active{background:#515a5d;border-color:#a4adaf}
 .royalty-inner-panels{padding:7px;max-height:145px;overflow:auto;font-size:12px;line-height:1.35}
 .royalty-inner-panels>[hidden]{display:none!important}
 .royalty-inner-panels .toolkit{display:block!important;max-height:none!important;overflow:visible!important;box-shadow:none!important;background:transparent!important;border:0!important;padding:0!important}
 .royalty-inner-panels .tool-section{border-color:#454d50!important;padding:6px 0!important}
 .royalty-inner-panels button{font:500 11px/1.25 Inter,system-ui,sans-serif!important;padding:5px 9px!important;min-height:28px!important}
 .royalty-inner-panels .tool-section button,.royalty-inner-panels .secondary-btn{background:#30383b!important;color:#e6e8e8!important;border-color:#586164!important}
 .royalty-inner-panels .primary{background:#c3a467!important;color:#181818!important;border-color:#d6bd8e!important}
 .royalty-inner-panels .ai-generator,.royalty-inner-panels .brief,.royalty-inner-panels .sheet-card,.royalty-inner-panels .pro-lab,.royalty-inner-panels #character-rig-studio{display:block!important;margin:0!important;max-width:none!important}
 .royalty-inner-panels .card{background:#282f32!important;border-color:#4b5557!important}
 .royalty-inner-panels input,.royalty-inner-panels textarea,.royalty-inner-panels select{background:#171c1f!important;color:#edf0ef!important;border-color:#4b5557!important}
 .royalty-inner-panels h1,.royalty-inner-panels h2,.royalty-inner-panels h3,.royalty-inner-panels label{color:#e5e8e8!important}
 .royalty-inner-panels p,.royalty-inner-panels .help{color:#b7c0c1!important}
 @media(max-width:650px){.stage{min-height:0!important}.royalty-inner-panels{max-height:110px}.royalty-inner-tabs button{flex:0 0 auto}}
 `;
 doc.head.append(innerStyle);
 const panels={tools:dock.querySelector('[data-inner-panel="tools"]'),brief:dock.querySelector('[data-inner-panel="brief"]'),ai:dock.querySelector('[data-inner-panel="ai"]'),rig:dock.querySelector('[data-inner-panel="rig"]'),motion:dock.querySelector('[data-inner-panel="motion"]'),sheet:dock.querySelector('[data-inner-panel="sheet"]')};
 const toolkit=workspace.querySelector('.toolkit');if(toolkit)panels.tools.append(toolkit);
 const move=(selector,panel)=>{const el=doc.querySelector(selector);if(el)panels[panel].append(el);};
 move('.brief','brief');move('.ai-generator','ai');move('#character-rig-studio','rig');move('.pro-lab','motion');move('.sheet-card','sheet');move('.project-tools','sheet');
 appShell.append(dock);
 const tabs=[...dock.querySelectorAll('[data-inner]')];
 function setInner(name){tabs.forEach(b=>b.classList.toggle('active',b.dataset.inner===name));dock.querySelectorAll('[data-inner-panel]').forEach(p=>p.hidden=p.dataset.innerPanel!==name);}
 dock.addEventListener('click',e=>{const b=e.target.closest('[data-inner]');if(b)setInner(b.dataset.inner);});
 setInner('tools');
 const canvas=doc.querySelector('#canvas');
 if(canvas){canvas.replaceChildren();canvas.setAttribute('aria-label','Empty production canvas');const rig=doc.querySelector('#rig-overlay');if(rig)rig.replaceChildren();const ref=doc.querySelector('#imported-png-reference');if(ref){ref.removeAttribute('src');ref.hidden=true;}const deform=doc.querySelector('#rig-deform-preview');if(deform)deform.hidden=true;canvasObserver=new MutationObserver(()=>{if(!syncing)scheduleSideSync();});canvasObserver.observe(canvas,{childList:true,subtree:true,attributes:true});}
 const sceneStage=createSceneStage(doc,{stage:doc.querySelector('.stage'),storageKey:'royalty-2d-scene-stage-v1'});doc.defaultView.royaltySceneStage=sceneStage;
 doc.documentElement.dataset.royaltyUnified='yes';
 const initialScene=sceneStage.getState();production.classList.toggle('rp-mode-3d',initialScene.mode==='3d');production.classList.toggle('rp-mode-2d',initialScene.mode!=='3d');production.querySelectorAll('[data-mode]').forEach(control=>{const active=control.dataset.mode===initialScene.mode;control.classList.toggle('active',active);control.setAttribute('aria-pressed',String(active));});
 doc.addEventListener('click',e=>{if(e.target.closest('button,input,select,textarea'))scheduleSideSync();},true);
 doc.addEventListener('change',scheduleSideSync,true);
 doc.addEventListener('input',scheduleSideSync,true);
 const projectName=production.querySelector('.project-name'),characterName=doc.querySelector('#character-name');
 if(projectName&&characterName){projectName.value=characterName.value||projectName.value;projectName.addEventListener('change',()=>{characterName.value=projectName.value;characterName.dispatchEvent(new Event('change',{bubbles:true}));});}
 selectSideView('side');
 return true;
}
frame.addEventListener('load',()=>{let attempts=0;const timer=setInterval(()=>{attempts++;if(installEditor()||attempts>30){clearInterval(timer);if(attempts>30)console.warn('Royalty inner editor dock did not finish mounting.');}},150);});
if(frame.contentDocument?.readyState==='complete')installEditor();
activateDock('animation');
production.querySelector('.rp-dock').classList.add('rp-collapsed');
selectSideView('side');

const divider=production.querySelector('.rp-divider');
let resizing=false;
divider.addEventListener('pointerdown',event=>{if(production.classList.contains('rp-main-expanded')||production.classList.contains('rp-side-hidden'))return;resizing=true;divider.setPointerCapture?.(event.pointerId);event.preventDefault();});
divider.addEventListener('pointermove',event=>{if(!resizing)return;const rect=production.getBoundingClientRect(),left=Math.max(320,Math.min(rect.width-230,event.clientX-rect.left));production.style.gridTemplateColumns=left+'px 6px minmax(200px,1fr)';});
const stopResize=()=>{resizing=false;};
divider.addEventListener('pointerup',stopResize);divider.addEventListener('pointercancel',stopResize);
divider.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();const rect=production.getBoundingClientRect(),current=parseFloat(getComputedStyle(production).gridTemplateColumns.split(' ')[0])||rect.width*.75,next=Math.max(320,Math.min(rect.width-230,current+(event.key==='ArrowRight'?24:-24)));production.style.gridTemplateColumns=next+'px 6px minmax(200px,1fr)';});



/* Professional workspace refinement: vertical tool rail, bottom timeline, compact viewport cubes. */
(()=>{
 const root=document.querySelector('.royalty-production');
 if(!root||root.dataset.professionalLayout==='yes')return;
 root.dataset.professionalLayout='yes';
 const css=document.createElement('style');
 css.textContent=`
 .royalty-production{grid-template-columns:minmax(0,3fr) 6px minmax(210px,1fr) 58px!important;grid-template-rows:auto minmax(0,1fr) minmax(116px,20vh)!important;gap:7px!important;position:relative!important}
 .rp-viewport-main{grid-column:1!important;grid-row:2!important}
 .rp-divider{grid-column:2!important;grid-row:2!important}
 .rp-viewport-side{grid-column:3!important;grid-row:2!important}
 .rp-dock-tabs{grid-column:4!important;grid-row:2!important;display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;flex-wrap:nowrap!important;overflow:auto!important;min-width:0!important;max-height:none!important;height:100%!important;padding:5px!important;gap:6px!important;border:1px solid #3d4547!important;border-radius:7px!important;background:#202629!important}
 .rp-dock-tabs .rp-button{width:100%!important;min-height:42px!important;white-space:normal!important;padding:6px 3px!important;font-size:10px!important;line-height:1.2!important;flex:0 0 auto!important}
 .rp-dock{grid-column:1/4!important;grid-row:3!important;min-height:0!important;height:100%!important;max-height:none!important;overflow:hidden!important;border-radius:7px!important}
 .rp-dock-panel{height:100%!important;max-height:none!important;min-height:0!important;overflow:auto!important}
 .rp-dock-panel[hidden]{display:none!important}
 .rp-viewport-side .rp-side-controls{min-height:36px!important;height:36px!important;flex:0 0 36px!important;justify-content:flex-start!important}
 .rp-viewport-side .rp-side-controls .rp-orientation-cube{display:none!important}
 .rp-side-stage{position:relative!important;min-height:0!important}
 .rp-orientation-cube{position:absolute!important;right:8px!important;bottom:8px!important;z-index:8!important;flex:0 0 42px!important;width:42px!important;height:42px!important;opacity:.5!important;transition:opacity .18s ease,filter .18s ease!important;filter:drop-shadow(0 2px 4px #10141866)!important}
 .rp-orientation-cube:hover,.rp-orientation-cube:focus-within{opacity:1!important}
 .rp-cube-3d{left:7px!important;top:7px!important;width:28px!important;height:28px!important;transform:translateZ(-14px) rotateX(-18deg) rotateY(-32deg)}
 .rp-cube-face{width:28px!important;height:28px!important;font-size:6px!important;border-color:#f0dfb8aa!important}
 .rp-cube-face.front{transform:rotateY(0deg) translateZ(14px)!important}.rp-cube-face.side{transform:rotateY(90deg) translateZ(14px)!important}.rp-cube-face.back{transform:rotateY(180deg) translateZ(14px)!important}.rp-cube-face.left{transform:rotateY(-90deg) translateZ(14px)!important}.rp-cube-face.top{transform:rotateX(90deg) translateZ(14px)!important}.rp-cube-face.bottom{transform:rotateX(-90deg) translateZ(14px)!important}
 .rp-cube-side .rp-cube-3d{transform:translateZ(-14px) rotateX(-8deg) rotateY(-90deg)!important}.rp-cube-back .rp-cube-3d{transform:translateZ(-14px) rotateX(-8deg) rotateY(-180deg)!important}.rp-cube-left .rp-cube-3d{transform:translateZ(-14px) rotateX(-8deg) rotateY(90deg)!important}.rp-cube-top .rp-cube-3d{transform:translateZ(-14px) rotateX(-90deg) rotateY(0deg)!important}.rp-cube-bottom .rp-cube-3d{transform:translateZ(-14px) rotateX(90deg) rotateY(0deg)!important}
 .rp-main-cube{right:10px!important;bottom:10px!important}.rp-main-camera-side .rp-3d-floor{transform:perspective(700px) rotateX(58deg) rotateZ(-90deg)!important}.rp-main-camera-back .rp-3d-floor{transform:perspective(700px) rotateX(58deg) rotateZ(180deg)!important}.rp-main-camera-left .rp-3d-floor{transform:perspective(700px) rotateX(58deg) rotateZ(90deg)!important}.rp-main-camera-top .rp-3d-floor{top:0!important;height:100%!important;transform:none!important;background-size:30px 30px!important}.rp-main-camera-bottom .rp-3d-floor{top:0!important;height:100%!important;transform:perspective(700px) rotateX(180deg)!important}
 .rp-side-stage>.rp-orientation-cube{right:8px!important;bottom:8px!important}
 .rp-viewport-main>.rp-main-host{z-index:1}
 .rp-viewport-main>.rp-3d-guides{z-index:2}
 .rp-viewport-main>.rp-main-cube{z-index:9}
 .rp-assets{grid-template-columns:minmax(170px,230px) minmax(0,1fr)!important;gap:10px!important}
 .rp-assets-list{grid-template-columns:repeat(auto-fill,minmax(112px,1fr))!important;gap:7px!important}
 .rp-asset-card{padding:7px!important}
 .rp-asset-card img{height:70px!important}
 .rp-inner-library{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:7px}
 .royalty-production .rp-dock-tabs [data-dock="assets"]{border-color:#b99a59!important}
 @media(max-width:900px){.royalty-production{grid-template-columns:minmax(0,1fr) 6px minmax(180px,.42fr) 54px!important;grid-template-rows:auto minmax(380px,1fr) minmax(110px,20vh)!important}.rp-dock-tabs .rp-button{font-size:9px!important;min-height:38px!important}}
 @media(max-width:680px){.royalty-production{grid-template-columns:minmax(0,1fr) 54px!important;grid-template-rows:auto minmax(300px,52vh) minmax(180px,30vh) minmax(112px,18vh)!important}.rp-viewport-main{grid-column:1!important;grid-row:2!important}.rp-divider{display:none!important}.rp-viewport-side{grid-column:1!important;grid-row:3!important;min-height:0!important}.rp-dock-tabs{grid-column:2!important;grid-row:2/4!important;flex-direction:column!important;overflow:auto!important}.rp-dock{grid-column:1/3!important;grid-row:4!important;max-height:none!important}.rp-dock-panel{max-height:none!important}.rp-dock-tabs .rp-button{font-size:9px!important;min-height:36px!important}.rp-assets{grid-template-columns:1fr!important}.rp-assets-list{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))!important}}
 @media(prefers-reduced-motion:reduce){.rp-orientation-cube{transition:none!important}}
 `;
 document.head.append(css);
 const tabs=root.querySelector('.rp-dock-tabs'),dock=root.querySelector('.rp-dock');
 if(tabs&&dock)root.insertBefore(tabs,dock);
 const sideCube=root.querySelector('.rp-orientation-cube');
 const sideStage=root.querySelector('.rp-side-stage');
 if(sideCube&&sideStage)sideStage.append(sideCube);
 const mainViewport=root.querySelector('.rp-viewport-main');
 if(mainViewport){
  const cube=document.createElement('div');cube.className='rp-orientation-cube rp-main-cube rp-cube-front';cube.dataset.mainOrientation='front';cube.setAttribute('role','group');cube.setAttribute('aria-label','Main viewport orientation cube');
  cube.innerHTML='<div class="rp-cube-3d"><button class="rp-cube-face front" type="button" data-main-camera-view="front" aria-label="Main front view">FRONT</button><button class="rp-cube-face side" type="button" data-main-camera-view="side" aria-label="Main side view">SIDE</button><button class="rp-cube-face back" type="button" data-main-camera-view="back" aria-label="Main back view">BACK</button><button class="rp-cube-face left" type="button" data-main-camera-view="left" aria-label="Main left view">LEFT</button><button class="rp-cube-face top" type="button" data-main-camera-view="top" aria-label="Main top view">TOP</button><button class="rp-cube-face bottom" type="button" data-main-camera-view="bottom" aria-label="Main bottom view">BOTTOM</button></div>';
  mainViewport.append(cube);
 }
 const orientationMap={front:'rp-cube-front',side:'rp-cube-side',back:'rp-cube-back',left:'rp-cube-left',top:'rp-cube-top',bottom:'rp-cube-bottom'};
 const mainCube=mainViewport?.querySelector('.rp-main-cube');
 root.addEventListener('click',event=>{
  const face=event.target.closest('[data-main-camera-view]');
  if(!face)return;
  const view=face.dataset.mainCameraView;
  if(!orientationMap[view]||!mainCube)return;
  Object.values(orientationMap).forEach(name=>mainCube.classList.remove(name));
  mainCube.classList.add(orientationMap[view]);
  mainCube.dataset.mainOrientation=view;
  root.dataset.mainCameraView=view;root.classList.remove('rp-main-camera-front','rp-main-camera-side','rp-main-camera-back','rp-main-camera-left','rp-main-camera-top','rp-main-camera-bottom');root.classList.add('rp-main-camera-'+view);
  const editorStage=frame.contentDocument?.querySelector('.stage');if(editorStage){editorStage.classList.remove('rp-camera-front','rp-camera-side','rp-camera-back','rp-camera-left','rp-camera-top','rp-camera-bottom');editorStage.classList.add('rp-camera-'+view);}frame.contentWindow?.royaltySceneStage?.setCamera(view);
 });
 if(mainCube){
  const cubeStyle=document.createElement('style');
  cubeStyle.textContent='.rp-main-cube.rp-cube-front .rp-cube-3d{transform:translateZ(-14px) rotateX(-8deg) rotateY(0deg)!important}.rp-main-cube.rp-cube-left .rp-cube-3d{transform:translateZ(-14px) rotateX(-8deg) rotateY(90deg)!important}.rp-main-cube.rp-cube-bottom .rp-cube-3d{transform:translateZ(-14px) rotateX(90deg) rotateY(0deg)!important}';
  document.head.append(cubeStyle);
 }
})();


/* Workspace-wide layout correction: reclaim shell space, widen the tool rail,
   and keep editor navigation in one vertical dock. */
(()=>{
 const root=document.querySelector('.royalty-production');
 if(!root||root.dataset.workspaceLayoutCorrection==='yes')return;
 root.dataset.workspaceLayoutCorrection='yes';
 const style=document.createElement('style');
 style.textContent=`
 .royalty-shell{padding:6px 8px 8px!important;gap:0!important}
 .royalty-head{margin:0 0 4px!important;min-height:38px!important;flex-basis:38px!important}
 .royalty-production{grid-template-columns:minmax(0,3fr) 5px minmax(220px,1fr) 88px!important;grid-template-rows:auto minmax(0,1fr) minmax(100px,16vh)!important;gap:5px!important}
 .rp-dock-tabs{grid-column:4!important;grid-row:2!important;padding:4px!important;gap:4px!important}
 .rp-dock-tabs .rp-button{min-height:34px!important;padding:5px 4px!important;font-size:10px!important;line-height:1.15!important;border-radius:5px!important}
 .rp-inner-rail-button{min-height:30px!important;padding:4px 3px!important;font-size:9px!important;white-space:normal!important;overflow-wrap:anywhere!important}
 .rp-rail-separator{margin:3px 1px 1px!important;padding-top:5px!important}
 .rp-dock{grid-column:1/4!important;grid-row:3!important}
 .rp-dock-tabs .rp-button[data-dock],.rp-dock-tabs .rp-inner-rail-button{flex:0 0 auto!important}
 .rp-dock-panel{padding:7px!important}
 .royalty-production.rp-side-hidden,.royalty-production.rp-main-expanded{grid-template-columns:minmax(0,1fr) 88px!important}
 .royalty-production.rp-side-hidden .rp-dock-tabs,.royalty-production.rp-main-expanded .rp-dock-tabs{grid-column:2!important}
 .royalty-production.rp-side-hidden .rp-dock,.royalty-production.rp-main-expanded .rp-dock{grid-column:1!important}
 .royalty-production.rp-main-hidden{grid-template-columns:minmax(0,3fr) 5px minmax(220px,1fr) 88px!important}
 @media(max-width:900px) and (min-width:681px){
  .royalty-shell{padding:5px 6px 6px!important}
  .royalty-production{grid-template-columns:minmax(0,2.5fr) 5px minmax(190px,1fr) 78px!important;gap:5px!important}
  .rp-dock-tabs .rp-button{min-height:32px!important;font-size:9px!important;padding:4px 3px!important}
 }
 @media(max-width:680px){
  .royalty-shell{padding:5px!important}
  .royalty-head{margin-bottom:4px!important}
  .royalty-production{grid-template-columns:minmax(0,1fr) 72px!important;grid-template-rows:auto minmax(300px,52vh) minmax(170px,28vh) minmax(105px,17vh)!important;gap:5px!important}
  .rp-dock-tabs{grid-column:2!important;grid-row:2/4!important;gap:3px!important;padding:3px!important}
  .rp-dock-tabs .rp-button{min-height:30px!important;font-size:8px!important;padding:3px 2px!important}
  .rp-inner-rail-button{min-height:28px!important;font-size:8px!important}
  .rp-dock{grid-column:1/3!important;grid-row:4!important}
 }
 @media(prefers-reduced-motion:reduce){.rp-dock-tabs *{transition:none!important}}
 `;
 document.head.append(style);
 const applyEditorFix=()=>{
  const editor=frame.contentDocument;
  if(!editor||!editor.documentElement)return;
  if(!document.getElementById('rp-workspace-layout-fix')){
   const editorStyle=editor.createElement('style');
   editorStyle.id='rp-workspace-layout-fix';
   editorStyle.textContent=`
    #export-png-top,#export{display:none!important}
    .royalty-inner-tabs{display:none!important}
    .royalty-inner-panels{padding:7px!important;max-height:none!important;overflow:auto!important}
    .royalty-inner-panels>[hidden]{display:none!important}
    .royalty-inner-panels [data-inner-panel]{min-width:0}
    .royalty-inner-panels .card,.royalty-inner-panels .toolkit,.royalty-inner-panels .tool-section{box-sizing:border-box!important}
    .royalty-inner-panels .card{padding:9px!important;margin:0 0 7px!important;border-radius:7px!important}
    .royalty-inner-panels .toolkit{padding:0!important;margin:0!important}
    .royalty-inner-panels .tool-section{padding:7px 0!important;margin:0!important}
    .royalty-inner-panels .tool-title{font-size:11px!important;line-height:1.25!important}
    .royalty-inner-panels .help,.royalty-inner-panels p{font-size:10px!important;line-height:1.35!important;margin:4px 0 7px!important}
    .rp-animation-character-library{display:grid;gap:6px;margin:0 0 10px}
    .rp-animation-library-group{border:1px solid #41494b;border-radius:7px;background:#1b2225;overflow:hidden}
    .rp-animation-library-group>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:9px 11px;color:#e8e9e4;font:600 11px/1.2 Inter,system-ui,sans-serif;letter-spacing:.35px}
    .rp-animation-library-group>summary::-webkit-details-marker{display:none}
    .rp-animation-library-group>summary:after{content:'+';color:#c3a467;font-size:16px;font-weight:400}
    .rp-animation-library-group[open]>summary:after{content:'−'}
    .rp-character-library-section{display:block!important;width:100%!important;box-sizing:border-box!important;padding:7px 10px 10px!important;margin:0!important;border:0!important;border-top:1px solid #343d40!important;background:transparent!important}
    .rp-character-library-section .tool-title,.rp-character-library-section .help{display:none!important}
    .rp-character-library-section .expression-grid,.rp-character-library-section .mouth-grid,.rp-character-library-section .hand-grid{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:8px!important;margin:0!important}
    .rp-character-library-section button{display:grid!important;place-items:center!important;flex:0 0 40px!important;width:40px!important;min-width:40px!important;height:40px!important;min-height:40px!important;padding:5px!important;border-radius:50%!important;background:#252d30!important;border:1px solid #566164!important;box-shadow:none!important}
    .rp-character-library-section button svg{width:20px!important;height:20px!important;display:block!important;fill:none!important;stroke:#d6dadd!important;stroke-width:1.7!important;stroke-linecap:round!important;stroke-linejoin:round!important}
    .rp-character-library-section button span{display:none!important}
    .rp-character-library-section button.selected{border-color:#e0c17d!important;background:#4a3d24!important;box-shadow:0 0 0 2px #c3a46733!important}
    .rp-character-library-section button.selected svg{stroke:#f0d69e!important}
    .rp-character-library-section button:focus-visible{outline:2px solid #e0c17d!important;outline-offset:2px!important}
    .rp-animation-library-group #rig{accent-color:#c3a467;width:15px;height:15px}
    .rp-animation-library-group .check-row{display:flex;align-items:center;gap:8px;padding:2px 0;color:#d8dddd;font-size:11px}
    @media(max-width:650px){.rp-character-library-section{padding:7px!important}.rp-character-library-section .expression-grid,.rp-character-library-section .mouth-grid,.rp-character-library-section .hand-grid{gap:6px!important}.rp-character-library-section button{flex-basis:38px!important;width:38px!important;min-width:38px!important;height:38px!important;min-height:38px!important}}
    .royalty-inner-panels button,.royalty-inner-panels input,.royalty-inner-panels select,.royalty-inner-panels textarea{box-sizing:border-box!important}
    @media(max-width:650px){.royalty-inner-panels{max-height:none!important}.rp-expression-library-section .expression-grid{grid-template-columns:repeat(auto-fill,minmax(52px,1fr))!important}}
   `;
   document.head.append(editorStyle);
  }
  const tabs=editor.querySelector('.royalty-inner-tabs');
  if(tabs){tabs.style.setProperty('display','none','important');tabs.setAttribute('aria-hidden','true');}
  const toolkit=editor.querySelector('.toolkit');
  const animationPanel=document.querySelector('.royalty-production [data-dock-panel="animation"]');
  if(!toolkit||!animationPanel)return;
  const poseSections=[...toolkit.querySelectorAll('.tool-section')].filter(section=>{
   const heading=section.querySelector('.tool-title');
   return /facial expressions|mouth shapes|hand poses|rigging guide/i.test(heading?.textContent||'');
  });
  const groups=[
   {match:/facial expressions/i,label:'Expressions'},
   {match:/mouth shapes/i,label:'Mouth Shapes'},
   {match:/hand poses/i,label:'Hand Poses'},
   {match:/rigging guide/i,label:'Rigging Guides'}
  ];
  const library=document.createElement('section');
  library.className='rp-animation-character-library';
  library.setAttribute('aria-label','Character pose and rigging controls');
  for(const group of groups){
   const section=poseSections.find(item=>group.match.test(item.querySelector('.tool-title')?.textContent||''));
   if(!section)continue;
   const details=document.createElement('details');
   details.className='rp-animation-library-group';
   details.open=group.label==='Expressions';
   const summary=document.createElement('summary');
   summary.textContent=group.label;
   details.append(summary);
   section.classList.add('rp-character-library-section');
   section.querySelector('.tool-title')?.setAttribute('aria-hidden','true');
   section.querySelectorAll('button').forEach(button=>{
    const label=button.querySelector('span')?.textContent?.trim()||button.textContent.trim();
    button.title=label;
    button.setAttribute('aria-label',label);
    const type=button.dataset.expression||button.dataset.mouth||button.dataset.hand||'pose';
    if(!button.querySelector('svg')){
     let drawing='<circle cx="12" cy="12" r="8"/><path d="M8 15q4 3 8 0"/>';
     if(button.dataset.expression){
      const mouths={happy:'M7 14q5 6 10 0',surprised:'M10 13a2 3 0 1 0 4 0a2 3 0 1 0 -4 0',sad:'M7 17q5 -5 10 0',silly:'M7 14q5 5 10 -1',angry:'M7 16l10 -4'};
      drawing='<circle cx="8.5" cy="9.5" r="1"/><circle cx="15.5" cy="9.5" r="1"/><path d="'+(mouths[type]||mouths.happy)+'"/>';
      if(type==='angry')drawing+='<path d="M6 6l5 2M18 6l-5 2"/>';
     }else if(button.dataset.mouth){
      const paths={REST:'M5 12h14',AI:'M8 6q4 -4 8 0v12q-4 4-8 0z',E:'M5 9q7 -3 14 0M5 15q7 3 14 0',O:'M12 5a6 7 0 1 0 0 14a6 7 0 1 0 0 -14',U:'M7 9q5 8 10 0',FV:'M5 8h14M7 13q5 6 10 0',MBP:'M5 12h14M8 9l8 6',L:'M5 9q7 5 14 0M12 12v6'};
      drawing=paths[type]||paths.REST;
     }else if(button.dataset.hand){
      const hands={open:'M12 20V8m0 4L7 7m5 5l5-5M7 7V3m5 5V2m5 5V3',fist:'M7 11V7q0-2 2-2t2 2V5q0-2 2-2t2 2v2q0-2 2-2t2 2v7q0 6-6 6h-2q-5 0-5-5z',point:'M12 20V3m0 0l-3 3m3-3l3 3M8 20h8',wave:'M12 20V8m0 3L7 6m5 5l5-5M7 6V3m5 5V2m5 5V3',pinch:'M8 19l3-7m0 0l-2-5m2 5l5-4m-5 4l5 5',thumb:'M9 20V10l4-7q3 0 2 4l-1 3h5q2 0 1 3l-2 6q-1 2-3 2z'};
      drawing=hands[type]||hands.open;
     }
     const svg=editor.createElementNS('http://www.w3.org/2000/svg','svg');
     svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
     const path=editor.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',drawing);svg.append(path);
     const oldGlyph=button.querySelector('b');if(oldGlyph)oldGlyph.replaceWith(svg);else button.prepend(svg);
    }
   });
   details.append(section);library.append(details);
  }
  if(!animationPanel.querySelector('.rp-animation-character-library'))animationPanel.prepend(library);
  toolkit.style.display='none';
  const rigging=animationPanel.querySelector('.rp-animation-library-group:last-child input#rig');
  if(rigging)rigging.setAttribute('aria-label','Show rigging guides on the canvas');
  if(!editor.documentElement.dataset.rpLayoutRepairObserver){
   editor.documentElement.dataset.rpLayoutRepairObserver='yes';
   const observer=new MutationObserver(applyEditorFix);
   observer.observe(editor.documentElement,{childList:true,subtree:true});
  }
 };
 frame.addEventListener('load',applyEditorFix);
 applyEditorFix();
})();

/* Main-screen panel takeover, plus visible viewport input guidance. */
(()=>{
 const root=document.querySelector('.royalty-production');if(!root)return;
 const style=document.createElement('style');
 style.textContent=`
 .royalty-production .rp-viewport-main{position:relative!important;display:flex!important;flex-direction:column!important;min-width:0!important;min-height:0!important}
 .royalty-production.rp-main-hidden .rp-viewport-main{display:flex!important;grid-column:1!important;grid-row:2!important}
 .royalty-production.rp-main-hidden .rp-divider{display:block!important}
 .royalty-production.rp-main-hidden .rp-viewport-side{grid-column:3!important;grid-row:2!important}
 .royalty-production.rp-main-hidden .rp-main-host,.royalty-production.rp-main-hidden .rp-3d-guides,.royalty-production.rp-main-hidden .rp-main-cube{display:none!important}
 .royalty-production.rp-main-hidden .rp-dock{display:none!important}
 .rp-focus-host{display:flex;flex:1 1 auto;min-width:0;min-height:0;width:100%;height:100%;overflow:auto;background:#202629;color:#e6e8e8}
 .rp-focus-host[hidden]{display:none!important}
 .rp-focus-host>.rp-dock-panel{display:block!important;flex:1 1 auto;width:100%;height:100%!important;max-height:none!important;min-height:0!important;overflow:auto!important;padding:14px!important;box-sizing:border-box}
 .rp-focus-host>.rp-dock-panel[hidden]{display:block!important}
 .rp-input-hints{position:absolute;z-index:12;left:10px;bottom:9px;display:flex;align-items:center;flex-wrap:wrap;gap:5px 9px;max-width:min(90%,720px);padding:6px 9px;border:1px solid #4c5558;border-radius:6px;background:#171c1fdc;color:#d8dddd;font:500 10px/1.25 Inter,system-ui,sans-serif;pointer-events:none}
 .rp-input-hints strong{color:#d8bd83;letter-spacing:.8px;font-size:9px}.rp-input-hints span{white-space:nowrap}
 .rp-input-hints kbd{display:inline-block;padding:2px 4px;border:1px solid #697477;border-radius:3px;background:#2b3336;color:#f0f1ed;font:600 9px/1.2 Inter,system-ui,sans-serif}
 .rp-main-hidden .rp-input-hints{display:none!important}
 @media(max-width:680px){.rp-input-hints{left:5px;right:5px;bottom:5px;max-width:none;gap:4px 7px;padding:5px 7px;font-size:9px}.rp-input-hints span{white-space:normal}}
 `;document.head.append(style);
})();
