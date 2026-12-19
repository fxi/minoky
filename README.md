# Minoky · The Ascent and The Magic Forest

Minoky crosses an industrial complex at night. Between concrete towers, two sections of a bridge align from a single viewpoint. A doorway opens onto a sunlit forest. A handwheel draws three fern bridges out of their coils. A single drop of water brings the tree into flower.

## Getting started

Use Node.js 24 and npm. Run `npm ci` and `npm run dev` from the project root. Open [Minoky locally](http://localhost:5173/minoky/) or use the address printed by Vite.

Run `npm run build` followed by `npm run preview` to check the production version. Serve the contents of `dist/` under `/minoky/`.

## Controls

- Select **Play** to start in The Ascent. **Levels** lets you start in either part of the world. Reaching the forest from the complex unlocks **Replay the crossing**, starting on the pressure plate with the stairs unfolded.
- Tap anywhere along a walkable surface, including individual stair treads. Minoky follows the whole connected route to the chosen spot. An unreachable destination gets a shake of the head.
- Tap the stone doorway to cross between worlds. The tree, the drop and the stairs keep their state. Drag horizontally or use the arrow keys to orbit. The camera can turn during ordinary walks. A perspective crossing holds the view until Minoky clears the seam.
- Pinch or scroll to zoom. Press 0 to reset the framing.
- Pull the metal grip beside the folded stairs down to the lower contact. Push it up to retract the steps. It holds intermediate positions and locks when Minoky is on the steps.
- Turn the forest wheel by circling its handle. You can also drag the hub horizontally. Release to settle into the nearest quarter turn. A paw or a drop on a brass flower cup holds its fern in place. The wheel locks when Minoky or the drop is on a moving span.
- Tap the drop to collect it. Minoky walks to it if needed. Tap it again to set it down.
- Hold still for 650 ms or press Escape to pause. From there you can mute the sound, resume, restart or return to the main menu. **Continue** restores a paused run while the page stays open. The browser remembers the sound preference and completed levels when local storage is available.
- Navigate menus with Tab or the up and down arrows, then press Enter. Escape goes back or toggles pause.

<details>
<summary>Walkthrough</summary>

**The Ascent** begins at the foot of the stairs. Climb to the first landing. Drag to the right by about half the screen width to align the bridge. Tap the plate with five orange slots. When the camera moves closer, pull the grip beside the stairs down its track until it meets the lit contact. Tap the doorway. Minoky walks through it and into the clearing.

**The Magic Forest** has three cups, one on each side of the central leaf and one at its front edge. Each cup controls one fern. Watering a cup opens a flower on the high branch, even after the drop moves on.

1. Turn the wheel a quarter turn clockwise. Collect the drop on the right mushroom and walk onto the cup behind it.
2. Turn the wheel a quarter turn counterclockwise. Set down the drop. Walk to the cup in front of the central leaf.
3. Turn the wheel half a turn. The upper fern opens while the two lower ones stay extended.
4. Tap the drop to retrieve it. Return to the central cup. Set the drop down and pick it up again.
5. Walk to the left cup and leave the drop there. Tap the high loop in the branch to walk the full route and see the tree bloom.

Explore the fork on the far left to stir the fireflies. The world remains open after flowering. Tap the stone doorway to return to The Ascent while the route is connected.

</details>

## Art direction

[Contact sheet](./_ref_design/planche.jpg) · [Original sketch](./_ref_design/study_design.png) · [Image prompts](./_ref_design/etudes/prompts.md) · [Game design](./specs_game_minoky_draft.md)

### Baseline for future levels

The Ascent sets the visual and technical baseline. Use concept images to explore materials, lighting and proportions. Build every layer of the playable world in 3D, either by hand or procedurally.

- Give depth to the foreground, the path, nearby structures and the horizon. Check silhouettes at phone size.
- Connect structures in space. A cable needs two anchors. A walkway suggests a route and needs a purpose. Design and test every impossible connection deliberately.
- Inspect all reachable angles, camera rotations and portal crossings. Changes in perspective or gravity also require checks of local orientation, foot placement and occlusion.
- Reuse meshes and materials. Track download size and device frame rate separately. Reduce distant detail where appropriate. Refresh cached views whenever the camera or scenery changes.

## Implementation

- The title screen frames Minoky in front of the doorway using the same 3D scene and a dedicated camera in `src/menu.js`. Returning to the menu from pause keeps the level clock frozen.
- `src/level.js` defines the paths and crossing conditions. `src/complex.js` and `src/shafts.js` build the industrial complex and surrounding towers in 3D. The renderer caches the tower view while the camera is stationary. The concrete and iron textures are in `public/charbon.webp` and `public/oxyde.webp`.
- The two sides of the doorway share a camera, a threshold and a single walking track. `src/portal.js` renders the destination through the opening with the same camera, then exchanges the two views when the camera crosses the threshold. The camera moves down to Minoky's height and arcs back to the overview on arrival.
- `src/garden.js` builds the return doorway and stone approach. `src/forest.js` defines the fixed paths, cam angles, brakes and moving spans. `src/navigation.js` splits both worlds’ paths at the chosen stops. `src/motion.js` drives a single walk over the connected edges.
- `src/botany.js` builds leaves, wood and moss. `src/tree.js` assembles the living tree, `src/canopy.js` builds the surrounding forest and light shafts, and `src/clockwork.js` connects the handwheel, belts, pressure cups and articulated ferns.
- The GLB contains the pieces of Minoky's body. `src/body.js` assembles and animates them. The spine and tail deform every frame. The elbows, knees and hocks follow the paw contacts calculated in `src/gait.js`. Geometry and foot placement share the same tread depth and riser height. To rebuild the GLB with Blender 5, run `blender -b --factory-startup --python-exit-code 1 --python tools/minoky.py` from the project root.
- At each perspective crossing, `src/gait.js` shifts Minoky along the camera's line of sight. Minoky moves to the nearer path before the nose reaches the edge and moves to the farther path once the tail clears it. If the cat's proportions change, check `noseReach` and `tailReach` against the animated mesh in `tests/gait.test.js`.
- The first player gesture starts the synthesized Web Audio soundscape. Visual cues remain available with sound off.
- Three.js uses WebGPU with a WebGL 2 fallback. The renderer can reduce resolution in steps if the frame rate stays below 29 fps.

## Validation

Run `npm test` to check navigation, paw placement, alignment, constant speed at the threshold in both directions, intermediate stops, all 64 cam positions, interlocks and a complete puzzle solution.

For browser tests, install the engines with `npx playwright install chromium webkit`. Run `npm run test:browser` and `npm run test:browser -- webkit`. An optional executable path can follow the browser name. Tests start Vite, use the game controls and save screenshots in `.test-results/`.

- `--menu` checks the title screen, credits, level selection, pause, resume and restart.
- `--forest` enters The Magic Forest through level selection and plays through flowering and checks that exploration can continue.
- `--quick` advances the animation clock faster during the forest puzzle for browser regression tests.
- `--detour` visits the fireflies on the side branch and checks the four views of the open bridges.
- `--landscape` plays the forest in landscape orientation and, on the full route, crosses the threshold from the second viewpoint.
- `--record` exports the portal walk in fixed 1/30-second steps.

The automated route has run on macOS with Chromium using WebGL 2 and WebKit using WebGPU. Tests use a 390 × 844 touch viewport and check framing at 1280 × 800. The two-second idle sample is a local regression check.

### Remaining playtests

- Serve `dist/` over HTTPS at the intended path. Measure frame rate during rotations, stair deployment and the crossing on an iPhone and a mid-range Android phone. Aim for at least 30 fps, ideally 60. Check pinch zoom, wake from sleep and silent mode.
- Give three to five people the fullscreen game without instructions or a walkthrough. Observe their first gesture, discovery of rotation, first crossing, discovery of the sliding handle, sticking points and any interventions. Afterwards, ask them to explain how the bridge connects.
- Record device model, browser, frame rate, any loss of sight of Minoky and moments of hesitation. Use these observations to guide the look and layout of future levels.
- Time first attempts at The Magic Forest. Aim for eight to fifteen minutes on the main path. Check whether players discover the wheel and the drop, understand how weight stops a fern and connect the three cups to the flowers overhead.

## Optional design reviews

Put one or both questions in `.test-results/review.json` in the project root. This file is ignored by Git. Replace the contents before each review.

```json
{
  "claude": "What could make this mechanism hard to read?",
  "agy": "Which puzzle states would you test first?"
}
```

Run `node tools/review.mjs` with no arguments. Only the keys above are accepted. The selected CLIs receive their respective text in plan mode and print replies to the terminal. Keep secrets out of the questions. Each runs in its own temporary folder. Claude has no tools and Gemini Neon uses the agy sandbox. On macOS a sandbox profile also denies writes to the project. The CLIs may still use their own credentials and logs. The prompt file remains local until replaced or removed.
