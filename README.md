# Minoky

Guide Minoky, a black cat, through four connected 3D puzzles. Tap a destination to walk there. When the path ends, turn the camera to line up distant ledges or move part of the scenery to open a route.

[Play Minoky](https://fxi.io/minoky/) · [Run locally](#getting-started) · [Controls](#controls) · [Validation](#validation) · [Illustrated design book](design/README.md)

| Level | What to look for |
| --- | --- |
| The Ascent | Two broken spans form a bridge from one particular angle. |
| The Cloister | A slider controls a beam and a staircase. A curved path takes Minoky up a wall. |
| The Taj Mahal | Minoky can walk through the reflection in the water. A lantern shines towards the tomb. |
| The Cube | A staircase leads to a theatre with a different stage on each of its six faces. |

## Getting started

Use Node.js 24 and npm. Run `npm ci` and `npm run dev` from the project root. Open [Minoky locally](http://localhost:5173/minoky/) or use the address printed by Vite.

Run `npm run build` followed by `npm run preview` to check the production version. Serve the contents of `dist/` under `/minoky/`.

### Summer study

Open [the sun basin](http://localhost:5173/minoky/?basin) to try one crossing in isolation. The regular Summer route and level progress are independent of the study.

Move the striped grip to the far right to draw the steps out of the stack one by one. Set the left grip to the middle stop. The sun is behind the camera when you face the wall. Turn halfway around to see it over the sea and drag it directly. When the shadows meet, tap a step on the wall or the rust disc across the water. Tap the starting bank to return. Both grips lock while Minoky is over the water.

[Plate 13](design/13-the-sun-basin.webp) shows how the light reveals the missing treads. The two stair profiles in [bath.js](src/bath.js) only appear in the shadow map. [basin.js](src/basin.js) projects them onto the wall and tests the join. [tide.js](src/tide.js) casts the animated cat into a separate depth map and combines several scales of moving noise to ripple the water.

[Plate 14](design/14-the-daytime-sky.webp) shows the [painted half dome](src/dome.js) above the Cube approach, Winter, Summer and Basin. The stone arch faces the viewer while the sky turns inside it. Orbit to find the moon and two small planets. The rust sun stays at a fixed bearing in Cube and Winter. In Summer and Basin you can move the sun to change the shadows.

### Spring practice

Spring is the first face of The Cube. Open [The Returning Stream](http://localhost:5173/minoky/?spring) to practise the same scene directly. The red stripe leads back to the theatre. This shortcut leaves saved progress untouched even after you leave Spring. Restart returns to the garden. Choose a level from the menu to resume normal play.

<details>
<summary>How to close the circuit</summary>

Turn **→** once to align the outlet with the source. A small cloud forms above the trough. The first drops land on dry concrete. Pull the raised grip all the way to direct the water onto the wheel. If the shower has already passed, this pull starts another one. Follow a leaf around the island. When the water returns to the source, the cloud dissolves and the wheel speeds up. Pull the second grip to extend the stairs.

Tap the rust disc beneath the tree. The petals fall as Minoky steps onto it. With the water circulating, tap the lever or pull it up to connect the generator and set the Spring seal. Six LEDs light up in sequence, one for each face. If the lever resists, realign the lips and wait for the water to complete a full lap.

Turn away and watch the channel empty from the top down. The wheel coasts to a stop. A pawl keeps the stairs in place. Tap the red stripe to walk back down and leave through the same opening. To retract the steps, return to the bank and restore the flow and alignment.

</details>

### Autumn practice

The Last Leaf is the Autumn face of The Cube. Turn the theatre half a turn from Spring and cross the gangway. The tree keeps its season when you leave. The switch inside the moon sets the Autumn seal even when Spring is disconnected.

Open [the same scene in practice mode](http://localhost:5173/minoky/?fall) to explore the oak without changing saved progress. Spring supplies power by default in practice. Use [the disconnected circuit](http://localhost:5173/minoky/?fall&power=off) to check the brief flicker when the generator is offline.

Touch a cluster of leaves to rustle it. Drag the stone ring around the tree, starting towards the right along the near edge. A tap advances one quarter turn. Reverse the drag to draw the leaves back onto the twigs.

<details>
<summary>How to reach the moon</summary>

Turn the ring three times. Wait for the gust to uncover the stones. Tap a wooden step to climb. The grips sink once Minoky leaves the round pier. At the top of the spiral, turn the camera one quarter turn to the right from the starting view. The two boughs line up and the last leaf floats into the moon.

Watch the moon brighten until you can see the columns through it. Tap the opening to follow Minoky across the threshold. Walk onto the rust disc in the rotunda and raise the lever. Tap the view of the oak to return. In the aligned view, tap the starting pier to retrace the full route. The ring is free again. Tap the rust stripe behind the pier to return to the theatre.

</details>

[Plate 16](design/16-the-last-leaf.webp) shows the ring, the changing canopy and the crossing into the [lunar rotunda](src/rotunda.js). The [portal](src/lunar.js) looks into the other scene through a circular opening. Its camera lines up with the tracking camera before Minoky reaches the threshold. [The oak generator](tools/oak.py) builds the trunk, roots and boughs in Blender. Run `blender -b --factory-startup --python-exit-code 1 --python tools/oak.py` from the project root to rebuild `public/oak.glb`. The exported fork positions feed the twig and leaf geometry in [crown.js](src/crown.js). The theatre and the practice scene share the same oak model.

### Ground practice

The Descent occupies the underside of The Cube. Turn the face with four stepped bars upright and cross the gangway. Open [the same scene in practice mode](http://localhost:5173/minoky/?ground) to start with Spring connected. Use `?ground&power=off` to practise without the generator. Both shortcuts leave saved progress untouched.

Tap below Minoky to descend in stages. Twelve concrete steps lead to a hundred invisible ones. Watch the amber irises and the fading pawprints. Tap above Minoky to turn back in the dark. From the bottom disc, raise the switch. With Spring connected, the room lights up and the invisible flight breaks. Without power, the lamp flickers and the seal stays set. Retrace the invisible steps to the entrance. If you connect Spring later, the room will be lit on your next visit.

<details>
<summary>How to climb out in the light</summary>

In the opening view, take either flight to its first broken landing. For the left flight turn **→**, cross the join, turn **←** at the next gap, then **←** once more at the last gap. Reverse the turns for the right flight. Both routes lead to the glowing doorway at the top. Tap the rust stripe to return to the theatre.

</details>

### Sky practice

Sky is the last face of The Cube. Until all five seals are set, the opening shows only clouds and the gangway stays folded. Open [The Hours of Light in practice mode](http://localhost:5173/minoky/?sky) to start on the pier with all five connections. Practice leaves saved progress untouched.

Drag the near edge of the concrete ring to the right to advance the day, or to the left to rewind. Each long black mark is one stop. A tap moves one stop and reverses direction at dawn or sunset. The tower moves down through the ring as Minoky climbs. Black circles mark safe places to turn the ring. On moving stairs and shadow crossings, the three ribs on each grip sink and turn graphite. Follow the shadow of Minoky’s paws to the next landing.

<details>
<summary>How to reach the Sun Room</summary>

Count the seven stops from **1** at dawn to **7** at sunset.

1. Advance to **6** to raise the tower. Take the first flight to the balcony. The tower stays up when you rewind.
2. Rewind to **2**. Two shadows meet on the wall. Tap the dark treads or the far landing to cross.
3. At **3** climb to the narrow gallery and walk across it. Advance to **6** to unfold the opposite flight and climb to the court.
4. Watch the rain at **5** for a glimpse of the invisible steps. At **4** climb into the circle of light below the oculus.
5. Turn back to **2**. Follow the shadow around the bend and cross the upper ledge.
6. At **7** climb the last shadow. Turn **→** once from the opening view to line up the two landings. Walk to the crown and watch the five cables light up. Tap the sun to enter the hall.
7. The arch ahead leads to The Ascent. To return to the theatre instead, cross the sun again, turn **→** to restore the join and walk back down at **7**, **2**, **4**, **6**, **3**, **2** and **6**. Tap the black stripe beyond the pier.

</details>

[Plate 17](design/17-the-hours-of-light.webp) shows the ring, the shadow crossings and the solar portal.

## GitHub Pages

The [Pages workflow](./.github/workflows/deploy.yml) runs `npm ci` and `npm run build:pages` on Node.js 24. Pull requests targeting `main` run the tests and production build. A push to `main` also publishes the contents of `dist/` to [fxi.io/minoky](https://fxi.io/minoky/). To redeploy, select **Actions → Deploy Minoky to GitHub Pages → Run workflow** on `main`.

Keep **Settings → Pages → Source** set to **GitHub Actions**. The project inherits `fxi.io` from the account site. Leave the project's custom domain empty. Vite reads `PAGES_BASE_PATH` from the workflow and defaults to `/minoky/` locally, including for the model and textures.

## Controls

- Select **Play** to start the first unsolved level. **Levels** lets you revisit completed levels and enter the next one. The menu has four playable levels and six reserved slots.
- Tap a path, a stair tread or a doorway. Minoky follows the connected route and shakes her head if she cannot reach the spot.
- Drag horizontally or press **←** or **→** to orbit. You can turn the camera while Minoky walks. The view locks briefly as she crosses a gap that only lines up from one angle.
- Pinch or scroll to zoom. Press **0** to reset the framing.
- Tap Minoky to pat her. Rest the mouse pointer beside her and she rubs against it. Leave her alone and she sits, washes, calls for attention and eventually naps.
- Hold a finger still for 650 ms or press **Escape** to pause. From there you can mute the sound, resume, restart or return to the main menu. **Continue** restores a paused run while the page stays open. The browser remembers the sound preference and completed levels when local storage is available.
- Navigate menus with **Tab** or the up and down arrows, then press **Enter**. **Escape** goes back or toggles pause.

### Moving the scenery

Operate any visible handle as soon as Minoky stops walking. A grip that would move the ground out from under her sinks into its slot and turns graphite. It clicks back into place once she steps clear. The lift can carry her. A victory switch only works when she reaches its plate.

- **The Ascent** — Pull the metal grip down to unfold the stairs. Push it up to retract them.
- **The Cloister** — Drag the ball on the drum to one of three stops. The beam and the sliding stairs share the same handle.
- **The Taj Mahal** — Drag the ball on the tall mast to raise or lower the mint lift. Minoky can ride on the upper deck or on the underside of its reflection. Line up the middle stop to board or leave. Drag the lantern to aim the ray.
- **The Cube** — Tap the three graphite ribs on a grip for a quarter turn, or drag them in either direction. Bring a stage upright in front of the terrace. When the gangway extends, tap the opening to enter. Each lit dot above a grip records a seal. Sky shows clouds until all five dots are lit.
- **Inside a stage** — Tap the red stripe at the entrance to leave. As Minoky reaches the last slab, the same opening reveals the terrace.
- **Spring** — Align the two ends of the aqueduct. Use one grip to guide the rainwater onto the wheel and the other to extend the staircase. Stand on the rust disc under the tree and raise the lever to power the theatre.
- **Summer** — Move the round grip beside the entrance or turn halfway around and drag the sun. When two shadows join, tap the wall or the next bank. The striped grip extends one flight of stairs while drawing the other back into a stack.
- **Ground** — Tap below Minoky to descend into the dark. Raise the lever on the bottom disc. When the shaft lights up, turn the camera to bring pairs of broken landings together.
- **Winter** — Turn the camera until two rust-red edges meet in a fine white line. Tap beyond the join to cross it. The upper handle unfolds the stairs. The submerged handle turns the wheel. Drag either handle or tap it to move one stop at a time.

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
8. Move the lift to its lowest or highest stop. The ray reaches the oculus and the door opens. Walk through to the foot of the staircase in The Cube.

**The Cube** opens its sixth stage, Sky, once you set the other five seals in any order. Before Spring supplies power, a lamp flickers and fades when you set its switch. Leave it on. The dot above the opening still records the seal.

1. Wait for the camera to settle after leaving the Taj. The views into the stages appear on the faces of the cube. Climb two flights of 15 steps to the terrace. The arch at the foot of the stairs leads back to the Taj.
2. Spring faces the terrace at first. [Close the water circuit](#spring-practice) and climb to the tree. Raise the lever on the island. Once the six LEDs light up, tap the red stripe to return to the terrace.
3. Bring Autumn upright. [Turn the meadow and cross the moon](#autumn-practice) to reach its switch. Return to the theatre and bring Ground upright. [Descend the shaft](#ground-practice), raise the lever on the bottom disc and align the broken stairs to climb back out.
4. Enter Summer and Winter in turn. Follow the routes below to set their seals.
5. Bring Sky upright and enter. [Turn the ring and climb to the Sun Room](#sky-practice). Walk through the far arch to complete The Cube and return to the start of The Ascent.

**Summer — The Solarium**

Count the five sun stops from **right to left** along the entrance rail in the arrival view. The sun starts at 1. Turn halfway around to drag the sun directly, counting from **left to right** in the sky. The striped grip on the far terrace has three stops, counted from **left to right** in the arrival view. Both grips work remotely.

1. Set the sun to **2**. Cross the first shadow to the small island at the foot of the stairs.
2. Move the sun to **4**. Follow the fourteen steps on the long wall, then climb the fixed stairs to the raised pool.
3. Set the sun to **3** and slide the far grip all the way **right**. The far steps slide out one by one. When their shadows meet across the back wall, cross the pool and descend to the next terrace.
4. Set the sun to **5**. Follow the shadow up and around the corner. Keep going on solid ground to the foot of the last flight.
5. Set the sun to **1** and the far grip all the way **left**. The pool steps retract and the roof stairs extend. Walk up to the rust disc and tap the lever to light the bulb.

**Back to the theatre** — Descend the last flight before moving the sun. Retrace the bend at **5**, cross the back wall at **3** with the far grip **right**, descend the long flight at **4** and cross the first shadow at **2**. Tap the red stripe at the entrance.

**Winter — The Palace of Mirrors**

Start from the arrival view. Each arrow means a quarter turn of the camera in the direction shown. Use the arrow keys or drag horizontally for about half a screen.

1. **The wharf** — Turn **← ←** to line up the wharf and the balcony. Cross the white seam onto the fixed gallery. The level stair stops short of the gallery.
2. **The reflection** — Turn **←**. Tap the upper steel knob once to lower the stairs. Follow the gallery around the bend and down through the ice. Slide the submerged knob to the opposite end. The wheel turns until its bridge lies flat. Walk along the underside of the gallery, around the second bend and up the stairs to the court.
3. **The wheel** — Turn **→ →** to see the entire flight. Move the upper knob to the third stop to raise the stairs. Climb to the top landing. Tap the knob once more to fan out eight stone steps. Turn **← ←** to line up the last step with the bridge and cross the wheel.
4. **The vault** — Turn **←** to see the outer curve. Follow it down through the ice to the end of the submerged path. Turn **←** again. Look through the smaller round opening to see the path meet the underside of the cantilever. Tap the rust-coloured disc on the roof. It sinks with a click when Minoky reaches it. Turn **→** and tap the lever or pull it up. The white bulb lights when the seal is set.

**Back to the theatre** — Leave the switch on. Turn **←** and follow the curved wall back to the wheel. Turn **← ←** and cross to the court. Lower the stairs all the way. Retrace the submerged gallery. The wheel can stay level. Turn **→** to align the balcony with the wharf. Cross the white seam and tap the red stripe to leave through the same door.

</details>

## Art direction

[Game design](./specs_game_minoky_draft.md)

Local studies, prompts and in-game captures live in `_ref_design/`. Git ignores that directory.

### Weather inside the domes

Give each season a brief weather event tied to a change in its puzzle. Keep the effect local so the player can see what caused it and what it changed. In Spring, a shower starts the water cycle. When a leaf crosses the join and the rain stops, the player can see that the loop sustains itself.

Ideas for future studies include a gust of snow tracing a newly aligned passage in Winter, a shimmer of heat settling as the shadows meet in Summer and a handful of leaves revealing a change of wind in Autumn. Keep the route readable when the weather clears.

### Spring — The Returning Stream

[Plate 15](design/15-the-returning-stream.webp) shows the [Spring face](#spring-practice). The aqueduct descends around a planted island. Its outlet sits 7.5 metres below the source. [stream.js](src/stream.js) places the two ends along a single viewing ray and tracks each pulse of water from release to drainage. [shower.js](src/shower.js) shapes the cloud and times each drop, splash and ripple to the first impact in the trough. [watercourse.js](src/watercourse.js) draws the falling sheets, spray and drifting leaves. [garden.js](src/garden.js) uses the same curve for the concrete and the current. For a longer route, explore a planted spiral of ramps around the loop.

Spring’s wheel drives the generator. The [breaker](src/toggle.js) holds its position through a camera turn, a dry channel and a trip back to the theatre. Raising it powers every switch left on in Summer, Autumn, Winter and Ground. Lowering it disconnects their lamps and clears only the Spring seal. The [theatre indicators and Sky gangway](src/cube.js) track the five seals independently of lamp brightness.

### Baseline for future levels

The Ascent sets the visual and technical baseline. Use concept images to explore materials, lighting and proportions. Build every layer of the playable world in 3D, either by hand or procedurally.

- Give depth to the foreground, the path, nearby structures and the horizon. Check silhouettes at phone size.
- Connect structures in space. A cable needs two anchors. A walkway suggests a route and needs a purpose. Design and test every impossible connection deliberately.
- Inspect all reachable angles, camera rotations and portal crossings. Changes in perspective or gravity also require checks of local orientation, foot placement and occlusion.
- Reuse meshes and materials. Track download size and device frame rate separately. Reduce distant detail where appropriate. Refresh cached views whenever the camera or scenery changes.

## Implementation

### Worlds and movement

- `src/menu.js` lists the levels in play order. The six stages of The Cube share one entry and one completion flag. The title screen frames Minoky in front of the doorway with a dedicated camera.
- `src/worlds.js` registers paths, controls, camera framing and doorways. `src/navigation.js` splits paths at the chosen stops. `src/motion.js` moves Minoky along connected edges and handles crossings.
- `src/controls.js` checks which moving parts support Minoky and drives grip feedback. `src/taj.js` updates the lift endpoints for both decks. Only the boarding edges disconnect while the lift is away.
- `src/portal.js` renders the destination through each opening. The camera follows Minoky down to the threshold and pulls back in the destination world. The return portal inside a stage opens only as Minoky approaches the exit on her way out.
- `src/level.js` defines the paths and crossing conditions of The Ascent. `src/complex.js` and `src/shafts.js` build the industrial complex and surrounding towers. The renderer caches the tower view while the camera is stationary.
- `src/cloister.js` defines the two arcs that carry Minoky onto and off the wall, the perspective crossing and the three slider stops. `src/concrete.js` supplies the materials and shapes used by `src/sanctuary.js` and `src/aqueducts.js`.
- `src/taj.js` defines the route, the lift and the lantern ray. `src/mausoleum.js` builds the level and clones it into a group scaled by −1 in Y for the reflection. `src/lagoon.js` builds the backdrop. Use `sightline(view)` from `src/level.js` when aligning paths so that the rear camera tilt is taken into account.

### The Cube

- `src/cube.js` defines the staircase, the six stage orientations, the five seals and the exit condition. The cube has 24 orientations. The gangway connects to a stage only when the cube is at rest and the front stage is upright.
- `src/gyro.js` projects each grip into the camera view and maps a drag onto its plane of rotation. `src/rubik.js` builds the terrace, cube, gangway and stage scenery. `src/formwork.js` supplies the board marks and grain shared by Winter and the theatre.
- [sky.js](src/sky.js) defines the landings, stair profiles and sunset join. [tower.js](src/tower.js) moves the storeys past the ring. [daylight.js](src/daylight.js) projects the shadows of the moving architecture and Minoky onto the same walls as the imaginary steps. [clouds.js](src/clouds.js) layers the moving sky behind the tower. [sunroom.js](src/sunroom.js) builds the hall behind the circular portal.
- The Cube caches the arch behind the galleries. Its size stays constant through the climb. In Spring, Summer, Winter and the Basin study, `domeView` frames the scene around the lake or sea. `fitVault` aligns the shell and its reflection on one curved waterline, including during zoom and through the doorway.
- During the crossing from the Taj, `src/portal.js` keeps the faces opaque. Once the camera reaches the overview, `src/motion.js` fades in the stage previews over 0.6 seconds. Starting The Cube from **Levels** shows the previews immediately.
- [Plate 12](design/12-the-solarium.webp) shows the five Summer crossings. [summer.js](src/summer.js) projects the two halves of each hidden stair profile onto concrete and checks their alignment. [solarium.js](src/solarium.js) builds the same profiles in the light pass. Minoky keeps her full pose over the water and casts a live shadow onto the walls.
- [slides.js](src/slides.js) drives the telescoping steps in Spring, Summer, Basin and Sky. Each tread slides horizontally until it picks up the next one. The visible blocks, their reflections and their casting profiles follow the same grip position through a reversal. In Summer, the two flights extend at opposite ends of the same rail.
- `src/tide.js` shades the architecture from a light-space depth map. The water shader combines two crossing swells, fine ripples, a reflection of the architecture and a separate view of the submerged steps. The light map changes with the controls. The water reuses cached views while the camera and stage are still.
- `src/descent.js` switches Ground between a central flight in darkness and two mirrored routes in light. `src/underground.js` reveals the chamber, stamps the pawprints and hides the ends of the slabs only when their edges coincide. Minoky and her contact shadows move along the same sightline at each join.
- `src/winter.js` defines the three perspective joins, the local gravity changes and the independent stair and wheel controls. `src/toggle.js` builds the lever and bulb on the roof. `src/arcade.js` cuts the two openings along the camera’s line of sight. `src/frost.js` builds the palace and mirrors the moving parts across the ice. Where the path follows a reflection, the reflected mesh serves as the walking surface. `src/tread.js` follows the local floor normal through the curved walls and samples the individual treads under each paw, in either direction.

### Minoky and rendering

- `public/minoky.glb` contains the head, ears, whiskers, blinking eyelids and body sections. To rebuild it with Blender 5, run `blender -b --factory-startup --python-exit-code 1 --python tools/minoky.py` from the project root. The game adds the amber eyes and black coat in `src/coat.js`. The fur texture follows coordinates set before the mesh bends.
- `src/body.js` deforms the spine, limbs and tail each frame. The elbows, knees and hocks follow the paw contacts calculated in `src/gait.js`. The shadow under each paw follows its final pose. The cached view through the doorway excludes Minoky and her shadows until a crossing begins.
- In Winter, Minoky's reflection appears only just above the ice and fades before the crossing. The architecture stays mirrored throughout. Across all levels, only the nearest obstructing surface blends over Minoky, reaching 20% opacity at the centre.
- Left alone on level ground, Minoky sits down, washes a paw, looks up to meow and eventually curls up to sleep. `src/mood.js` schedules these behaviours. A mouse pointer resting beside her earns one rub, and a tap on her head or body is a pat.
- With the dev server running, open the [five poses](http://localhost:5173/minoky/tools/studio.html?sheet), [portrait](http://localhost:5173/minoky/tools/studio.html?motion=sit&views=portrait&face&cols=1) or [animated turn](http://localhost:5173/minoky/tools/studio.html?motion=turn&views=front&live). The studio accepts `motion=walk|turn|pivot|idle|sit|groom|beg|sleep|rub`, `views=side,rear,front,portrait,game,away,top` and `cols`. Add `grid` to check contacts.
- At each perspective crossing, `src/gait.js` shifts Minoky along the camera's line of sight. Minoky moves to the nearer path before the nose reaches the edge and moves to the farther path once the tail clears it. If the cat's proportions change, check `noseReach` and `tailReach` against the animated mesh in `tests/gait.test.js`.
- The first player gesture starts the synthesized Web Audio soundscape. Visual cues remain available with sound off.
- Three.js uses WebGPU with a WebGL 2 fallback. The renderer can reduce resolution in steps if the frame rate stays below 29 fps.

## Validation

Run `npm test` for the automated checks on navigation, camera alignment, portals, level solutions, paw placement and idle behaviour. The Cube tests cover rotation, access to the stages, the seals, the Spring water circuit, the Winter mirror, the Summer shadow walks, the Autumn moon, both Ground routes and the return to The Ascent.

For browser tests, install the engines with `npx playwright install chromium webkit`. The runner starts Vite, plays through the game with the touch and keyboard controls and saves screenshots in `.test-results/`.

| Command | Route |
| --- | --- |
| `npm run test:browser` | Play all four levels in Chromium and return to The Ascent. |
| `npm run test:browser -- webkit` | Play the same route in WebKit. |
| `npm run test:browser -- --cloister` | Start in The Cloister and play through the remaining levels. |
| `npm run test:browser -- --taj` | Start in The Taj Mahal and continue through The Cube. |
| `npm run test:browser -- --cube --quick` | Start in The Cube, check the return trip to the Taj, visit all six stages and verify completion. |
| `npm run test:browser -- --cube --spring --quick` | Enter Spring through the theatre, set the seal, return and check it on a second visit. |
| `npm run test:browser -- --cube --autumn --quick` | Walk from the theatre through the moon, set the seal and check the meadow on a second visit. |
| `npm run test:browser -- --cube --ground --quick` | Enter Ground before Spring, return in darkness and check the seal on a second visit. |
| `npm run test:browser -- --cube --winter --quick` | Orbit the palace, cross the ice, set the seal and return through the same opening. |
| `npm run test:browser -- --cube --summer --quick` | Enter Summer, drag the sun, cross the five shadows and return to the theatre. |
| `npm run test:browser -- --basin --quick` | Check all four views, both sun controls, the locks and the return crossing. |
| `npm run test:browser -- --spring --quick` | Practise the water circuit, retry a missed shower and return without recording progress. |
| `npm run test:browser -- --fall --quick` | Turn the stone ring, cross the aligned branches, light the moon and return to the pier. |
| `npm run test:browser -- --ground --quick` | Descend, reveal the well, align the flights and return through the theatre opening. |
| `npm run test:browser -- --ground --no-power --quick` | Check the dark return and the latched seal without the Spring generator. |
| `npm run test:browser -- --sky --quick` | Climb through the seven hours, check the four camera views and both zoom limits, cross the sun and return to the theatre. |
| `npm run test:browser -- webkit --cube --landscape` | Run the Cube route in landscape in WebKit. |

Use `--quick` to speed up animations. Combine `--landscape` with `--cloister`, `--taj`, `--sky` or `--cube` to change the gameplay viewport. An optional browser executable path can follow the engine name.

### Remaining playtests

- Serve `dist/` over HTTPS at the intended path. Measure frame rate during rotations, stair deployment and the crossing on an iPhone and a mid-range Android phone. Aim for at least 30 fps, ideally 60. Check pinch zoom, wake from sleep and silent mode.
- Give three to five people the fullscreen game without instructions or a walkthrough. Observe their first gesture, discovery of rotation, first crossing, discovery of the sliders, sticking points and any interventions. Afterwards, ask them to explain how the bridge connects.
- Record device model, browser, frame rate, any loss of sight of Minoky and moments of hesitation. Use these observations to guide the look and layout of future levels.
- Watch first attempts at The Cube. Check whether players recognise the grips, understand when the gangway extends and find the return stripe. Watch the camera pull back after each crossing and check that the previous world stays out of view. In Winter, check all three alignments in both directions, including stops at the edges. Try reversing both handles mid-stroke and watch the silhouettes meet at the ice line.
- Time first attempts at The Taj Mahal. The target is three to four minutes. Check whether players read the reflection as walkable, find the rear-view seam and connect the lift with the blocked ray. At phone size Minoky is small in this level. Check that the seams remain readable without zooming.
- Time first attempts at The Cloister. Check whether players discover the ball, read the slots in the wall as a staircase and expect Minoky to walk up the wall.

## License

The source code is under the [MIT License](./LICENSE). The game content, meaning Minoky herself, the levels, the art, the textures, the text and the sound, is under [CC BY-NC-SA 4.0](./LICENSE-CONTENT.md). You may share and adapt the game content for noncommercial purposes with credit and under the same license.

## Optional design reviews

Put one or both questions in `.test-results/review.json` in the project root. This file is ignored by Git. Replace the contents before each review.

```json
{
  "claude": "What could make this mechanism hard to read?",
  "agy": "Which puzzle states would you test first?"
}
```

Run `node tools/review.mjs` with no arguments. Only the keys above are accepted. The selected CLIs receive their respective text in plan mode and print replies to the terminal. Keep secrets out of the questions. Each runs in its own temporary folder. Claude has no tools and Gemini Neon uses the agy sandbox. On macOS a sandbox profile also denies writes to the project. The CLIs may still use their own credentials and logs. The prompt file remains local until replaced or removed.
