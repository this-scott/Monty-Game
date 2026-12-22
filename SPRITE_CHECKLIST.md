# Digital Monty — Sprite Checklist

Based on [README.md](./README.md).

> **Canvas / Orientation Note:** Portrait orientation is **~200px wide × 500px tall** (sitting, jumping). Flip to landscape (**~500px wide × 200px tall**) for walking / side full-body poses. Left-facing sprites can be mirrored horizontally in code for right-facing movement.

---

## 1. Default View — Headshot & Petting (~200 × 500px)
Used when Monty is resting on the desktop before clicking to open actions.

- [x] Sitting headshot — idle (default base pose) → `sprites/head/head_idle.png`
- [x] Face animation frames (idle loop: blinking, ears twitching, slight head tilt, panting/breathing) → `sprites/head/head_blink.png`, `head_ear_twitch.png`, `head_tilt.png`, `head_pant.png`
- [x] Petting face animation frames (happy closed/squinting eyes, smile/tongue out, relaxed ears) → `sprites/head/head_pet_1.png`, `head_pet_2.png`

## 2. Full-Body Sitting View & Size Scale (~200 × 500px)
Shown when clicking Monty once to reveal his full body resting/sitting and the action buttons.

> *Tip:* Keep Monty's **body** and **head** as separate layers so you can draw the 10 torso sizes once and reuse all face/petting animations on top of every size.

- [x] Full-body resting/sitting — Size 1 *(very thin / underweight)* → `sprites/body/body_size_01.png` *(preview: `sprites/composites/sit_size_01.png`)*
- [x] Full-body resting/sitting — Size 2 *(thin / skinny)* → `sprites/body/body_size_02.png` *(preview: `sprites/composites/sit_size_02.png`)*
- [x] Full-body resting/sitting — Size 3 *(lean / athletic)* → `sprites/body/body_size_03.png` *(preview: `sprites/composites/sit_size_03.png`)*
- [x] Full-body resting/sitting — Size 4 *(ideal healthy weight)* → `sprites/body/body_size_04.png` *(preview: `sprites/composites/sit_size_04.png`)*
- [x] Full-body resting/sitting — Size 5 *(healthy / solid)* → `sprites/body/body_size_05.png` *(preview: `sprites/composites/sit_size_05.png`)*
- [x] Full-body resting/sitting — Size 6 *(stocky / soft)* → `sprites/body/body_size_06.png` *(preview: `sprites/composites/sit_size_06.png`)*
- [x] Full-body resting/sitting — Size 7 *(slightly overweight / chubby)* → `sprites/body/body_size_07.png` *(preview: `sprites/composites/sit_size_07.png`)*
- [x] Full-body resting/sitting — Size 8 *(overweight / chunky)* → `sprites/body/body_size_08.png` *(preview: `sprites/composites/sit_size_08.png`)*
- [x] Full-body resting/sitting — Size 9 *(very overweight / hefty)* → `sprites/body/body_size_09.png` *(preview: `sprites/composites/sit_size_09.png`)*
- [x] Full-body resting/sitting — Size 10 *(obese / heavy chonk)* → `sprites/body/body_size_10.png` *(preview: `sprites/composites/sit_size_10.png`)*

## 3. Shared Behind-Body Layer
Rendered behind Monty's body whenever visible.

- [x] Tail wagging animation (2–4+ looping frames behind sitting and/or side bodies) → `sprites/tail/tail_wag_1.png`–`tail_wag_4.png`

## 4. Action Menu UI (Opens Behind Monty)
The 3 buttons that animate out behind Monty on click (top-left, top-middle, top-right).

- [x] Feed button (idle / hover / pressed) → `sprites/ui/btn_feed_idle.png`, `btn_feed_hover.png`, `btn_feed_pressed.png`
- [x] Stats button (idle / hover / pressed) → `sprites/ui/btn_stats_idle.png`, `btn_stats_hover.png`, `btn_stats_pressed.png`
- [x] Play button (idle / hover / pressed) → `sprites/ui/btn_play_idle.png`, `btn_play_hover.png`, `btn_play_pressed.png`
- [ ] *(Optional)* Button open/pop-in frames (if using frame-by-frame animation instead of code tweening)

## 5. Walking / Side Full Body (~500 × 200px)
Used for side-view walking (only one direction needed; mirror horizontally for the other).

- [x] Walk cycle animation frames (typically 4–6 frames: contact, down, pass, up) → `sprites/walk/walk_1_contact.png`, `walk_2_down.png`, `walk_3_pass.png`, `walk_4_up.png`
- [x] *(Optional)* Side standing / idle pose → `sprites/walk/side_idle.png`

## 6. Feed Action
Used when the **Feed** button is triggered.

- [x] Treat sprite (appears above Monty, falls on click, or is dragged over him) → `sprites/items/treat.png`
- [x] Mouth open / expecting face *(can be part of face animations or a dedicated eating transition)* → `sprites/head/head_mouth_open.png`
- [x] Eating / chewing face animation (2–4 frames when the treat reaches his mouth/drop zone) → `sprites/head/head_chew_1.png`, `head_chew_2.png`, `head_chew_3.png`

## 7. Play Action — Tennis Ball Catch Mini-Game
Used when the **Play** button is triggered.

- [x] Jump / air / falling sprite — left & right (`sprites/jump/jump_air_left.png`, `jump_air_right.png`, `jump_fall_left.png`, `jump_fall_right.png`; front-facing kept as `jump_air_front.png`)
- [x] Tennis ball sprite → `sprites/items/tennis_ball.png`
- [x] Catch variant / mouth-with-ball sprite — left & right (`sprites/jump/jump_catch_left.png`, `jump_catch_right.png`; front-facing kept as `jump_catch_front.png`)
- [x] Aim / slingshot reticle or trajectory dot sprite (for the Angry Birds-style launch) → `sprites/items/aim_dot.png`, `sprites/items/aim_reticle.png`

## 8. Stats Action
- No sprites needed — opens the JSON file holding Monty's stats (currently just `size`) in the default text editor.
