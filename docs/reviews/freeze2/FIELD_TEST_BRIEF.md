# Field test brief: freeze 2 (Sit and Reach, standing vertical jump, standing broad jump)

This brief is for the team member who runs the phone test. It can go in the same session as the freeze 1 brief. Follow the steps in order and tick each box. If something does not behave as written here, write down what you saw and carry on with the next item. If you can, write the screen text in both English and Hindi. Do not change any setting in the app to "make it pass".

Volunteers: **at least 10 adults** (18 to 25). Each does 3 attempts per test. Mix heights and clothing, and include at least 3 people in loose track pants.

## 0. Before you start

- [ ] Use the same build as the freeze 1 session. Write its version (shown on the About screen) in `notes`.
- [ ] Turn **airplane mode on** for the whole session.
- [ ] Bring these instruments:
  - a 1 m floor tape for Sit and Reach (0 to 53 cm, the 23 cm mark exactly on the heel line, taped down);
  - a wall scale for the vertical jump;
  - a long tape along the broad jump lane;
  - masking tape for the take-off line;
  - a 30 cm ruler;
  - chalk or water for the fingertips;
  - a stopwatch;
  - the participant-code list and the reference sheet.
- [ ] Tap the tape reference (calibration) for each test. A scale guessed from the athlete's height can never give GREEN.

## 1. Consent check (every volunteer, before any recording)

Follow section 1 of `docs/reviews/freeze1/FIELD_TEST_BRIEF.md`. In short:
- Register each volunteer under a code, not their name.
- The volunteer signs consent on the phone, and the app shows **"Consent recorded"**. If it does not, do not record that person.
- Location is the volunteer's choice. A "no" must not stop the test.
- Say out loud, and get a yes: videos stay on this phone, nothing goes to any cloud or AI service, and they can withdraw at any time.
- Never film anyone on a personal phone, and never copy or send the app's videos.

## 2. Sit and Reach (KHOJ Test 3)

**Set-up**
- Phone on a tripod, **side-on** to the legs, about 2 to 2.5 m away. Put it low, at about the seated hip height, so that both hands, the feet, the knees and the floor tape are all in the picture. Write the distance and phone height you used.
- Use even light, with no window or sun behind the athlete. Write "sun", "shade" or "indoor" in `lighting`.
- The tape reader stands on the far side, beyond the feet, out of the picture if possible. If anyone else is in the picture, write "second person in frame".

**The tick box.** The capture screen has the box "I checked: V position, heels about 30 cm apart, shoes off, feet against the box". Before you tick it, check those four things with your own eyes and the 1 m tape. The box starts unticked for every attempt.

**Three attempts per volunteer**
1. A clean reach, box **ticked**.
2. A clean reach, box **unticked**.
3. One deliberate fault, box ticked. Rotate the fault across volunteers:
   - thumbs up (hand on its edge);
   - toes pointed forward (not up);
   - bouncing (2 or 3 quick pushes);
   - a fast lunge forward;
   - one hand clearly ahead of the other.

**Reference.** While the athlete holds for 2 s (time it with the stopwatch), the reader reads the tape at the fingertips, to 0.5 cm, without looking at the phone.

**What the app should do**
- **Box unticked:** the result is always AMBER, and the reasons include "V position / heel gap not checked" (`SITREACH_V_HEEL_GAP_UNVERIFIED`).
- **Box ticked:** that reason is gone. GREEN still needs every other check. AMBER is expected often, and is not a failure, when:
  - the far knee or the second hand is hidden (`SITREACH_KNEE_UNVERIFIED`, `SITREACH_HANDS_UNVERIFIED`);
  - the palms are unclear (`SITREACH_PALMS_UNVERIFIED`);
  - the toes are unclear (`SITREACH_TOES_UNVERIFIED`).
- **Palms:** thumbs up must give AMBER `SITREACH_PALMS_UNVERIFIED`, **never** a rejection.
- **Bouncing:** rejected `SITREACH_BOUNCING`. A fast lunge is rejected `SITREACH_JERKY`. Both use the attempt.
- **Toes pointed:** rejected `SITREACH_TOES_NOT_UP`, or AMBER `SITREACH_TOES_UNVERIFIED`.
- **One hand ahead:** rejected `SITREACH_FINGERTIPS_NOT_ALIGNED` or `SITREACH_UNEVEN_REACH`, or AMBER `SITREACH_HANDS_UNVERIFIED`.
- A reading above 53 cm is stored as 53 and is AMBER.

## 3. Standing vertical jump (KHOJ Test 4)

**Set-up**
- The athlete stands side-on to the wall scale, as in `docs/USER_GUIDE.md` Test 4. The phone is on a tripod facing the wall, about 3 m away, at waist height.
- The whole body must be in the picture, and the scale up to the highest jump reach. Write the distance.

**Three attempts per volunteer**
1. Standing reach with the heels flat, held for 1 s, then the jump.
2. The same as attempt 1.
3. A deliberate **tip-toe** standing reach: heels clearly off the floor, arm held for 1 s. Then lower the heels and jump.

