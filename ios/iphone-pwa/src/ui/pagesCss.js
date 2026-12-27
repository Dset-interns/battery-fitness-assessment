// The look of the pages that are plain forms and lists (assessor, athletes, set-up, session, consent, report card, roster, about, manual entry): the
// same page colour, text sizes, rows, round buttons and pill buttons as the test pages (src/ui/kit.js). Looks only: their markup and controls are their own.
// ".pg" is the page, ".sheet" a sheet over it. The printed report (.page) is not touched.
export const PAGES_CSS = `
.pg,.pg .bar{background:var(--k-card);color:var(--k-ink)}
.pg .bar{gap:10px;padding:calc(var(--st) + 8px) 16px 8px;min-height:calc(var(--st) + 60px)}
.pg .bar h1{padding:0;font-size:var(--t-l);font-weight:800;letter-spacing:-.01em}
.pg .bar h1 small{font-size:var(--t-xs);font-weight:400;color:var(--k-grey)}
.pg .bar .ib{width:44px;height:44px;flex:none;background:var(--k-chip);color:var(--k-ink)}
.pg .main{gap:22px;padding:14px 20px 28px}
.pg .bb,.sheet .bb{background:var(--k-card);backdrop-filter:none;-webkit-backdrop-filter:none;border-top:1px solid var(--k-line);padding:10px 16px calc(12px + var(--sb))}
.pg .btn,.sheet .btn{border-radius:999px;font-size:var(--t-m);font-weight:600;letter-spacing:0}
.pg .btn.p,.sheet .btn.p{min-height:56px;background:var(--k-accent);color:#fff}
.pg .btn.s,.sheet .btn.s{min-height:48px;background:var(--k-chip);color:var(--k-ink);box-shadow:none}
.pg .btn.q,.sheet .btn.q{color:var(--k-ink);font-size:var(--t-s)}
.pg .btn[disabled]{opacity:.42}
.pg .card{background:none;box-shadow:none;border-radius:0;padding:0!important}
.pg .card+.card{border-top:1px solid var(--k-line);padding-top:16px!important}
.pg .eyebrow,.sheet .eyebrow{font-size:var(--t-s);font-weight:600;letter-spacing:0;text-transform:none;color:var(--k-grey)}
.pg .small,.pg .hint,.pg .sub,.sheet .small,.sheet .sub{font-size:var(--t-s);color:var(--k-grey)}
.pg .sec-h{padding:0}
.pg .seg{background:var(--k-chip);border-radius:24px}
.pg .seg button{min-height:44px;border-radius:20px;color:var(--k-grey);font-size:var(--t-s)}
.pg .seg button small{font-size:var(--t-xs)}
.pg .seg button[aria-pressed=true]{background:var(--k-sel);color:var(--k-ink);box-shadow:0 1px 3px rgba(0,0,0,.14)}
.pg .list{background:none;box-shadow:none;border-radius:0;overflow:visible}
.pg .li{padding:10px 0;min-height:60px}
.pg .li+.li:before,.pg .lirow+.li:before,.pg .lirow+.lirow:before{left:0;background:var(--k-line)}
.pg .li .t{font-size:var(--t-m)}.pg .li .d{font-size:var(--t-xs);color:var(--k-grey)}
.pg .lirow .ib{margin-right:0;color:var(--k-grey)}
.pg .li[style*="--primary"],.pg .li [style*="--primary"],.pg .lirow .ib[style*="--primary"]{color:var(--k-ink)!important}
.pg .field label,.pg .field .lab{font-size:var(--t-s);color:var(--k-grey)}
.pg .field input{min-height:52px;box-shadow:none!important;border-radius:14px!important;background:var(--k-chip)!important;color:var(--k-ink)!important;font-size:var(--t-m)!important}
.pg .field input:focus{box-shadow:inset 0 0 0 2px var(--k-accent)!important}
.pg .sigpad{box-shadow:none;border-radius:16px;border:1px solid var(--k-line)}
.pg .note,.sheet .note{background:var(--k-chip);border-radius:16px;font-size:var(--t-s);color:var(--k-ink)}
.note.am,.pg .note.am,.sheet .note.am{background:var(--k-accent);color:#fff;font-weight:600;border-radius:18px;padding:14px 16px;gap:12px;align-items:center}.note.am>svg:first-child{flex:none;box-sizing:border-box;width:32px;height:32px;padding:6px;border-radius:10px;background:#fff;color:#3F5088}.pg .note.gr{background:var(--green-bg)}
.pg .tag,.sheet .tag{border-radius:999px;min-height:24px;padding:0 10px;font-weight:600;letter-spacing:0;font-size:var(--t-xs);background:var(--k-chip);color:var(--k-ink)}
.pg .tag.warn{background:var(--k-soft);color:var(--k-soft-ink)}
.pg .stat{background:var(--k-chip);box-shadow:none;border-radius:16px}.pg .stat span{font-size:var(--t-xs);color:var(--k-grey)}
.pg .rt-wrap{background:none;box-shadow:none;border-radius:0}.pg .rtb .stk,.pg .rtb thead th{background:var(--k-card)}
.pg .recsheet{background:none;box-shadow:none;border:0;border-radius:0;padding:0}
.sheet{background:var(--k-card);color:var(--k-ink);border-radius:28px 28px 0 0}
.sheet .grab{width:40px;height:5px;background:var(--k-line);opacity:1}
`;

