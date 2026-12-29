// Is the picture from the phone's own camera? (src/integrity/cameraSource.js). A weak check that never rejects and
// never counts an unreadable name against the phone.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { checkCameraSource, applyCameraSource, VIRTUAL_CAMERA_NAME, MAX_LABEL } from "@src/integrity/cameraSource.js";

describe("the name of the camera", () => {
  it("the names an Android phone and a webcam give themselves are fine", () => {
    for (const label of [
      "camera2 0, facing back",
      "camera2 1, facing front",
      "Back Camera",
      "Front Camera",
      "Integrated Camera",
      "USB2.0 HD UVC WebCam",
      "Logitech C920",
      "FaceTime HD Camera",
      "Chicony USB Camera",
    ]) {
      expect(checkCameraSource({ label, facingMode: "environment" }), label).toMatchObject({ status: "ok", label });
    }
  });
  it("the common virtual cameras are found, whatever the case", () => {
    for (const label of [
      "OBS Virtual Camera",
      "obs-studio",
      "ManyCam Virtual Webcam",
      "DroidCam Video",
      "Iriun Webcam",
      "EpocCam Camera",
      "Camo",
      "Snap Camera",
      "XSplit VCam",
      "SplitCam Video Driver",
      "NDI Video",
      "v4l2loopback",
      "Virtual Camera",
      "Screen Capture",
      "screen-share",
      "Fake Camera",
      "VIRTUAL CAMERA",
    ]) {
      expect(checkCameraSource({ label }), label).toMatchObject({ status: "suspect" });
    }
  });
  it("a word that only contains one of those letters is not a match", () => {
    for (const label of ["Camouflage Cam", "Robust camera", "Cobs Camera", "Dummyx"])
      expect(checkCameraSource({ label }).status, label).toBe(label === "Dummyx" ? "ok" : "ok");
  });
  it("Chrome's own test camera is not suspect, so the end-to-end tests keep their results", () => {
    expect(checkCameraSource({ label: "fake_device_0" }).status).toBe("ok");
  });
  it("no name, or something that is not a name, is 'unknown': never counted against the phone", () => {
    for (const label of [undefined, null, "", "   ", 5, {}, []])
      expect(checkCameraSource({ label }), String(label)).toMatchObject({ status: "unknown", label: "" });
    expect(checkCameraSource()).toMatchObject({ status: "unknown" });
    expect(checkCameraSource({})).toMatchObject({ status: "unknown" });
  });
  it("the name is tidied and kept short; the side the camera faces is kept when known", () => {
    expect(checkCameraSource({ label: "  camera2   0,\n facing back " })).toMatchObject({
      label: "camera2 0, facing back",
    });
    expect(checkCameraSource({ label: "x".repeat(200) }).label).toHaveLength(MAX_LABEL);
    expect(checkCameraSource({ label: "Back Camera", facingMode: "environment" }).facingMode).toBe("environment");
    expect(checkCameraSource({ label: "Back Camera", facingMode: 3 }).facingMode).toBeNull();
    expect(checkCameraSource({ label: "Back Camera" }).facingMode).toBeNull();
  });
  it("a name cut at the limit can still be found when the telltale word is early, and not invented when it is late", () => {
    expect(checkCameraSource({ label: "OBS Virtual Camera " + "x".repeat(100) }).status).toBe("suspect");
    expect(checkCameraSource({ label: "y".repeat(80) + " virtual" }).status).toBe("ok"); // beyond the kept part: the check reads what it keeps
  });
  it("never throws, whatever it is given (property)", () => {
    fc.assert(
      fc.property(fc.anything(), fc.anything(), (label, facingMode) => {
        const r = checkCameraSource({ label, facingMode });
        return ["ok", "suspect", "unknown"].includes(r.status);
      }),
      { numRuns: 200 },
    );
  });
  it("the pattern has no flag that would make it remember a match between calls", () => {
    expect(VIRTUAL_CAMERA_NAME.global).toBe(false);
    expect(VIRTUAL_CAMERA_NAME.sticky).toBe(false);
  });
});

describe("a suspect camera caps a green result at amber (applyCameraSource)", () => {
  const green = () => ({
    valid: true,
    value: 150,
    unit: "cm",
    confidence: "GREEN",
    reasons: [],
    method: { code: "METHOD_HEIGHT_WALL" },
  });
  const suspect = checkCameraSource({ label: "OBS Virtual Camera" });
  it("turns green into amber with the name it saw as the reason", () => {
    expect(applyCameraSource(green(), suspect)).toMatchObject({
      valid: true,
      value: 150,
      confidence: "AMBER",
      reasons: [{ code: "CAMERA_SOURCE_SUSPECT", params: { label: "OBS Virtual Camera" } }],
    });
  });
  it("keeps the reasons the result already had", () => {
    expect(
      applyCameraSource({ ...green(), reasons: [{ code: "SHORT_CLIP" }] }, suspect).reasons.map(r => r.code),
    ).toEqual(["SHORT_CLIP", "CAMERA_SOURCE_SUSPECT"]);
  });
  it("leaves a result alone for an ok or unknown camera, no check, an amber or red result, or no result", () => {
    for (const c of [checkCameraSource({ label: "Back Camera" }), checkCameraSource({}), null, undefined])
      expect(applyCameraSource(green(), c)).toEqual(green());
    const amber = { ...green(), confidence: "AMBER" },
      red = { valid: false, value: null, confidence: "RED", reasons: [] };
    expect(applyCameraSource(amber, suspect)).toEqual(amber);
    expect(applyCameraSource(red, suspect)).toEqual(red);
    expect(applyCameraSource({ ...green(), valid: false }, suspect)).toMatchObject({ confidence: "GREEN" });
    expect(applyCameraSource(null, suspect)).toBeNull();
  });
  it("does not change its input", () => {
    const i = green(),
      b = JSON.stringify(i);
    applyCameraSource(i, suspect);
    expect(JSON.stringify(i)).toBe(b);
  });
});
