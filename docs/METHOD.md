# Coaching method

The app measures a swing, compares it with a rubric, and picks at most two things to work on. The rubric lives in [`app/js/rubric.js`](../app/js/rubric.js), with a source link on every check and drill. This page explains the choices behind it.

## From video to advice

1. The person marks ball contact and taps the hitter. The tracker cannot see the ball, and every other moment is found relative to contact.
2. MediaPipe Pose finds 33 body points in each still. The app follows the tapped player by position, body size, pose and shirt color.
3. The background is matched between stills to cancel camera movement.
4. Plant, take-off, arm load and landing are found from the hips, feet and elbow.
5. Twelve checks are measured. Each camera angle is trusted only for what it can show. Upper arm height, for example, is never read from the side.
6. Fixes are ranked by how far off they are, how much the check matters, and how clearly it was seen. The top two become the focus.

## Where the ranges come from

Ranges marked `study` sit around published averages. Ranges marked `judgement` are ours, informed by the sources, and the app says so on screen.

| Check | Published reference | Range used | Basis |
| --- | --- | --- | --- |
| Arms swing back | 82° to 96° behind the trunk (Fuchs 2019) | 65° or more | judgement |
| Chest lean at the plant | 33° to 38° (Fuchs 2019) | 20° to 48° | judgement |
| Knee bend, hitting side | 90° to 96° (Fuchs 2019) | 80° to 118° | judgement |
| Elbow at contact | 146° ± 10°, reported as 34° of flexion (Reeser 2010) | 136° or more | study |
| Upper arm height at contact | about 130° ± 8° (Reeser 2010) | 115° to 152° | study |
| Knee bend on landing | More bend advised, no number given (Xu 2021) | 135° or less | judgement |
| The other six | Coaching articles, no numbers | see the rubric | judgement |

The studies used 3D motion capture on trained players. Reeser measured 14 college women and Fuchs one team of each sex. This app reads flat video, so its ranges are wider.

## Where the sources disagree

- **Elbow height when loading.** Some coaches teach a high elbow, others a level one. Giatsis and Tilp found five arm swing styles among Olympic finalists. The app does not score it.
- **One-foot landings.** Xu found less knee bend and more impact on one leg. Forman accepts a controlled one-foot landing. The app flags a gap over 70 ms and shows both sources.
- **Beach.** Tilp found slower movement and different leg angles on sand but the abstract gives no numbers. The app widens the knee bend tolerance on the beach and changes nothing else.

## Known limits

- Backswing, chest lean and knee bend read the body from the side. Hitters often plant turned toward the camera, and those readings are then marked rough, not counted, and never picked as a fix.
- The slow-motion check assumes a torso of about half a meter. It asks, and never changes the speed by itself.
- From the side, the head can hide the hitting arm while it loads. The app then says it could not see the elbow bend instead of guessing.
- A clip that starts after the arms have swung back gives no backswing reading.
- Limbs pointing at the camera read wrong in flat video.
- Fast arms blur, so contact numbers can be off by several degrees.
- Drill sets and reps are our suggestion.
- The rubric has not been checked by a coach or tested against real improvement.
