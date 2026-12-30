// The browser settings of a test that opens the camera: Chrome's made-up camera, and the permissions a phone gives.
import { ensureFakeCameras } from "../../tools/fixtures/fake_camera.mjs";

/**
 * For `test.use(...)`.
 * @param {{clip?: "idle"|"sprint", ownPose?: boolean, more?: string[]}} [o] clip: what the camera shows (else Chrome's own
 *   test picture); ownPose: the test answers for the pose model, so no service worker may answer first; more: further
 *   permissions
 */
export const cameraBrowser = ({ clip, ownPose = false, more = [] } = {}) => ({
  // Chrome gives the phone's tilt only with the permissions of its sensors
  permissions: ["camera", "accelerometer", "gyroscope", "magnetometer", ...more],
  serviceWorkers: /** @type {"allow"|"block"} */ (ownPose ? "block" : "allow"),
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      ...(clip ? [`--use-file-for-fake-video-capture=${ensureFakeCameras()[clip]}`] : []),
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});

/**
 * The camera check before a recording asks for 27 pictures a second. A busy test PC draws fewer into a drawn camera, and
 * that check is not what these tests are about (camera-too-weak.spec.mjs is): the page is told 30.
 * @param {import("@playwright/test").Page} page
 */
export const steadyFrameRate = page =>
  page.addInitScript(() => {
    HTMLVideoElement.prototype.getVideoPlaybackQuality = () =>
      /** @type {any} */ ({ totalVideoFrames: Math.round(performance.now() * 0.03), droppedVideoFrames: 0 });
  });
