# Gestures

## Try Unfold in the browser

Select **Sweep**, then **Set low palms**. Press near the lower left of the motion strip. Hold still until the status reads **Move**, then drag diagonally up and right across about two thirds of the strip. After settling, wait a moment and repeat from the upper right down and left to collapse. One pointer supplies two mirrored, simulated palm samples. **Set high palms** prepares a reverse trial directly.

Use the two checkboxes to enable each direction independently. Adjust Rise, Spread and Hold. Settings persist for this browser origin. Collapse and the progress slider remain available for manual access. The [recogniser](../prototype/threejs/src/sweep.js) consumes palm observations independently of the [pointer adapter](../prototype/threejs/src/unfold.js).

## Native interaction specification

Begin with both hands low, palms up and close together. Sweep both upward and apart in one continuous movement. To collapse, begin high and apart, keep palms up and move down and inward. Do not close the underlying applications. Use [native Quest hand tracking](https://developers.meta.com/vr/documentation/unity/unity-handtracking-overview/). No external trackers are assumed.

The following values are simulator defaults awaiting seated calibration. Coordinates use metres above the desk and horizontal displacement relative to its centre.

| Gate | Default |
| --- | --- |
| Arm open | Both hands below 21 cm, separation below 23.5 cm, collapsed workspace. |
| Arm close | Both above 28 cm, separation over 42 cm, open workspace. |
| Eligibility | Two uncrossed, confidently tracked, free palms up for 180 ms. |
| Travel | Both rise 24 cm and each moves 18 cm outward. Reverse both signs for collapse. |
| Progress | Minimum of the four normalised distances. Use 1 minus progress for closing. |
| Rejection | Loss of confidence, competing grab, palm turn, crossing, timeout over 3.2 s, regression over 0.19 or component disagreement over 0.55. |
| Commit | At least 0.995 progress, then lock out for 600 ms. Release before completion resets. |

Derive palm direction from tracked joints and filter noisy positions before classification. Tune confidence and orientation hysteresis on device. Give OS gestures, desk contact, active grabs and typing priority. Defer single palm commands while both hands are arming. On tracking loss release held inputs and require a new neutral pose. Log aggregate outcomes only.

## Single-hand vocabulary

| Gesture | Planned recognition and intent |
| --- | --- |
| Pinch | Thumb/index closure with separate release threshold. Activate the highlighted target once. |
| Palm up | Stable open hand away from the desk. Summon the contextual dock. |
| Palm down | Open hand held over a calibrated desk. Present desk controls. |
| Swipe | Directional motion over an eligible card. Dismiss only past the commit distance. |
| Grab | Latch the selected frame while held. Move it and settle or snap on release. |

Open Gestures or press G to remap by hand, change sensitivity and delay, test, resolve duplicate assignments and save. F1–F5 exercise mappings. The browser simulates recognition. Production should isolate training from execution, reserve system gestures, show conflicts across contexts, support undo and let the user disable either sweep.

Verify ordinary typing, stretching, holding a mug, one missing hand, asymmetric speeds, fast reversals and sustained poses. Report deliberate success rate and false activations per hour alongside configuration and tracking conditions.

## Expanded library

The original editor remains available. **Tools → Gesture library** switches between left and right profiles. Reassignment swaps a duplicate destination with its previous binding. Simulate triggers the selected command. This is an intent simulator. Only the Sweep lab accepts continuous paired palm measurements.

| Candidate | Default result | Native evidence to collect |
| --- | --- | --- |
| Sweep up and apart | Unfold | Two confident upturned palms and coordinated travel |
| Sweep down and together | Fold | Opposite travel, no competing grab |
| Finger snap | Focus | Short middle-finger and thumb separation. Offer Shift F if unreliable. No microphone in this study. |
| Upward flick | Store window | Focused frame, brief high upward speed and release |
| Trace rectangle | Create display | Four corners, minimum area and closure |
| Circle object | Inspect selection | Closed path enclosing a single target |
| Spread fingers | Maximise | Fingertip span increases over one target |
| Swipe palm | Cycle workspace | Moving finger across a steady opposite palm |
| Cup hands | Show HUD | Inward normals, controlled proximity and dwell |
| Palm push | Dismiss display | Sustained outward motion with the selected target highlighted |
| Finger circle | Lens | Thumb/index loop and stable remaining fingers |
| Turn wrist | Wrist controls | Wrist turns toward eye, then holds |
| Pinch and pull | Extract supported content | Approved object handle and increasing distance from source |
| Extend index | Draw | Explicit drawing context and stable index extension |
| Palm up | Dock | One hand, no second palm arming |
| Both palms down | Desk | Stable pose near confirmed tabletop |
| Pinch and drag | Move selection | Capture and release with separate thresholds |
| Two-hand spread | Resize | Two grips on one object and changing separation |

The [candidate gate](../prototype/threejs/src/actions.js) models confidence hysteresis, a 160 ms dwell, cancellation and cooldown. Native work must calculate joint distances, palm normals, velocities, handedness, duration and context before proposing an action. Prioritise system gestures, safety cancellation, desk or drawing contact, captured manipulation, then workspace gestures. Route all successful candidates through the same intent catalogue. Test fast gestures early. Do not apply a long dwell to snaps or flicks without device evidence.
