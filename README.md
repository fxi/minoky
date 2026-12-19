# Minoky · The Ascent

Minoky crosses an industrial complex at night. Between concrete towers, two sections of a bridge align from a single viewpoint. A doorway leads into a sunlit forest.

## Getting started

Use Node.js 24 and npm. Run `npm ci` and `npm run dev` from the project root. Open [Minoky locally](http://localhost:5173/minoky/) or use the address printed by Vite.

Run `npm run build` followed by `npm run preview` to check the production version. Serve the contents of `dist/` under `/minoky/`.

## Controls

- Select **Play** or open **Levels** to start The Ascent. After finishing it, **Replay the crossing** starts on the pressure plate with the stairs unfolded.
- Tap or click a destination. When Minoky stops, drag horizontally or use the left and right arrow keys to rotate the world.
- Pinch or scroll to zoom. Press 0 to reset the framing.
- Pause to mute the sound, resume, restart or return to the main menu. **Continue** restores a paused run while the page stays open. The browser remembers the sound preference and completed levels when local storage is available.
- Navigate menus with Tab or the up and down arrows, then press Enter. Escape goes back or toggles pause.

<details>
<summary>Walkthrough</summary>

Climb to the first landing. Drag to the right by about half the screen width to align the bridge. Tap the plate with five orange slots. Once Minoky reaches it, tap it again to unfold the stairs. Tap the doorway. Minoky walks through it and into the clearing, where the demo ends.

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
- The one-way doorway shows the forest from the front and open space from behind. In `src/portal.js`, both worlds share a camera. The orthographic view gradually gains perspective as Minoky approaches. Once the frame leaves the field of view, only the forest needs rendering. The walk continues along a single path. `src/garden.js` models the path, ruins and five distant layers of trees.
- The GLB contains the pieces of Minoky's body. `src/body.js` assembles and animates them. The spine and tail deform every frame. The elbows, knees and hocks follow the paw contacts calculated in `src/gait.js`. Geometry and foot placement share the same tread depth and riser height. To rebuild the GLB with Blender 5, run `blender -b --factory-startup --python-exit-code 1 --python tools/minoky.py` from the project root.
- The first player gesture starts the synthesized Web Audio soundscape. Visual cues remain available with sound off.
- Three.js uses WebGPU with a WebGL 2 fallback. The renderer can reduce resolution in steps if the frame rate stays below 29 fps.

## Validation

Run `npm test` to check navigation, paw placement, bridge alignment and speed at the threshold.

For browser tests, install the engines with `npx playwright install chromium webkit`. Run `npm run test:browser` and `npm run test:browser -- webkit`. An optional executable path can follow the browser name. Tests start Vite, use the game controls and save screenshots in `.test-results/`.

- `--menu` checks the title screen, credits, level selection, pause, resume and restart.
- `--landscape` crosses the threshold in landscape orientation from the second viewpoint.
- `--record` exports the final walk in fixed 1/30-second steps.

The automated route has run on macOS with Chromium using WebGL 2 and WebKit using WebGPU. Tests use a 390 × 844 touch viewport and check framing at 1280 × 800. The two-second idle sample is a local regression check.

### Remaining playtests

- Serve `dist/` over HTTPS at the intended path. Measure frame rate during rotations, stair deployment and the crossing on an iPhone and a mid-range Android phone. Aim for at least 30 fps, ideally 60. Check pinch zoom, wake from sleep and silent mode.
- Give three to five people the fullscreen game without instructions or a walkthrough. Observe their first gesture, discovery of rotation, first crossing, activation of the plate, sticking points and any interventions. Afterwards, ask them to explain how the bridge connects.
- Record device model, browser, frame rate, any loss of sight of Minoky and moments of hesitation. Use these observations to guide the look and layout of future levels.
