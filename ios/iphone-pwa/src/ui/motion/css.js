// The movements themselves, named once and used everywhere. Only translate, scale and opacity move (the phone's graphics part does that alone); the one exception is a fold, which has to push what is under it.
// translate and scale, not transform: the sheets that follow the finger (src/ui/bottomSheet.js) keep their transform.
import { T, EASE } from "./tokens.js";

export const MOTION_CSS = `
/* pages */
@keyframes fade{from{opacity:0}}
@keyframes up{from{transform:translateY(100%)}}
@keyframes pop{from{opacity:0;transform:translateY(8px)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes bz-wave{0%,100%{transform:scaleY(.42)}38%{transform:scaleY(1.75)}70%{transform:scaleY(.42)}}
@keyframes bz-in{from{opacity:0}}
@keyframes mo-push{from{translate:100% 0}}
@keyframes mo-under{to{translate:-26% 0;opacity:.55}}
@keyframes mo-pull{to{translate:100% 0}}
@keyframes mo-back{from{translate:-26% 0;opacity:.55}}
@keyframes mo-in{from{opacity:0;translate:0 var(--go-y,0)}}
@keyframes mo-open{from{opacity:0;scale:.86}}
@keyframes mo-fade{to{opacity:0}}
@keyframes mo-sink{to{translate:0 100%}}
.mo-shot,.mo-live{position:fixed;top:0;bottom:0;overflow:hidden;pointer-events:none;will-change:translate}
.mo-live{pointer-events:auto;z-index:1;margin:0!important}.mo-live .hm-nav,.mo-shot .hm-nav{translate:0 var(--y,0)}      /* inside a page that moves, "fixed" counts from the page */
.mo-shot *{animation:none!important}
.mo-shot.mo-f{z-index:0;animation:mo-under ${T.page}ms ${EASE.page} forwards}.mo-live[data-go=f]{box-shadow:var(--sh-3);animation:mo-push ${T.page}ms ${EASE.page}}
.mo-shot.mo-b{z-index:2;box-shadow:var(--sh-3);animation:mo-pull ${T.page}ms ${EASE.page} forwards}.mo-live[data-go=b]{animation:mo-back ${T.page}ms ${EASE.page}}
.mo-shot.mo-t{z-index:2;animation:mo-fade ${T.press}ms ease-out forwards}.mo-shot.mo-t .hm-nav{display:none}.mo-shot.mo-t .scr{background:none}
.mo-shot.mo-c{z-index:90;animation:mo-fade ${T.open}ms ease-out forwards}
#app[data-go=t] .scr>*:not(.hm-nav){--go-y:14px;animation:mo-in ${T.open}ms ${EASE.out} var(--go-late,0ms) backwards}
#app[data-go=c] .ks-hero>*{--go-y:14px;animation:mo-in ${T.page}ms ${EASE.out} var(--go-late,0ms) backwards}
#app[data-go=c] .ks-sheet,#app[data-go=c] .hs-sheet{--go-y:40%;animation:mo-in ${T.page}ms ${EASE.page} var(--go-late,0ms) backwards}
/* sheets and messages */
.sheet,.k-over .k-sheet{animation:up ${T.open}ms ${EASE.page}}.scrim,.k-over .ks-scrim{animation:fade ${T.move}ms ease-out}.toast{animation:pop ${T.move}ms ${EASE.out}}
#app[data-over-still] :is(.scrim,.sheet,.ks-scrim,.k-ask),#app[data-toast-still] .toast{animation:none}
.mo-out{pointer-events:none;animation:mo-fade ${T.move}ms ease-out forwards}.sheet.mo-out,.k-over.mo-out .k-sheet{animation:mo-sink ${T.move}ms ease-in forwards}
.pk-list{animation:mo-open ${T.move}ms ${EASE.out}}
/* press */
button:not(.k-grab),summary,.btn{transition:background-color ${T.move}ms ease-out,color ${T.move}ms ease-out,border-color ${T.move}ms ease-out,opacity ${T.move}ms ease-out}
:is(.k-row,.at-w,.at-p,.rec-r,.hm-go):active:not(details,div){opacity:.7}
/* a switch: the white mark glides to the chosen one */
.seg{position:relative;isolation:isolate;--n:2;--i:0}.seg:has(>:nth-child(3)){--n:3}.seg:has(>:nth-child(4)){--n:4}.seg:has(>:nth-child(5)){--n:5}
.seg:has(>[aria-pressed=true]:nth-child(2)){--i:1}.seg:has(>[aria-pressed=true]:nth-child(3)){--i:2}.seg:has(>[aria-pressed=true]:nth-child(4)){--i:3}.seg:has(>[aria-pressed=true]:nth-child(5)){--i:4}
.seg::before{content:"";position:absolute;z-index:-1;top:4px;bottom:4px;left:4px;width:calc((100% - 4px - var(--n)*4px)/var(--n));border-radius:var(--r-3);background:var(--k-sel);box-shadow:var(--sh-1);opacity:0;scale:.9;translate:calc(var(--i)*(100% + 4px)) 0;transition:translate ${T.move}ms ${EASE.out},opacity ${T.move}ms,scale ${T.move}ms ${EASE.out}}
.seg:has(>[aria-pressed=true])::before{opacity:1;scale:1}.k-blue .seg::before{background:#fff}
@supports selector(:has(*)){.seg button[aria-pressed=true],.pg .seg button[aria-pressed=true],.pg.sn .k-blue .seg button[aria-pressed=true]{background:none;box-shadow:none}}
/* ticks */
.at-t svg,.k-tick svg{opacity:0;scale:.3;transition:opacity ${T.press}ms,scale ${T.move}ms ${EASE.out}}[aria-checked=true]>.at-t svg,.k-tick.on svg{opacity:1;scale:1}
.at-t,.k-tick{transition:background-color ${T.move}ms ease-out,border-color ${T.move}ms ease-out,color ${T.move}ms ease-out}
input[type=checkbox]{appearance:none;-webkit-appearance:none;width:24px;height:24px;border:2px solid var(--k-grey);border-radius:var(--r-1);display:inline-grid;place-items:center;background:transparent;transition:background-color ${T.move}ms ease-out,border-color ${T.move}ms ease-out,scale ${T.press}ms ${EASE.out}}
input[type=checkbox]::after{content:"";width:12px;height:6px;margin-top:-3px;border:solid #fff;border-width:0 0 2.5px 2.5px;rotate:-45deg;scale:0;transition:scale ${T.move}ms ${EASE.out}}
input[type=checkbox]:checked{background:var(--k-accent);border-color:var(--k-accent)}input[type=checkbox]:checked::after{scale:1}input[type=checkbox]:active{scale:.9}
/* bars and folds */
.k-progress i,.hm-go i i{transition:width ${T.page}ms ${EASE.out}}
summary>svg:last-child,.k-chev,.hp2-chev,.chev{transition:transform ${T.move}ms ${EASE.out}!important}
@supports (interpolate-size:allow-keywords){:root{interpolate-size:allow-keywords}
details::details-content{height:0;opacity:0;overflow:clip;transition:height ${T.open}ms ${EASE.page},opacity ${T.move}ms ease-out,content-visibility ${T.open}ms allow-discrete}
details[open]::details-content{height:auto;opacity:1}}
::view-transition-old(root),::view-transition-new(root){animation-duration:${T.open}ms}
@media (prefers-reduced-motion:reduce){*,*::before,*::after,*::details-content{animation:none!important;transition:none!important}}`;