/** The list look of the session page (owner, 25 Dec 2026: "use that everywhere") for the other pages: a grey page, white cards, rows with a small square. Added last. */
export const LISTS_CSS = `
.pg.sn .main{padding-bottom:100px}.pg.sn .bar .sn-b{background:var(--k-card)}.pg.sn .seg{background:var(--k-line)}
.pg.sn .list,.pg.sn .card,.pg.sn .k-fold,.pg.sn .recsheet,.pg.sn .rt-wrap{background:var(--k-card);border:0;border-radius:18px;padding:6px 16px!important}.pg.sn .card,.pg.sn .recsheet{padding:14px 16px!important}.pg.sn .card+.card{border:0;padding-top:14px!important}
.pg.sn .li .ico{border-radius:10px}.pg.sn .note{background:var(--k-card);border-radius:18px;padding:14px 16px}.pg.sn .note.am{background:var(--k-accent)}
.pg.sn .main>.field input,.pg.sn .main>.row .field input,.pg.sn .main>.stack:not(.card)>.field input{background:var(--k-card)!important}
.pg.sn .bb{border-top:0;background:var(--k-page)}.pg.sn .btn.p{min-height:50px}.pg.sn .btn.s{background:var(--k-card)}.pg.sn .card .btn.s{background:var(--k-chip)}.pg.sn .sn-new .seg{background:rgba(255,255,255,.18)}.pg.sn .stat,.pg.sn .sigpad{background:var(--k-card)}
/* the steps of a test, as the same list */
.hp2-panel,.hpm-body.k-sheet{background:var(--k-page)}.hp2 .hp2-body{padding-left:16px;padding-right:16px;gap:12px}.hp2-body>.k-h1,.hp2-body>.hp2-who{margin-left:4px}
.hp2 .hp2-steps{background:var(--k-card);border-radius:18px;padding:4px 16px;counter-reset:st}
.hp2 .hp2-step{padding:0}.hp2 .hp2-step+.hp2-step{border-top:1px solid var(--k-line)}.hp2 .hp2-step::before{display:none}
.hp2 .hp2-step summary{min-height:50px;gap:12px}.hp2 .hp2-dot{position:static;width:30px;height:30px;border-radius:10px;background:var(--k-chip);display:grid;place-items:center;flex:none;font-size:var(--t-s);font-weight:600}
.hp2 .hp2-dot::before{counter-increment:st;content:counter(st)}.hp2 .tips .hp2-dot::before{content:"i"}.hp2 .tips .hp2-dot{background:var(--k-chip)}
.hp2 .hp2-d,.hp2 .hp2-tips{margin:0 26px 12px 42px}.hp2 .hp2-tries li,.hp2 .hp2-card,.hp2 .hpm-d .hpm-in,.hpm-d .hpm-in{background:var(--k-card);box-shadow:none}.hp2 .hp2-card{border-radius:18px}
.hp2 .hp2-tries .best{box-shadow:inset 0 0 0 2px var(--k-accent)}
/* the camera set-up */
.hs-sheet.k-sheet{bottom:calc(71px + var(--sb,0px));background:var(--k-page);padding-left:16px;padding-right:16px;gap:10px}.hs-sheet .hs-head{margin:0 4px}.hs-sheet .hs-head .k-plain,.hs-sheet .hs-sel select{background-color:var(--k-card);color:var(--k-ink);height:36px}
.hs-sheet.k-sheet{contain:layout paint}.hs-left{position:absolute;left:0;right:0;top:20px;text-align:center;font-size:var(--t-s);font-weight:600;color:var(--k-ink);opacity:0;pointer-events:none}
.hs-sheet.shut .hs-left{opacity:1;transition:opacity .15s .15s}.hs-sheet.shut>:not(.k-grab,.hs-left){visibility:hidden;transition:visibility 0s .2s}.hs-sheet.shut .k-grab{height:46px;margin-bottom:-18px;align-items:flex-start;padding-top:11px}
.hs-list,.hs-sheet .hs-decl{background:var(--k-card);border:0;border-radius:18px;padding:4px 16px}.hs-sheet .hs-decl{padding:14px 16px;color:var(--k-ink)}.hs-list:empty{display:none}
.hs-list .k-ico,.hs-w>i{width:30px;height:30px;border-radius:10px}
.hs-sheet .hs-note{margin:0;background:var(--k-accent);color:#fff;font-weight:600;border-radius:18px;padding:4px 16px}
.hs-w{display:flex;align-items:center;gap:12px;padding:10px 0}.hs-w+.hs-w{border-top:1px solid rgba(255,255,255,.22)}.hs-w>i{flex:none;display:grid;place-items:center;background:#fff;color:#3F5088;font-style:normal;font-weight:700}
.hs-extra .warn,.hs-extra [style*="--amber"],#bjScaleLong,#bjScaleLong *{color:var(--k-soft-ink)!important}
.k-bar .k-main{height:50px}
/* the message that comes up for a moment */
.toast{background:var(--k-accent);color:#fff;border-radius:18px;padding:14px 16px;gap:12px;font-size:var(--t-s);font-weight:600;line-height:1.4;box-shadow:0 8px 28px rgba(14,18,24,.28)}
.toast::before{content:"i";flex:none;width:32px;height:32px;border-radius:10px;background:#fff;color:#3F5088;display:grid;place-items:center;font-weight:700}
`;
