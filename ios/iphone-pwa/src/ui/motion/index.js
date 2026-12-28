// Everything that moves in the app. Use these, and no @keyframes or transition of your own in a page:
//   tokens.js  the times and curves        pages.js  from page to page          patch.js  a page drawn again in place, so that its parts can move
//   press.js   buttons that answer the finger, and what the picture inside them does (arrow, camera switch, gear)
//   start.js   the title screen when the app opens
//   leave.js   what goes away, softly      css.js    press, switch, tick, fold, bar, sheet: by the class names of src/ui/kit.js, nothing to call
export { T, EASE, still } from "./tokens.js";
export { leave, soften } from "./leave.js";
export { patch } from "./patch.js";
export { createPageMotion, pageWay } from "./pages.js";
export { bindPress, switchPicture } from "./press.js";
export { playStart } from "./start.js";
export { MOTION_CSS } from "./css.js";