**Reference**
- Chalk the middle finger. Read the standing-reach mark and the jump mark to 0.5 cm. The reference jump is the jump mark minus the standing-reach mark.
- For attempt 3, also take a flat standing reach just before it, and write it in `notes`.
- A person kneeling to the side writes "heels flat" or "heels up" for each standing reach. They must be out of the picture while recording.

**What the app should do**
- **Flat heels:** no `VJ_HEELS_RAISED`. AMBER `VJ_HEELS_NOT_SEEN` (loose trousers, hidden heels) or `VJ_ARM_NOT_VERIFIED` (hidden elbow) is possible. Write it down.
- **Tip-toe:** a value is stored, the result is AMBER with `VJ_HEELS_RAISED` (with the cm) or `VJ_HEELS_NOT_SEEN`, and the attempt is **not** rejected as "no standing reach". The value is expected to be **lower** than the flat-reach jump, because the standing reach is higher.

## 4. Standing broad jump (KHOJ Test 5)

**Set-up**
- Phone on a tripod, **side-on** to the jump, 3 to 4 m from the lane, at about knee to waist height. The take-off line and the whole landing zone must be in the picture.
- Put the take-off line **as near the middle of the picture as the landing allows**. Write whether the line is left or right of the centre, and by about how many cm on the floor.
- Mark a small cross on the line where the middle of the athlete's feet will be.
- On the capture screen, tap the take-off line **exactly at the cross**.
- **Check the drawn line against the tape.** The app draws a straight up-and-down TAKE-OFF LINE. Lay the ruler across the tape at the near foot's place and at the far foot's place. On the screen, read where the drawn line crosses the ruler. Write both offsets in cm in `notes`.

**Three attempts per volunteer** (feet slightly apart, about 20 cm). The toe positions are measured from the line edge:
1. Toes about 5 cm behind the line.
2. Toes touching the line (0 cm).
3. Toes about 5 cm over the line. This is a deliberate foul and uses the attempt.

**Reference**
- Before the jump, a second person reads the most forward toe against the line edge to 0.5 cm: minus is behind, plus is over. They step out of the picture **before** recording starts.
- After the landing, tape from the line to the back of the heel nearest the line, to 0.5 cm.

**Extra checks** (on one volunteer, using retakes where needed):
- Press Reset and record with **no line**: AMBER `TAKEOFF_LINE_NOT_SET`.
- Tap the line, then nudge the tripod: the status turns amber, and the result is AMBER `TAKEOFF_LINE_UNVERIFIED`.

**What the app should do**
- **Toes behind the line:** a value, no foul.
- **Toes on the line:** a value. AMBER `BJ_TOE_NEAR_LINE` is possible. A foul here is a **false foul**.
- **Toes 5 cm over:** rejected `BJ_TOE_OVER_LINE` with the cm, and the attempt is used. AMBER `BJ_TOE_NOT_SEEN` or `BJ_TOE_NEAR_LINE` is a miss: report it, but it is not a failure.
- **Heels hidden at landing:** AMBER `BJ_HEEL_NOT_SEEN`.

## 5. What to record

**Results CSV** (the app fills these): `participant_code`, `test_key`, `attempt_no`, `attempt_status`, `app_value`, `confidence`, `reason_codes`, `reason_labels`, `retake_reason`.

**Reference sheet**: `reference_value` (cm, 0.5), `reference_instrument` (tape, wall scale, ruler), `observer`, `device_model`, `lighting`, and `notes` with:
- **Sit and Reach:** tick box yes or no, and the fault kind.
- **Vertical jump:** heels flat or up, and the flat reach for attempt 3.
- **Broad jump:** the toe position in cm, the line offset from the picture centre, and the two drawn-line offsets.
- **All tests:** clothing, people in the picture, camera distance and height.

The CSV does not yet carry the toe-over-line cm of a valid jump, or the Sit and Reach check numbers (task T-F9). Until it does, copy any number shown in an amber or foul reason into `notes`.

## 6. Pass / fail

**Fail:**
- GREEN Sit and Reach with the box unticked.
- A thumbs-up hand rejected.
- A clean, slow reach rejected as `SITREACH_BOUNCING` or `SITREACH_JERKY`.
- A tip-toe attempt rejected as "no standing reach", or a tip-toe attempt that is GREEN.
- `BJ_TOE_OVER_LINE` when the reference toe was at 0 cm or behind the line.
- A toe 5 cm over the line that is GREEN.
- Any AMBER or rejection with no reason, or with the reason in one language only.

Report every case: volunteer code, attempt and reason codes.

**Report** (there is no pass mark yet; the owner sets the limits from these numbers):
- the number of volunteers and attempts;
- the share of tip-toe attempts that show `VJ_HEELS_RAISED`, and of flat attempts that show it;
- the number of false and missed broad-jump fouls;
- the Sit and Reach green rate with the box ticked, with the count of each amber reason;
- the app value against the reference for every valid attempt, as a difference in cm.

Write numbers only. **No video, no photo, no names.**
