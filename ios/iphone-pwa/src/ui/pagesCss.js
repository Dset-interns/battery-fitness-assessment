// The look of the pages that are plain forms and lists (assessor, athletes, set-up, session, consent, report card, roster, about, manual entry): the
// same page colour, text sizes, rows, round buttons and pill buttons as the test pages (src/ui/kit.js). Looks only: their markup and controls are their own.
// ".pg" is the page, ".sheet" a sheet over it. The printed report (.page) is not touched.
export const PAGES_CSS = `
.pg,.pg .bar{background:var(--k-card);color:var(--k-ink)}
.pg .bar{gap:10px;padding:calc(var(--st) + 8px) 16px 8px;min-height:calc(var(--st) + 60px)}
.pg .bar h1{padding:0;font-size:var(--t-l);font-weight:700;letter-spacing:-.01em}
.pg .bar h1 small{font-size:var(--t-xs);font-weight:400;color:var(--k-grey)}
.pg .main{gap:22px;padding:14px 20px 28px}
.pg .eyebrow,.sheet .eyebrow{font-size:var(--t-s);font-weight:600;letter-spacing:0;text-transform:none;color:var(--k-grey)}
.pg .small,.pg .hint,.pg .sub,.sheet .small,.sheet .sub{font-size:var(--t-s);color:var(--k-grey)}
.pg .sec-h{padding:0}
.pg .seg{background:var(--k-chip);border-radius:var(--r-3)}
.pg .seg button{min-height:44px;border-radius:var(--r-3);color:var(--k-grey);font-size:var(--t-s)}
.pg .seg button small{font-size:var(--t-xs)}
.pg .seg button[aria-pressed=true]{background:var(--k-sel);color:var(--k-ink);box-shadow:var(--sh-1)}
.pg .field label,.pg .field .lab{font-size:var(--t-s);color:var(--k-grey)}
.pg .field input{min-height:52px;box-shadow:none!important;border-radius:var(--r-2)!important;background:var(--k-chip)!important;color:var(--k-ink)!important;font-size:var(--t-m)!important}
.pg .field input:focus{box-shadow:var(--sh-on)!important}
.pg .sigpad{box-shadow:none;border-radius:var(--r-3);border:1px solid var(--k-line)}
.pg .rtb .stk,.pg .rtb thead th{background:var(--k-card)}
.sheet{background:var(--k-card);color:var(--k-ink);border-radius:var(--r-4) var(--r-4) 0 0}
`;

/** The list look of the session page (owner, 25 Dec 2026: "use that everywhere") for the other pages: a grey page, white cards, rows with a small square. Added last. */
export const LISTS_CSS = `
.pg.sn .main{padding-bottom:100px}.pg.sn .bar .sn-b{background:var(--k-card)}.pg.sn .seg{background:var(--k-line)}
.pg.sn .k-fold{background:var(--k-card);border:0;border-radius:var(--r-3);padding:6px 16px!important}
.pg.sn .main>.field input,.pg.sn .main>.row .field input{background:var(--k-card)!important}
.pg.sn .sigpad{background:var(--k-card)}
/* the steps of a test, as the same list */
.hp2-panel,.hpm-body.k-sheet{background:var(--k-page)}.hp2 .hp2-body{padding-left:16px;padding-right:16px;gap:12px}.hp2-body>.k-h1,.hp2-body>.hp2-who{margin-left:4px}
.hp2 .hp2-steps{background:var(--k-card);border-radius:var(--r-3);padding:4px 16px;counter-reset:st}
.hp2 .hp2-step{padding:0}.hp2 .hp2-step+.hp2-step{border-top:1px solid var(--k-line)}.hp2 .hp2-step::before{display:none}
.hp2 .hp2-step summary{min-height:50px;gap:12px}.hp2 .hp2-dot{position:static;width:30px;height:30px;border-radius:var(--r-2);background:var(--k-chip);display:grid;place-items:center;flex:none;font-size:var(--t-s);font-weight:600}
.hp2 .hp2-dot::before{counter-increment:st;content:counter(st)}.hp2 .tips .hp2-dot::before{content:"i"}.hp2 .tips .hp2-dot{background:var(--k-chip)}
.hp2 .hp2-d,.hp2 .hp2-tips{margin:0 26px 12px 42px}.hp2 .hp2-tries li,.hp2 .hpm-d .hpm-in,.hpm-d .hpm-in{background:var(--k-card);box-shadow:none}
.hp2 .hp2-tries .best{box-shadow:var(--sh-on)}
/* the camera set-up */
.hs-sheet.k-sheet{bottom:calc(71px + var(--sb,0px));background:var(--k-page);padding-left:16px;padding-right:16px;gap:10px}.hs-sheet .hs-head{margin:0 4px}.hs-sheet .hs-head .k-plain,.hs-sheet .hs-sel select{background-color:var(--k-card);color:var(--k-ink);height:36px;min-height:0}
.hs-sheet.k-sheet{contain:layout paint}.hs-left{position:absolute;left:0;right:0;top:20px;text-align:center;font-size:var(--t-s);font-weight:600;color:var(--k-ink);opacity:0;pointer-events:none}
.hs-sheet.shut .hs-left{opacity:1;transition:opacity .15s .15s}.hs-sheet.shut>:not(.k-grab,.hs-left){visibility:hidden;transition:visibility 0s .2s}.hs-sheet.shut .k-grab{height:46px;margin-bottom:-18px;align-items:flex-start;padding-top:11px}
.hs-sheet .hs-decl{background:var(--k-card);border:0;border-radius:var(--r-3);padding:4px 16px}.hs-sheet .hs-decl{padding:14px 16px;color:var(--k-ink)}
.hs-w>i{width:30px;height:30px;border-radius:var(--r-2)}
.hs-sheet .hs-note{margin:0;background:var(--k-accent);color:#fff;font-weight:600;border-radius:var(--r-3);padding:4px 16px}
.hs-w{display:flex;align-items:center;gap:12px;padding:10px 0}.hs-w+.hs-w{border-top:1px solid rgba(255,255,255,.22)}.hs-w>i{flex:none;display:grid;place-items:center;background:#fff;color:#5265A0;font-style:normal;font-weight:700}
.hs-extra .warn,.hs-extra [style*="--amber"],#bjScaleLong,#bjScaleLong *{color:var(--k-soft-ink)!important}
.k-bar .k-main{min-height:50px}
/* the message that comes up for a moment */
.toast{background:var(--k-accent);color:#fff;border-radius:var(--r-3);padding:14px 16px;gap:12px;font-size:var(--t-s);font-weight:600;line-height:1.4;box-shadow:var(--sh-3)}
.toast::before{content:"i";flex:none;width:32px;height:32px;border-radius:var(--r-2);background:#fff;color:#5265A0;display:grid;place-items:center;font-weight:700}
`;
