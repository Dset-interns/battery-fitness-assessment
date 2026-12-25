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
.pg .seg button[aria-pressed=true]{background:var(--k-card);color:var(--k-ink);box-shadow:0 1px 3px rgba(0,0,0,.14)}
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
.pg .note.am,.sheet .note.am{background:var(--amber-bg)}.pg .note.gr{background:var(--green-bg)}
.pg .tag,.sheet .tag{border-radius:999px;min-height:24px;padding:0 10px;font-weight:600;letter-spacing:0;font-size:var(--t-xs);background:var(--k-chip);color:var(--k-ink)}
.pg .tag.warn{background:var(--amber-bg);color:var(--amber)}
.pg .stat{background:var(--k-chip);box-shadow:none;border-radius:16px}.pg .stat span{font-size:var(--t-xs);color:var(--k-grey)}
.pg .rt-wrap{background:none;box-shadow:none;border-radius:0}.pg .rtb .stk,.pg .rtb thead th{background:var(--k-card)}
.pg .recsheet{background:none;box-shadow:none;border:0;border-radius:0;padding:0}
.sheet{background:var(--k-card);color:var(--k-ink);border-radius:28px 28px 0 0}
.sheet .grab{width:40px;height:5px;background:var(--k-line);opacity:1}
`;
