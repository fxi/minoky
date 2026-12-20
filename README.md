# Minoky · The Ascent, The Cloister and The Taj Mahal

Minoky crosses an industrial complex at night. Between concrete towers, two sections of a bridge align from a single viewpoint. A doorway opens onto a cloister of pale concrete hanging over a midnight void. A slider draws a beam and a staircase out of the walls. A fillet turns a wall into a floor. At the top, a chapel door glows. Behind it a pastel mausoleum stands in still water at dawn. Everything there exists twice, and the reflection can be walked on.

## Getting started

Use Node.js 24 and npm. Run `npm ci` and `npm run dev` from the project root. Open [Minoky locally](http://localhost:5173/minoky/) or use the address printed by Vite.

Run `npm run build` followed by `npm run preview` to check the production version. Serve the contents of `dist/` under `/minoky/`.

## GitHub Pages

The [Pages workflow](./.github/workflows/deploy.yml) runs `npm ci` and `npm run build:pages` on Node.js 24. Pull requests targeting `main` run the tests and production build. A push to `main` also publishes the contents of `dist/` to [fxi.io/minoky](https://fxi.io/minoky/). To redeploy, select **Actions → Deploy Minoky to GitHub Pages → Run workflow** on `main`.

Keep **Settings → Pages → Source** set to **GitHub Actions**. The project inherits `fxi.io` from the account site. Leave the project's custom domain empty. Vite reads `PAGES_BASE_PATH` from the workflow and defaults to `/minoky/` locally, including for the model and textures.

## Controls

- Select **Play** to start the first level still to solve. **Levels** lists all ten levels: solved levels and the next one can be entered, the others are greyed out. Three levels are named so far and seven slots are reserved. **Credits** lists the author, the art and the licenses.
- Tap anywhere along a walkable surface, including individual stair treads. Minoky follows the whole connected route to the chosen spot. An unreachable destination gets a shake of the head.
- Tap Minoky to pat her. A tap that names a place a stride away from her is a walk instead. With a mouse, rest the pointer beside her and she rubs against it. Leave her alone and she sits, washes, calls for attention and finally naps.
- Tap the stone doorway to cross between worlds. The stairs keep their state. Drag horizontally or use the arrow keys to orbit. The camera can turn during ordinary walks. A perspective crossing holds the view until Minoky clears the seam.
- Pinch or scroll to zoom. Press 0 to reset the framing.
- In The Ascent, pull the metal grip beside the folded stairs down to the lower contact. Push it up to retract the steps. It holds intermediate positions and locks when Minoky is on the steps.
- In The Cloister, drag the black ball on the central drum along its slot. It settles on one of three stops and locks while Minoky stands on a moving piece.
- In The Taj Mahal, drag the black ball on the tall mast to raise the mint lift through its three stops. Drag the lantern over the doorway up or down its mast to aim the ray. The lift locks while Minoky stands on either of its faces.
- Hold still for 650 ms or press Escape to pause. From there you can mute the sound, resume, restart or return to the main menu. **Continue** restores a paused run while the page stays open. The browser remembers the sound preference and completed levels when local storage is available.
- Navigate menus with Tab or the up and down arrows, then press Enter. Escape goes back or toggles pause.

<details>
<summary>Walkthrough</summary>

**The Ascent** begins at the foot of the stairs. Climb to the first landing. Drag to the right by about half the screen width to align the bridge. Tap the plate with five orange slots. When the camera moves closer, pull the grip beside the stairs down its track until it meets the lit contact. Tap the doorway. Minoky walks through it and onto the cloister landing.

**The Cloister** begins on the landing behind the doorway.

1. Climb the first flight to the terrace.
2. Pull the ball down to the middle stop. A beam slides out of the drum and bridges the gap.
3. Tap the top of the monolith. Minoky crosses the beam, follows the fillet onto the vertical wall, walks up it and rolls over the crest to the outer edge.
4. Drag to the right by about half the screen width. The edge meets the lip of the upper landing. Cross it.
5. Turn back and pull the ball down to the last stop. The beam retracts and the second flight slides out of its slots in the wall.
6. Climb to the chapel and walk through its door onto the quay of The Taj Mahal.

**The Taj Mahal** begins on the quay. Each slab has a twin in the water, and the underside of a slab is a floor down there.

1. Walk to the end of the ear that juts out of the quay.
2. Drag to the right by about half the screen width. The ear meets the reflection of the east pad. Cross onto it.
3. Drag the black ball up to its middle stop. The lift rises to the banks and its reflection sinks to join the two reflected floors.
4. Tap the reflection of the west pad. Minoky goes down the belly of the east stairs, crosses under the lift and comes up the belly of the west stairs. Walk to the outer edge of the pad.
5. Drag to the right again to look from behind. The edge meets the lip of the high gallery. Cross it.
6. Tap the porch. Minoky follows the gallery, takes the fillet onto the rose wall, rolls over its crest and walks round the roof.
7. Drag the lantern to the top of its mast. Its ray glances off the water towards the oculus, but the lift is in the way.
8. Move the lift to its lowest or highest stop. The ray reaches the oculus and the door opens. Walk in.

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

- `src/menu.js` lists the levels in play order, with empty entries for levels to come. A level opens once the previous one is solved. Add a name and an id there to open a slot.
- The title screen frames Minoky in front of the doorway using the same 3D scene and a dedicated camera in `src/menu.js`. Returning to the menu from pause keeps the level clock frozen.
- `src/level.js` defines the paths and crossing conditions of The Ascent. `src/complex.js` and `src/shafts.js` build the industrial complex and surrounding towers in 3D. The renderer caches the tower view while the camera is stationary. The concrete and iron textures are in `public/charbon.webp` and `public/oxyde.webp`.
- The two sides of the doorway share a camera, a threshold and a single walking track. `src/portal.js` renders the destination through the opening with the same camera, then exchanges the two views when the camera crosses the threshold. The camera moves down to Minoky's height and arcs back to the overview on arrival.
- `src/cloister.js` defines the paths of The Cloister, including the two arcs that carry Minoky onto and off the vertical wall, the perspective seam and the three slider stops. `src/navigation.js` splits both worlds’ paths at the chosen stops. `src/motion.js` drives a single walk over the connected edges.
- `src/worlds.js` is the registry of worlds: nodes, open edges for a given state, doorways, the points the camera frames and the sliders. It also lists the doors that join two worlds. Add a world there and `src/motion.js`, `src/navigation.js`, `src/portal.js` and `src/main.js` pick it up.
- `src/taj.js` defines The Taj Mahal in local coordinates with the water at y = 0. The reflection is real geometry: `src/mausoleum.js` builds the level once and clones it into a group scaled by −1 in Y, tinted by the water. Reflected stairs climb towards +Z and carry `toward: 1`. `lightPath` traces the lantern's ray in the plane of the axis, and the edge into the tomb is open only while it lands on the oculus. `src/lagoon.js` builds the pastel backdrop.
- Colours in The Taj Mahal have one job each: ivory carries, rose is a wall Minoky can walk on, mint moves, ochre belongs to a mechanism, cerulean crowns.
- The rear view tilts the camera by `rearTilt`. Compute any seam with `sightline(view)` from `src/level.js` so both lips stay on one line of sight.
- `src/concrete.js` holds the cloister's material and form vocabulary. It draws the board-marked concrete texture, bakes a directional light and local lamps into vertex colours, and builds soft-cornered slabs, drums, rings, hooded doorways and wall plates with real openings. `src/sanctuary.js` assembles the playable structure and its neighbours from these. `src/aqueducts.js` builds the distant megastructure and caches its view while the camera rests.
- Every structure in `src/sanctuary.js` is placed from the points in `src/cloister.js`. Neighbouring structures stay below the sight lines to the path in the two front views. Check all four views after moving one.
- `public/minoky.glb` contains the head, ears, whiskers, blinking eyelids and body sections. To rebuild it with Blender 5, run `blender -b --factory-startup --python-exit-code 1 --python tools/minoky.py` from the project root. The game adds the amber eyes and black coat in `src/coat.js`. The fur texture follows coordinates set before the mesh bends.
- `src/body.js` deforms the spine, limbs and tail each frame. The elbows, knees and hocks follow the paw contacts calculated in `src/gait.js`. The shadow under each paw follows its final pose. The cached view through the doorway excludes Minoky and her shadows until a crossing begins.
- Left alone on level ground, Minoky sits down, washes a paw, looks up to meow and eventually curls up to sleep. `src/mood.js` schedules these behaviours. A mouse pointer resting beside her earns one rub, and a tap on her head or body is a pat.
- With the dev server running, open the [five poses](http://localhost:5173/minoky/tools/studio.html?sheet), [portrait](http://localhost:5173/minoky/tools/studio.html?motion=sit&views=portrait&face&cols=1) or [animated turn](http://localhost:5173/minoky/tools/studio.html?motion=turn&views=front&live). The studio accepts `motion=walk|turn|pivot|idle|sit|groom|beg|sleep|rub`, `views=side,rear,front,portrait,game,away,top` and `cols`. Add `grid` to check contacts.
- At each perspective crossing, `src/gait.js` shifts Minoky along the camera's line of sight. Minoky moves to the nearer path before the nose reaches the edge and moves to the farther path once the tail clears it. If the cat's proportions change, check `noseReach` and `tailReach` against the animated mesh in `tests/gait.test.js`.
- The first player gesture starts the synthesized Web Audio soundscape. Visual cues remain available with sound off.
- Three.js uses WebGPU with a WebGL 2 fallback. The renderer can reduce resolution in steps if the frame rate stays below 29 fps.

## Validation

Run `npm test` to check navigation, paw placement, bridge alignment, constant speed at the threshold in both directions, intermediate stops, the slider interlocks, the walk up the vertical wall, a complete solution of The Cloister, both mirror seams, the table of lantern and lift positions and a complete solution of The Taj Mahal.

For browser tests, install the engines with `npx playwright install chromium webkit`. Run `npm run test:browser` and `npm run test:browser -- webkit`. An optional executable path can follow the browser name. Tests start Vite, use the game controls and save screenshots in `.test-results/`.

- With no option, the test plays The Ascent, The Cloister and The Taj Mahal in one run, crossing both doorways.
- `--cloister` records The Ascent as solved, enters The Cloister from the level list and plays on to the tomb.
- `--taj` records the first two levels as solved and plays The Taj Mahal alone.
- `--quick` advances the animation clock faster for browser regression tests.
- `--landscape` plays the level chosen with `--cloister` or `--taj` in landscape orientation.

The full route has run on macOS with Chromium using WebGL 2 and WebKit using WebGPU. Tests use a 390 × 844 touch viewport and check the title at 1280 × 800.

### Remaining playtests

- Serve `dist/` over HTTPS at the intended path. Measure frame rate during rotations, stair deployment and the crossing on an iPhone and a mid-range Android phone. Aim for at least 30 fps, ideally 60. Check pinch zoom, wake from sleep and silent mode.
- Give three to five people the fullscreen game without instructions or a walkthrough. Observe their first gesture, discovery of rotation, first crossing, discovery of the sliders, sticking points and any interventions. Afterwards, ask them to explain how the bridge connects.
- Record device model, browser, frame rate, any loss of sight of Minoky and moments of hesitation. Use these observations to guide the look and layout of future levels.
- Time first attempts at The Taj Mahal. The target is three to four minutes. Check whether players read the reflection as walkable, find the rear-view seam and connect the lift with the blocked ray. At phone size Minoky is small in this level: check that the seams remain readable without zooming.
- Time first attempts at The Cloister. Check whether players discover the ball, read the slots in the wall as a staircase and expect Minoky to walk up the wall.

## License

The source code is under the [MIT License](./LICENSE). The game content, meaning Minoky herself, the levels, the art, the textures, the text and the sound, is under [CC BY-NC-SA 4.0](./LICENSE-CONTENT.md): share and adapt it with credit, not commercially, under the same license.

## Optional design reviews

Put one or both questions in `.test-results/review.json` in the project root. This file is ignored by Git. Replace the contents before each review.

```json
{
  "claude": "What could make this mechanism hard to read?",
  "agy": "Which puzzle states would you test first?"
}
```

Run `node tools/review.mjs` with no arguments. Only the keys above are accepted. The selected CLIs receive their respective text in plan mode and print replies to the terminal. Keep secrets out of the questions. Each runs in its own temporary folder. Claude has no tools and Gemini Neon uses the agy sandbox. On macOS a sandbox profile also denies writes to the project. The CLIs may still use their own credentials and logs. The prompt file remains local until replaced or removed.
