// The version and build date the app shows and sends, from version.json.
import { BUILD_INFO } from "./buildInfo.js";

// Shown on the home screen and in the Height audit line, so it is obvious which code the phone is running.
export const BUILD_ID = BUILD_INFO.buildId;
