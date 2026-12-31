# Where to find what

Made by `npm run map` from the first line of each file. Do not edit by hand.

| Looking for | Open |
|---|---|
| anything about one fitness test | `src/tests/<test>/` |
| what its page says | `page.js`, `setup.js` there |
| the live steps while the camera is open | `guide.js` (the rules of the steps), `live.js` (screen and sound) there |
| how the recording is read | `read.js` there |
| the maths of the number | `measure.js` there |
| the result, green or amber | `result.js` there, then `src/scoring/` |
| a sentence the user reads after a test | `src/scoring/texts/` (all languages of one text side by side) |
| a page of the app | `src/ui/screens/` |
| what a button does | `src/app/actions/`, by the button's `data-act` |
| what happens in every camera frame | `src/capture/onFrame.js` |
| what happens after Stop | `src/capture/scoreAndSave.js` |
| a limit or a rule of the SAI | `src/protocol/` |
| colours, sizes | `styles/tokens.css` |

## src/app: start, saved state, going from page to page, buttons

- `actions.js`: What every button of the pages does, by its data-act name.
- `athleteEdit.js`: Editing the details of a registered athlete, with an audit trail (owner decision 8 Dec: "athlete details editable after saving, with each change in an audit trail (who, when, old ...
- `buildId.js`: The version and build date the app shows and sends, from version.json.
- `buildInfo.js`: GENERATED from version.json by tools/generate/make_build_info.mjs.
- `main.js`: Start: loads the saved state, listens to taps and typing, draws the first page.
- `navStack.js`: The phone's Back always goes up the page tree.
- `navTrail.js`: Which page Back returns to: the one the user really came from (field test 25 Dec 2026: Reports opened from home went back to the session).
- `navigation.js`: Going from page to page, and the phone's Back.
- `offline.js`: Is everything the app needs stored on the phone?
- `recover.js`: After a crash: recordings that were not finished are kept and shown.
- `removeAthlete.js`: Removing an athlete: the question, and everything of them that goes from this phone.
- `render.js`: Draws the current page, and the short messages at the bottom.
- `roster.js`: Who is tested, what is done, and who is next.
- `save.js`: Saves the state, and counts an attempt only when it is saved.
- `screens.js`: Which function draws which page.
- `state.js`: The one saved state of the app, loaded and migrated at start.
- `systemBars.js`: Tells the Android and iPhone apps the colours behind the status and navigation bars.
- `tuning.js`: Field tuning for testing (owner request 23 Dec 2026): a few limits the assessor can change on the phone from the debug settings of the camera set-up, saved on the phone only.
- `view.js`: What the pages remember while the app is open (not saved), and the list of athletes.

## src/app/actions: what each button does, by subject

- `athleteActions.js`: The buttons that register, change and remove athletes.
- `consentActions.js`: The buttons of the consent form.
- `pageActions.js`: The buttons that are on every page: back, language, colours, sheets, sign-in.
- `reportActions.js`: The buttons of the reports and the files that are saved.
- `resultActions.js`: The buttons at a result: attempts, retakes, typed values, videos.
- `sessionActions.js`: The buttons that choose athletes and start a session.
- `syncActions.js`: The buttons of the server sync.

## src/tests: the list of the ten tests and their guides

- `batteryTests.js`: The ten tests: name, number, unit, how each is measured.
- `cameraTests.js`: The camera tests that use the shared page and the shared set-up screen as they are: what each one gives to them.
- `testGuides.js`: The on-screen guide of each test: at most five numbered steps in English and Hindi, then "More detail" (owner decision 11 Dec 2026, items 2d and 2e).

## src/tests/height: test 1

- `drawing.js`: Height: the moving drawing at the top of its page: the white wall with the A4 sheet, the phone on its tripod in front of it, and the athlete: the sheet is found, the athlete steps ...
- `evaluate.js`: Height: one live camera frame, with the wall foot and the search for a faint sheet.
- `groundAndSheet.js`: Height, on the live camera picture: the ground line (where it is, which one is shown), the sheet's outline, and the once-a-second log of numbers.
- `groundLine.js`: Height: the ground line on the picture that can be dragged.
- `guide.js`: Height: the short words shown live on the camera while the athlete stands (one line, said the way a PE teacher would say it).
- `headNod.js`: Height: is the student looking straight ahead?
- `live.js`: Height: the live steps, the still-hold and the A4 sheet in the live picture.
- `liveSheet.js`: Height: the A4 sheet, found again in the live picture.
- `measure.js`: Height, one camera frame: is the athlete standing right, and if so how tall are they on this frame.
- `page.js`: Height: the test page and the page to type a height by hand (the shared pages of src/tests/shared/testPage.js with Height's drawing and words).
- `pictureLines.js`: Height, the whole calculation.
- `pictures.js`: Height: a picture of the measurement with its lines, so a person can check them by eye (owner request 24 Dec 2026).
- `read.js`: Height: reads the saved recording again after it has stopped, for src/tests/height/reread.js to judge.
- `ready.js`: Height: time to get ready.
- `reread.js`: Height: the recording is read again after it has stopped (src/tests/height/read.js) and must agree with the live reading.
- `result.js`: Height, one recording: the number and its band from the frames that passed the checks (src/tests/height/measure.js).
- `setup.js`: Height: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js, with the ground line as its second row and Height's words).
- `sheetShape.js`: Height: is what was found really the whole A4 sheet, and only the sheet?
- `wallFoot.js`: Height: the line where the wall meets the floor, for the ground line.
- `wallTurn.js`: Height: how far the phone is turned to one side, read from the room itself.

## src/tests/weight: test 2

- `entry.js`: Weight: what is stored when the assessor types the number on the scale.
- `page.js`: Weight: the one page of the test (no camera): type the number on the scale, a photo of the display if wanted.

## src/tests/sit-reach: test 3

- `checks.js`: Sit and reach: the rules, one by one: hold, bouncing, toes, heels, fingertips.
- `drawing.js`: Sit and reach: the moving drawing at the top of its page: the phone on its stand in front of the feet, and the athlete, who stands facing it, sits down with straight open legs ...
- `evaluate.js`: Sit and reach: one live camera frame.
- `fingertip.js`: Where the middle fingertip is in the Sit and Reach, from the hand's two points and the body outline.
- `guide.js`: Sit and reach, live: what the athlete is asked to do, and which pictures are kept for the reading after the recording (reachRead.js).
- `handAndHeels.js`: Sit and reach with no tools: the reach is read from sharp pictures of one recording: standing, sitting with the hands on the thighs, reaching.
- `live.js`: Sit and reach: the guided steps while the camera is open, and the reading after the recording.
- `measure.js`: Sit and Reach (KHOJ Test 3): the geometry of each rule check and the scorer of one attempt.
- `page.js`: Sit and reach: the step titles of its page (src/tests/shared/attemptsPage.js); the drawing is in drawing.js.
- `pictureResult.js`: Sit and reach: from the three pictures read after the recording to the result.
- `read.js`: Sit and reach, after the recording: the kept pictures (standing, sitting, reaching) are read and give the reach (src/tests/sit-reach/handAndHeels.js).
- `result.js`: Sit and reach: the live frames scored by measure.js, as a stored result.
- `run.js`: Sit and reach, live: one recording from standing to the last picture.
- `score.js`: Sit and reach, read frame by frame from the side: the rules in their order, and the result.
- `setup.js`: The camera set-up of sit and reach, built from the shared set-up screen (src/tests/shared/setupSheet.js): where the phone stands, the athlete's height (it gives the size, no tape ...
- `skin.js`: Sit and reach: which points of a picture are bare skin.

## src/tests/vertical-jump: test 4

- `airTime.js`: Gravity as the second check of a vertical jump (user, 28 Dec 2026): how long the body is in the air says how high it went, whatever the knees do.
- `analysis.js`: The vertical jump, measured from the saved clip, side-on (handbook Test 4: score = jump reach - standing reach, ruling C21).
- `analysisChecks.js`: Vertical jump, after the recording: the rules at the standing reach and the landing: heels down, on the spot, arm straight.
- `analysisLimits.js`: Vertical jump: every limit of the reading after the recording.
- `analysisReach.js`: Vertical jump, after the recording: the jump, the standing reach before it, and how much the picture shook.
- `checklist.js`: After a vertical jump attempt: every rule that matters, with the number it was judged on, pass or fail, so a rejection is never a mystery.
- `drawing.js`: Vertical jump: the moving drawing at the top of its page: a white room, the phone on its tripod and the athlete.
- `frame.js`: Standing vertical jump, one frame: what the pose gives (feet, hips, shoulders, the raised fingertip, side-on) and the line shown on the screen.
- `guide.js`: The guided steps of the vertical jump: scale -> side-on -> arm up -> hold still (timer) -> jump -> landed -> done.
- `jumpsInFrames.js`: Vertical jump, live: finds the real jumps in the frames.
- `live.js`: Vertical jump: the guided steps while the camera is open, and the reading after the recording.
- `measure.js`: Standing Vertical Jump rules (KHOJ Test 4, ruling C21): the score is the jump reach minus the standing reach, both read at the fingertip of the raised dominant arm, the athlete ...
- `overlay.js`: What the vertical jump screen says at each step, and the report after an attempt.
- `page.js`: Vertical jump: the test page (the shared one, src/tests/shared/testPage.js, with the jump's drawing, steps and attempts).
- `pictures.js`: The two lines of the vertical jump, standing reach and jump reach: on the live picture while recording, and on the picture of the highest point kept with the result.
- `read.js`: Standing vertical jump: the result from the saved clip, read again frame by frame after the recording (src/camera/clipReader.js reads it, src/tests/vertical-jump/analysis.js ...
- `readWindow.js`: Vertical jump: which part of the recording is read again.
- `result.js`: Standing vertical jump, one recording: the number and its band from the frames that passed the checks (src/tests/vertical-jump/frame.js).
- `run.js`: Standing vertical jump: the guide of one recording (src/tests/vertical-jump/guide.js) and what is remembered of it: when each step began, one row per frame for the checklist, and ...
- `sample.js`: Vertical jump: what the guide needs to know of one frame.
- `setup.js`: Vertical jump: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js): where the phone stands, and the athlete's height, which gives the size (no sheet, no ...
- `standingReach.js`: Vertical jump: finding the standing reach before the jump.
- `trace.js`: The numbers behind a vertical jump result, kept with the attempt so a rejection can be traced (debug read-out, numbers only).

## src/tests/broad-jump: test 5

- `align.js`: Broad jump, after the recording: the phone may have moved between the pictures, so everything is brought into the px of one of them, the last one before the take-off, and the ...
- `drawing.js`: Broad jump: the moving drawing at the top of its page: the phone sideways on its stand, looking straight across the lane, and the athlete, who stands still for two seconds, swings ...
- `evaluate.js`: Broad jump: one live camera frame.
- `guide.js`: The guided steps of the standing broad jump, like the vertical jump's: side-on -> stand still -> jump -> landing -> hold still -> done.
- `live.js`: Broad jump: the guided steps while the camera is open, and the reading after the recording.
- `liveFouls.js`: Broad jump, live reading: the fouls (walk-up, one foot, a step back).
- `liveResult.js`: Broad jump: the live reading.
- `liveTracks.js`: Broad jump, live reading: the scale, the smoothed paths of the feet and hips, and where in the recording the jump is.
- `look.js`: Broad jump, after the recording: the pose model looks along the film and says where the feet are in each picture.
- `measure.js`: Standing Broad Jump, KHOJ Test 5: "The athlete stands behind a line marked on the ground with feet slightly apart." and "The measurement is taken from take- off line to the ...
- `moments.js`: Broad jump, after the recording: when the athlete stands, jumps and lands, and which pictures to look at.
- `page.js`: Broad jump: the step titles of its page (src/tests/shared/attemptsPage.js); the drawing is in drawing.js.
- `pictures.js`: The two lines of the broad jump on the floor: line 1 at the front of the toes, line 2 at the back of the heels, drawn as they would lie there, with the distance between them.
- `read.js`: The broad jump, after the recording: a few sharp pictures are read (src/tests/shared/sidePicture.js): standing straight for the size, the feet just before the take-off for line 1 ...
- `result.js`: Broad jump: from the pictures read after the recording (bjumpRead.js) to the result.
- `setup.js`: Broad jump: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js): where the phone stands, and the athlete's height, which gives the size.
- `shots.js`: Broad jump, after the recording: the few sharp pictures that are measured, each with the athlete's outline.
- `takeOffLine.js`: Broad jump: the take-off line and the toe over it.

## src/tests/ball-throw: test 6

- `analyseLive.js`: The older reading of a throw, from the live frames (the fallback).
- `drawing.js`: Ball throw: the moving drawing at the top of its page: the phone sideways on its stand at the side of the lane, and the athlete with the back to the lane, who stands still for two ...
- `flight3d.js`: The backward ball throw, read from the recording with no tape, no marker and nothing to tap (user, 28 Dec 2026).
- `flightFit.js`: The path of a thrown ball with gravity and air, fitted to where it was seen.
- `guide.js`: The guided steps of the backward ball throw: side-on -> stand still with the back to the throw -> throw -> the ball flies -> done.
- `landing.js`: Ball throw, after the recording: the first touch of the ground.
- `live.js`: Ball throw: the guided steps while the camera is open, and the reading after the recording.
- `liveResult.js`: Ball throw: the result of the older reading (analyseLive.js), from the live frames.
- `measure.js`: The flight of the medicine ball, read from the ball itself.
- `movingSpots.js`: Finds small things that move in a picture: the ball in flight.
- `page.js`: Ball throw: the step titles of its page (src/tests/shared/attemptsPage.js); the drawing is in drawing.js.
- `pictures.js`: The picture kept with a ball throw: the moment of the landing with line 1 at the heels, line 2 where the ball touched the ground, its path through the air, and the place where it ...
- `place.js`: Ball throw: a place in the world and where it is in the picture.
- `read.js`: The backward ball throw, after the recording: the athlete's size and heels from the still stand (stand.js), the ball in every picture from the swing to the ground (watch.js), its ...
- `result.js`: Ball throw: from what was read in the recording (throwRead.js) to the result.
- `setup.js`: Ball throw: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js): where the phone stands, the athlete's height, which gives the size, and the ball.
- `stand.js`: Ball throw, after the recording: the athlete's size, the floor and the heels, from the still stand.
- `watch.js`: Ball throw, after the recording: from the swing to the ground, everything that moves in the picture, and the hands.

## src/tests/sprint-30m: test 7

- `measure.js`: 30 m run: the time from the first movement to the finish line, read from the movement in the picture.
- `page.js`: 30 m run: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
- `result.js`: 30 m run: from the frames of the recording to the time, green or amber, with the reasons.
- `setup.js`: 30 m run: what is marked on the camera set-up screen (src/tests/shared/rowsSetup.js): the start line and the finish line.

## src/tests/shuttle: test 8

- `measure.js`: 4 x 10 m shuttle run: the turns and the time, read from the movement in the picture.
- `page.js`: 4 x 10 m shuttle run: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
- `result.js`: 4 x 10 m shuttle run: from the frames of the recording to the time and the four legs, always amber.
- `setup.js`: 4 x 10 m shuttle run: what is marked on the camera set-up screen (src/tests/shared/rowsSetup.js): the start line and the far line.

## src/tests/sit-ups: test 9

- `countResult.js`: Sit-ups: from the finished count to the result, with the heel check and the reasons.
- `counter.js`: Sit-up counting: ONE incremental state machine, used frame by frame while the athlete performs and again, with the recorded frames, for the final score.
- `guide.js`: Sit-ups: "go" is only given to an athlete who lies ready: flat on the back, knees bent, hands behind the neck, and stays so for a moment.
- `judge.js`: Sit-ups, after the recording: every sit-up is found in the readings of the pictures and judged by itself.
- `limits.js`: Sit-ups: every limit of the counting and of the rules.
- `live.js`: Sit-ups: live count, sounds and steps while recording, and the reading after it.
- `liveCues.js`: Plain live cues for the sit-up screen (owner decision 8 Dec 2026): short words an athlete or assessor can read at a glance instead of angles on the picture.
- `liveWords.js`: Sit-ups: what the recording screen shows over the picture: ready and go, then the count, the fouls and the time left, and a word for every sit-up that was counted or not.
- `measure.js`: Sit-ups: the per-frame posture gate (evalSitUps).
- `page.js`: Sit-ups: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
- `pictures.js`: The picture kept with a set of sit-ups: every sit-up at its top, counted, not sure or not counted, with the reason under it.
- `read.js`: Sit-ups, after the recording: the pictures of the set are read again one after the other, enlarged around the athlete, who is the one with the hips where they were at "go" (never ...
- `result.js`: Sit-ups: from what was read in the recording (situpsRead.js) to the result.
- `secondCount.js`: Sit-ups counted a second time, from the movement in the picture alone: no body points.
- `setup.js`: Sit-ups: the camera set-up screen (the shared one, src/tests/shared/setupSheet.js).
- `traceGate.js`: The sit-up angle trace (the trace module of the debug build) is a debug aid that writes numbers only.

## src/tests/run-800m: test 10

- `measure.js`: 800 m run: the laps and the time, read from who crosses the line.
- `page.js`: 800 m run: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).
- `result.js`: 800 m run: from the frames of the recording to the time and the laps, always amber.
- `setup.js`: 800 m run: what is set on the camera set-up screen (src/tests/shared/rowsSetup.js): the start and finish line, and the length of a lap.

## src/tests/shared: parts that several tests use

- `athleteHeight.js`: The athlete's height used as a scale: measured, or estimated from the age, and why.
- `attemptsPage.js`: The page of a camera test with a fixed number of attempts (30 m run, shuttle run and the others): the shared test page with the test's drawing and titles.
- `beep.js`: One short tone while recording: side-on the athlete does not see the screen.
- `cues.js`: Audible cues for the sit-up test: "ready", "go" and "stop" (KHOJ K-9.9, K-9.10: the timer gives the signal 'ready-go' and stops the performance on the word 'stop').
- `finishPose.js`: Reads where the torso is near the finish line of a run.
- `frozenPicture.js`: A 30 m or shuttle run is timed from the frames the page saw.
- `guideBullets.js`: The test instructions as short bullet points with a "More detail" part (UX minimum, owner decision 8 Dec 2026).
- `heroParts.js`: The pieces the drawings at the top of the test pages are made of, so that every page draws the phone, the ground and a distance the same way.
- `linePictures.js`: The colours and the quality of the pictures with measuring lines that are kept with a result.
- `matchPictures.js`: How far the background moved between two pictures.
- `measuredHeight.js`: The athlete's MEASURED height, the scale for the sit-up heel check (STEP2 J-E2): the height the camera measured in Test 1 in the same session.
- `motionTiming.js`: Timing the runs from video motion, with no pose model: the 30 m sprint, the 4 x 10 m shuttle and the 800 m run.
- `outdoors.js`: The warning on the page of a test: take it outside, away from surfaces that mirror (user, 28 Dec 2026).
- `phoneLean.js`: How far the phone may lean before a result read from the floor is not trusted.
- `rowsSetup.js`: The camera set-up screen of a test that has things to mark instead of the A4 sheet (the lines of a run, the line and the marker of a throw): the shared sheet (setupSheet.js) with ...
- `runFinish.js`: The finish of a timed run read from the torso (ruling C48: the clock stops when the torso crosses the line, not when the fastest-moving part of the body does).
- `setupSheet.js`: The camera set-up screen every camera test shares (owner design E, 23 Dec 2026, first built for Height).
- `sideOn.js`: Side-on or not: how wide the shoulders may look when the athlete stands sideways to the phone.
- `sidePicture.js`: The standing broad jump read from pictures, with no sheet, no tape and nothing to tap (user, 28 Dec 2026): line 1 is the front of the toes, line 2 the back of the rear heel, and ...
- `standingSize.js`: The size of the vertical jump from the athlete's own measured height: no sheet, no wall.
- `testPage.js`: The test page every test shares (owner decision 23 Dec 2026, first built for Height): a drawing at the top, a panel that slides, steps that each open with their own arrow, the ...

## src/capture: the recording screen, the same for every test

- `analysis.js`: The pose model for reading a clip, and the waiting screen while it is read.
- `attemptMeta.js`: The numbers kept with an attempt, so that a result can be judged later: which code ran, frame rate, camera, model.
- `attemptResult.js`: The result of an attempt from its live frames: hands them to the scorer of the test, with what the app knows.
- `capture.js`: One recording from opening the camera to the end: makes `cap`, which holds all it knows.
- `declarations.js`: The statements the assessor ticks before recording, and when Record may be pressed.
- `drawing.js`: What is drawn over the live picture: skeleton, scale line, measuring lines.
- `evaluateFrame.js`: Which person is the athlete, and what this test says about one frame.
- `frameLogs.js`: Height: numbers of the live check kept on the phone, once a second, the last 20.
- `heightSetupPanel.js`: The camera set-up screen of the height test: the sheet and the ground line are found by the app (owner design E).
- `hud.js`: The live text over the picture: time, tilt, frame rate, the live number.
- `linesPicture.js`: Keeps the picture with the measured lines beside the video.
- `motionFrame.js`: One camera frame of the running tests: what moved in the picture, and who crosses the line.
- `onFrame.js`: Everything that happens for one camera frame.
- `personFrame.js`: One camera frame of the pose tests: who is the athlete, how they stand, and what the screen shows.
- `readRecording.js`: The result of a recording: scored from what was seen live, then read again from the saved clip.
- `recordFrame.js`: What is kept of one camera frame while a pose test is recorded.
- `recorder.js`: Start and end of a recording.
- `recordingClock.js`: Every second of a recording: the clock, the words on the button, and when it stops by itself.
- `scale.js`: The scale of the picture (cm per pixel) while the camera is open, and whether the phone moved.
- `scaleCheck.js`: The A4 picker used as a ruler: the length between the two dots, from the scale that is saved.
- `scalePicker.js`: The screen where two dots are put on the ends of a thing of known length.
- `scalePickerSheets.js`: The A4 picker: the sheets the camera finds in its picture, and the dot that snaps onto one.
- `scalePickerView.js`: The A4 picker: draws the two dots, the line, the found sheets, the magnifier and the words under them.
- `scoreAndSave.js`: After a recording: read it, score it, sign it, save it, show the result.
- `screen.js`: The markup of the recording screen and its parts.
- `setupPanel.js`: The buttons of the camera set-up panel.
- `signAttempt.js`: The signed declaration of an attempt: the stored video's hash and the location, signed by the phone.
- `stream.js`: Opens the camera and asks for the next frame.
- `takeWatch.js`: Watches the camera during a recording: was it one continuous take?
- `trackLines.js`: The start, finish and throw lines the assessor taps on the picture.
- `videoCheck.js`: Is the camera's picture good enough to record (size, frames a second)?
- `videoFile.js`: The video file of a recording: written piece by piece, put together, thrown away, or reported as not saved.

## src/camera: reading pictures and clips, light, the phone's tilt

- `athleteCrop.js`: An athlete far from the phone is small in the picture, and the pose model works on a small copy of it: it then misses them or reads them roughly.
- `camExposure.js`: Keeps the camera at 30 frames a second in a dim room.
- `camTurn.js`: The app never turns its screen: it stays upright (portrait) on every page.
- `camWorld.js`: The upright camera frame for everything that measures, and the layer that draws over the picture in the same upright frame (src/camera/camTurn.js says why).
- `clipReader.js`: Reads a saved recording frame by frame with the pose model, after the recording has stopped, and reports the body points of every frame with the camera's own shake.
- `exposureGuard.js`: Keeps a camera at 30 frames a second in a dim room (the rule is src/camera/camExposure.js).
- `gyroShift.js`: Hand shake taken out with the phone's own tilt sensor, for walls with nothing to follow (src/vision/bgShift.js says "not reliable" on a plain wall).
- `mp4Frames.js`: Every frame of a recording, one by one: the phone's recorder writes an MP4 in pieces (moov, then moof + mdat again and again); its index is read here and the pictures are decoded ...
- `readPictures.js`: The vertical jump, after the recording: every frame of the jump is decoded and read by the pose model (mp4Frames.js), then a few sharp standing pictures are read again with the ...
- `rig.js`: The changing values the camera, the scale and the tests share while a camera is open.
- `stopCamera.js`: Switches the camera, the microphone and the timers of a recording off.
- `tilt.js`: The phone's tilt sensor: is the phone level, which way is it turned?

## src/vision: body points, body outline, floor

- `bgShift.js`: The vertical shake of the picture, measured on the BACKGROUND only: the two side strips of the frame, outside the athlete.
- `bodyMask.js`: Reads the outline of the body from the pose model.
- `bodyOutline.js`: The rear of a body outline in a segmentation mask.
- `bodyScale.js`: A second scale from the athlete's own body: their height, measured by the camera in the Height test of this session, against their height in pixels while they stand still and ...
- `calibration.js`: When a scale reference (tape, wall mark, A4 sheet, a person of known height) may be trusted.
- `frameMotion.js`: Looking at what moves in the picture: the pure image functions behind the motion-timing tests (30 m, shuttle, 800 m, ball) and the hand-held alignment of the jump tests.
- `groundPlane.js`: The ground plane of the broad jump: a pinhole camera over a flat ground, from the phone's tilt sensor and the lens's focal length. - focal length in picture pixels: from the lens ...
- `heightVertex.js`: Height: where the top of the head (the vertex) came from, and whether the head checks could be done.
- `landmarkSmoother.js`: Smoothing of the pose landmarks before anything reads them (Hemanth, 9 Dec: the vision model is MediaPipe and cannot be retrained before the 20th, so the signal is improved around ...
- `modelManifest.js`: GENERATED from models/SHA256SUMS by tools/generate/make_manifest.mjs.
- `modelVerify.js`: Loads a model file from the app's own files and checks it against its pinned SHA-256 before it is used.
- `poseModel.js`: Loads the pose model and sets the points upright.
- `poseOptions.js`: What the pose model is asked for, per test.
- `ray.js`: From a point in the picture to a point on the floor.
- `scaleInUse.js`: The saved scale of each test and whether it may still be used.
- `upright.js`: Turns a picture's points so that down is down.

## src/vision/sheet: finding the A4 sheet

- `a4Detect.js`: What the sheet finders share: the shape of an A4 sheet, and when several pictures of it agree.
- `a4Edges.js`: The A4 search: straight edges, and four of them that make a sheet.
- `a4Faint.js`: A white sheet on a pale wall: its edge is only a few grey levels, less than one camera picture's noise lets the finder see (src/vision/sheet/a4Find.js).
- `a4FaintSearch.js`: The search for a sheet almost the colour of the wall, as the camera page uses it: it hands the pictures to a worker (src/vision/sheet/a4FaintWorker.js), which keeps the last ones ...
- `a4FaintWorker.js`: The search for a sheet almost the colour of the wall (src/vision/sheet/a4Faint.js), off the page's own thread: on the A001 it takes hundreds of ms, which froze the camera screen ...
- `a4Find.js`: Finds every A4 sheet facing the camera in a picture and says how sure it is of each.
- `a4Pieces.js`: The A4 search: patches of the picture brighter than what is around them.
- `a4Plane.js`: The A4 search: the picture made small, soft and grey, and its edges.
- `a4Refine.js`: The A4 search: the sides and corners of a found sheet to a fraction of a pixel.
- `alignPictures.js`: Lays several pictures of one wall exactly on top of each other.
- `levelScale.js`: A phone on a stand is never exactly level.
- `liveA4.js`: The A4 sheet on the wall is the one physical reference, found again in the live picture and taken as the truth.
- `scalePick.js`: The scale picker (drag two handles onto the ends of a thing of known length).

## src/scoring: results, attempts, confidence, the reasons of a result

- `attempts.js`: Which attempts count for a test, and what the cell's stored result is.
- `bands.js`: The limits that decide green or amber for the height and the timed tests, in one place.
- `best.js`: Which of the attempts it is given is the best.
- `confidence.js`: Confidence from the phone, not only from the measurement (Concept Note 8.2: the confidence includes the frame rate and the device tier and must signal reduced accuracy instead of ...
- `confidenceCosts.js`: What every doubt costs on the confidence meter.
- `confidenceMeter.js`: The confidence meter: how much of a result was really checked, in points from 0 to 100, and what that makes it: green, amber or not saved.
- `lastRecorded.js`: The attempt just recorded, for the sheet shown after a recording.
- `newSession.js`: Starting a new assessment.
- `reasons.js`: The catalogue of result codes, and the renderers that turn a code and its numbers into words.
- `recount.js`: Counting stored attempts again after an update of the rules.
- `rejected.js`: A rejected attempt: no number, one reason.

## src/scoring/texts: the sentences a result is told in, English and Hindi

- `amberChecks.js`: Texts: why a result is amber, from the clip, the phone and the confidence meter.
- `amberMeasuring.js`: Texts: why a result is amber, from what the measurement itself saw.
- `details.js`: Texts: the detail lines behind a result, the attempts and the assessor's retake.
- `jumps.js`: Texts: the broad jump's take-off line and the vertical jump.
- `methods.js`: Texts: how a valid result was measured.
- `recording.js`: Texts: what broke a recording.
- `rejections.js`: Texts: why an attempt gave no result, and the posture checks.
- `sitReach.js`: Texts: sit and reach.
- `sitUps.js`: Texts: sit-ups.

## src/protocol: SAI rules and limits

- `active.js`: The ONE place that chooses which document governs evaluation.
- `jumpRules.js`: The jump rules that depend on which document governs (see profiles.js for the profile idea and active.js for the one switch).
- `limits.js`: Capture limits, from the Concept Note v3.0 (Jul 2026), section 6.3.1, plus the rulings that override parts of it.
- `profiles.js`: Protocol profiles: every rule that differs between the two governing documents lives here and nowhere else.
- `rejections.js`: Which rejections use up an attempt.
- `retake.js`: The assessor's retake (ruling C23), as a protocol rule.
- `sitReach.js`: The Sit and Reach rules that come from the governing document, in one place (job sitreach).
- `storage.js`: Is there room to record?
- `videoQuality.js`: The video the phone delivers (Concept Note 6.3 and 9.1 item 5: video must be at least 720p at 30 fps; ruling C27 covers duration only, so nothing overrides this).

## src/integrity: signature, location, one continuous take

- `cameraSource.js`: Is the picture coming from the phone's own camera?
- `continuity.js`: Was the recording one continuous take?
- `declaration.js`: The signed declaration that goes with every recorded attempt (Concept Note 7.3 and the engineering standards: integrity fails closed).
- `gps.js`: The location sidecar that may accompany a recording: where the test was done, kept with the video and bound to it by hash in the signed declaration (declaration.js).
- `position.js`: Reading the phone's position for the location sidecar, only when the person ticked the optional location item of the consent form.
- `sha256.js`: SHA-256 (FIPS 180-4) that can be fed in pieces.
- `signatureFormat.js`: A signature in the two forms it comes in: DER from Android, raw for the check.
- `signer.js`: Signing a declaration through the native bridge (docs/development/BRIDGE_SIGNING.md).
- `takeFindings.js`: What a break in a recording looks like: camera events that belong together, and gaps between frames.

## src/storage: what is kept on the phone

- `attemptStore.js`: Keeping a recording safe: the video is stored BEFORE the result is counted, one record per recording, and a recording survives the app being killed at any moment.
- `migrate.js`: Stored results, schema 1 to schema 2 (KI-007).
- `migrateAudit.js`: Old results: the lines with the details of a measurement, turned into codes with numbers.
- `migrateMethod.js`: Old results: the sentence that said how it was measured, turned into a code with numbers.
- `migrateRejection.js`: Old results: the sentence that said why it was rejected, turned into a code with numbers.
- `stateSave.js`: Saving the app state to the phone's storage without ever taking the app down, and the copy of the old state (KI-009).
- `videoStore.js`: The videos and pictures on the phone (IndexedDB).

## src/sync: sending to the server

- `attemptRows.js`: The attempts the sync batch sends for one test of one athlete.
- `backoff.js`: When to try an upload again (the sync queue, S-SYNC): exponential backoff with jitter, the server's Retry-After honoured, and a clear rule for which failures are worth retrying at ...
- `batch.js`: What the phone sends for its athletes: consent, results, declarations.
- `fingerprint.js`: A short fingerprint of what the phone would send for one athlete, to tell whether it has changed since the server last received it.
- `mediaItems.js`: Which files of one athlete go to the server, as queue items, and how a confirmed upload is written back.
- `queue.js`: The upload queue: what has to reach the server, in what state it is, and when to try again.
- `refusals.js`: An athlete the server refused (its answer lists the athlete in `rejected`: consent incomplete, signer missing, ...) is not sent again by every 30 s run: the same refusal would ...
- `removal.js`: What the page does with the sync queue and the sent-marks when an athlete is removed, as pure rules so they are tested by behaviour (tests/data/sync/removal.test.js).
- `run.js`: One sync run: the queue it works on, and how it ends.
- `runner.js`: One sync run: what the phone sends to the server, in what order, and what it does with every answer.
- `schedule.js`: When the next sync run starts.
- `sendFiles.js`: Sync, step 3: the videos and the weight photo.
- `sendResults.js`: Sync, step 2: the phone's signing key, then the results of the athletes that changed.
- `sendWithdrawals.js`: Sync, step 1: asks the server to erase the athletes who were removed.
- `serverUrl.js`: The server address the phone sends to.
- `signingKey.js`: Tells the server the phone's public signing key.
- `syncCard.js`: The server part of the settings page and its status line.
- `syncNow.js`: Starts a sync, builds what is sent, and connects the runner to the phone.
- `uploadPlan.js`: Which files go to the server for one athlete (ruling C42): one video for each of the nine camera tests, and one photo (the weight display).
- `uploader.js`: The phone's side of the resumable upload (backend/app/uploads.py): start (or find) the upload, send the bytes in order with byte ranges, resume from the server's offset after any ...

## src/report: PDF, print, CSV

- `bmiScale.js`: The BMI scale shown with the score on the report card and in its PDF.
- `csv.js`: Writing and reading CSV text.
- `exportPdf.js`: Saves the report as a PDF file.
- `legs.js`: The 4 x 10 m shuttle's legs for the report card, the PDF and the pilot CSV.
- `pageSvg.js`: The SVG document that holds one A4 page of the report, to be drawn on a canvas and saved as a JPEG for the PDF (src/report/pdf.js).
- `pdf.js`: A PDF file made of full-page JPEG images, written by hand: no library, no native code, no clock.
- `pilotCsv.js`: CSV files for the pilot (validation) runs: what the app measured, one row per attempt, and a template for the reference measurements to be filled in beside it (docs/VALIDATION.md).
- `pilotReasons.js`: The numbers and codes of an attempt's reasons, for the pilot CSV.
- `printPages.js`: The A4 pages of the reports and of the consent form.
- `saveFile.js`: Saves or shares a file from the phone.
- `syncText.js`: What the sync sends for the words of an attempt (resultSchema 2).

## src/ui: texts of the pages

- `texts.js`: Longer texts of the pages, English and Hindi.

## src/ui/screens: one file per page

- `about.js`: The About page.
- `aboutPage.js`: What the About screen shows, as data, so it can be tested without a page.
- `athletes.js`: The athletes page: collects what athletesPage.js shows.
- `athletesPage.js`: The athletes page, also opened by "One person" and "Group" on the home page.
- `consent.js`: The consent page: items, signature, saving.
- `home.js`: The home page: collects what homePage.js shows, and gives it its living background.
- `homePage.js`: The home page (owner's design, 30 Dec 2026): one ring that says how far the next athlete is, their short name, and two things to do; behind it the living light ...
- `login.js`: The first page: who is testing, and where.
- `manualEntry.js`: The page for typing a result by hand (height, weight).
- `pictureViewer.js`: A kept picture opened full screen.
- `register.js`: Registering an athlete and changing their details.
- `report.js`: The report card of one athlete.
- `reportDetails.js`: The report card: the sheet with the details of one result, its picture of the attempts.
- `reports.js`: The list of reports.
- `roster.js`: The report of a group.
- `saved.js`: The page after a recording: result, reasons, what is next.
- `session.js`: The session page: collects what sessionPage.js shows.
- `sessionAsk.js`: Asked when a new assessment is started for someone who already has results today: go on with today's, or really start again.
- `sessionPage.js`: The session page: how much is done (the ring of the home page, small), one list, by test or by athlete, in which the next one stands out, and one Start for it.
- `settings.js`: The settings page: collects what settingsPage.js shows.
- `settingsPage.js`: The settings page: who is assessing, language, theme, what is good to know once (the ten tests, offline use and video), and about the app.
- `testAttempts.js`: The page of one test of one athlete: its attempts and the retake.

## src/ui/parts: buttons, sheets, lists

- `bottomSheet.js`: A bottom sheet that moves like the ones in common phone apps (maps, music players): drag it anywhere, it follows the finger; let go and it snaps open or closed, a quick flick ...
- `busyScreen.js`: The screen shown from the end of a recording until its result is on the screen (reading it again, saving, signing): a ruler whose marks rise and fall in a slow wave, a line of ...
- `edgeColours.js`: The colour of the page at its top and bottom edge, for the strips behind Android's status and navigation bars (Bridge.setEdges in WebAppActivity.kt).
- `html.js`: Small pieces of markup: safe text, icons, chips, bars.
- `kit.js`: The app's shared look (owner request 23 Dec 2026: "the same thing looks the same on every page"): one back button, one main button, one plain button, one bottom sheet with its ...
- `meterView.js`: The confidence meter on the screen: the points, the bar with the two limits, one sentence that says why it is green, amber or not saved, and the six rows with what was checked and ...
- `pickList.js`: The app's own list for a drop-down, in place of the phone's.
- `resultSheet.js`: The sheet after a recording, the same for every test: the number large, one plain line that says whether it can be used, why not, the attempts, the details folded away, and one ...
- `resultView.js`: A stored result as the pages show it: short reason, method, details.
- `shortName.js`: A name for a small place: the whole name when it is short, else the first name, never longer than the place.
- `values.js`: Results, times and dates as text, and the colour of a result.

## src/ui/motion: everything that moves

- `homeLight.js`: The living background of the home page: draws the light (lightShader.js), listens to the finger and moves it (lightForces.js).
- `index.js`: Everything that moves in the app.
- `leave.js`: Things that go: moved out of the page at once, so nothing can be tapped or found in them any more, and only their picture leaves softly.
- `lightForces.js`: What the finger does to the light on the home page, as numbers only: it pulls the ribbon, and sends a wave out.
- `lightShader.js`: The picture behind the home page, as a program for the phone's graphics chip: a ribbon of light, and in front of it a fine screen of dots.
- `pages.js`: From one page to the next.
- `patch.js`: Draws a page again without throwing it away: only what differs is changed, in place.
- `press.js`: Every button answers the finger: it gives way a little when touched and comes back, without a bounce, when let go, also after a very quick tap, when a plain :active style is gone ...
- `progress.js`: What was just done is seen: coming back to a page, its ring goes on from the old number to the new one; in the list of an assessment the border of the new result draws itself ...
- `start.js`: The title screen when the app opens.
- `tokens.js`: The few times and curves every movement of the app uses.

## src/shared: small helpers

- `dates.js`: Dates as the app writes them.
- `format.js`: Number formats the handbook asks for (units and precision), as functions, so the report, the audit text and the CSV agree.
- `geometry.js`: Points, distances and angles of the body landmarks.
- `i18n.js`: The page's t(en, hi) as a module, so measurement code can word its messages without importing the page.
- `log.js`: Structured log for failures the user is told about.
- `numeric.js`: Median, percentile and filters.
- `result.js`: The answer of a posture check that did not pass.
- `types.js`: Shared JSDoc types for the modules under src/.

## styles: the CSS, in the order index.html loads it

- `athletes.css`: The athletes page.
- `base.css`: The page itself: fonts, body, basic elements.
- `broad-film.css`: The moving athlete of the broad jump page.
- `capture.css`: The recording screen.
- `height-film.css`: The moving athlete of the height page.
- `home.css`: The home page, and the floating menu of the main pages.
- `jump-film.css`: The moving athlete of the vertical jump page.
- `kit.css`: The shared look of all pages: buttons, bars, sheets.
- `layout.css`: Layout of the pages and the shared components.
- `lists.css`: The grey lists used on many pages.
- `lit.css`: One look for every page (owner, 30 Dec 2026): a white page, a thin title, white cards with one soft shadow.
- `motion.css`: Movements between pages and in lists.
- `pages.css`: The simpler pages: register, consent, reports, about, manual entry.
- `pick-list.css`: The app's own drop-down list.
- `picture-viewer.css`: A kept picture, full screen.
- `print.css`: The A4 pages for PDF and print.
- `reach-film.css`: The moving athlete of the sit and reach page.
- `rows-setup.css`: The set-up of tests with lines to mark.
- `session.css`: The session page.
- `setup-sheet.css`: The camera set-up sheet of every test.
- `sit-ups.css`: The live count of the sit-ups.
- `splash.css`: The title screen and the report record.
- `test-drawings.css`: The drawings of the other test pages.
- `test-page.css`: The page of a test: drawing at the top, sliding panel.
- `throw-film.css`: The moving athlete of the ball throw page.
- `tokens.css`: Colours, sizes and fonts, light and dark.
- `vertical-jump.css`: The drawing of the vertical jump page.
- `weight.css`: The weight page.
