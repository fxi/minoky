# Minoky — Game design specification

December 19, 2026 · @fxi

## Prototype 0.1 — The Ascent and The Magic Forest

The first playable level sets the [visual and technical baseline](./README.md#baseline-for-future-levels) for future levels. Build every layer, from foreground to horizon, in 3D. Both hand-built and procedurally generated environments must remain coherent through rotation, perspective changes and shifts in gravity. Use illustrations for visual exploration during preproduction.

- The industrial complex at night combines raw concrete, pipes, oxidized iron and orange lights. The distant towers are 3D structures. Stairs and walkways are reserved for playable routes. The [contact sheet](./_ref_design/planche.jpg) preserves the early studies.
- The player climbs a staircase, finds the one angle that joins both halves of the bridge and reaches a plate with five slots. The camera moves closer to the upper pier. Pulling a captive handle down its track unfolds the second staircase step by step. The handle locks while Minoky is on the stairs. Only the lower contact makes the entire flight walkable.
- The Ascent and The Magic Forest share a doorway. From either approach, players see the other part of the world through the opening. The camera follows Minoky across the threshold in a single uninterrupted walk and pulls back to reveal the destination. The stairs, wheel, ferns and water retain their state when Minoky returns.
- In The Magic Forest, a handwheel turns three fern bridges through their growth cycle. Each cup holds one fern still under the weight of Minoky or the water drop. The goal is to water all three cups and reach the loop in the upper branch with all three bridges open.
- The camera snaps to four angles, 90° apart. A steeper rear angle keeps Minoky visible. The navigation graph defines connections, which the game evaluates at rest. The camera can turn during ordinary walks. The view stays fixed while crossing a perspective seam.
- The first gesture starts the ambient sound. Audio cues for alignment, mechanisms and the crossing accompany visible changes. The whole route works in silence.
- The title screen shows Minoky in the complex and offers Play, Levels and Credits. Any completed level can be played again. Finishing The Ascent unlocks direct access to the crossing into the clearing.
- The sound preference and level completion persist locally. A paused run remains available while the page stays open.
- Machines, codes and relative gravity remain open. The WebGL 2 fallback is active. See the [test plan](./README.md#validation) for outstanding checks.

## Original design draft

Sections 1–12 preserve the original ideas and open questions. The prototype summary above takes precedence wherever the design has changed.

## 1. Vision

Minoky is a contemplative puzzle game designed for portrait phones. The player guides a small black cat through impossible architecture.

The player operates mechanisms and sound machines. Minoky, their companion, explores the world these actions open up. The puzzles combine geometry, perspective illusions, visual clues and information hidden in sound.

The mood is gentle and reassuring with a hint of melancholy. Massive geometric forms interlock in a brutalist landscape.

Section 11 collects unresolved questions. Proposals throughout the draft still need validation.

## 2. Project, audience and platform

Minoky is a free, open-source indie game for a niche audience of puzzle enthusiasts.

**Audience**

The difficulty targets adults. The puzzles are demanding and offer no hints. Players can turn to a Reddit community for help when they get stuck.

**Distribution**

The original plan calls for an MIT license and a “Buy me a coffee” donation link in the credits.

**Platform**

Portrait phones come first. The game also runs on desktop. Spiral staircases, the cranks that unfold them and long ascents all take advantage of the vertical screen.

**Scope**

Plan for at least ten scenes. The tenth marks the move into production as described in section 10.

### Six design principles

1. Treat Minoky as a companion. The player changes the world and Minoky responds.
2. Every object responds to touch, however subtly.
3. Communicate through objects in the world. Keep written hints and web controls out of gameplay.
4. Use perspective as a mechanic. A route that appears continuous can become traversable.
5. Make sound part of the puzzles as well as the atmosphere.
6. Let portrait framing determine the axes of the scenery and mechanisms.

## 3. Minoky

Minoky is a small, low-poly black cat. The simple geometry should move naturally and gracefully.

Minoky's presence activates machinery. The player can operate a mechanism when the cat enters its activation zone or comes close enough.

| State | Trigger | Behavior |
| --- | --- | --- |
| Walk | Nearby destination | Calm steps |
| Trot | Distant destination, pending confirmation | Faster gait |
| Jump | Small obstacle on the path | Clears it without stopping |
| Short idle | Brief player inactivity | Grooms |
| Long idle | Extended inactivity | Dozes off |
| Refuses a move | Unreachable destination | Shakes head |
| Refuses a mechanism | Player taps an out-of-reach mechanism | Turns toward the player to signal refusal |
| Looks up | Player manipulates an object | Stops and looks at the player |

The idle thresholds and the distance that triggers a trot still need tuning.

A convincing quadruped is the most demanding animation task. Prototype gait changes, turns, stair climbing and paw placement first.

## 4. Movement, camera and space

### Navigation

The player taps a destination. Minoky walks there if a route exists. A navigation graph represents positions as nodes and passages as edges.

Two platforms that are far apart in 3D can connect when they appear adjacent on screen. This makes graph edges dependent on the camera angle. The design draws on the impossible geometry of Monument Valley. “Illusion of continuity” describes the intended connection. “Forced perspective” usually refers to a trick of scale.

Minoky must clear walls and branches. One proposal is to guarantee this through the layout of the navigation graph so a physics engine is unnecessary.

### Camera and mechanisms

- The camera follows Minoky during movement.
- Zoom is unrestricted.
- The angle changes freely during a drag and snaps to the nearest stop on release. Each scene defines its own number of stops.
- Manipulating an object interrupts the current walk.

Mechanisms also move freely during a gesture and snap into place on release.

One proposal is to evaluate passages only when the camera and mechanisms have settled at a stop. The illusion of continuity would apply only at those positions.

### Relative gravity and boundaries

Some scenes rotate like Escher's architecture. A 90° rotation can turn a wall into a floor. Each walkable face carries its own orientation, allowing the floor to change.

The void defines the boundaries. Leave edges free of drawn barriers and outlines. Structures extending beyond the frame fade into the void to imply continuation.

## 5. Interactions and mechanisms

The player manipulates objects and machines. Minoky's presence determines which controls are available.

| Response | Example | Result of a tap |
| --- | --- | --- |
| Reactive scenery | Foliage, stone, fabric | A subtle visual or sound response with no effect on the puzzle |
| Out-of-reach mechanism | Distant lever | The object twitches and Minoky shakes their head |
| Active mechanism | Lever, crank or machine near Minoky | Full interaction |

Proposed mechanisms include levers, cranks, unfolding stairs, extending stone bridges, a combination lock and an arched portal.

### Text during gameplay

Keep explanations, written hints, forms and web interfaces out of the game world. Represent controls as objects and document each in a short component entry. Two exceptions apply.

- **Puzzle glyphs** can include digits, letters, coordinates, musical notes in letter notation (C, D, E) and a north arrow when they are part of a code or clue.
- **The title screen** brings together start, pause, settings, saves and credits. Hold the game surface or press Escape to pause. During play, all controls are part of the scenery.

Codes vary by scene. They may use numbers, letters, coordinates, a Konami-style gesture sequence or a message embedded in audio. Players remember them without an inventory. The original scene 1 uses a short numeric code.

## 6. Art direction

The original design uses an isometric view, brutalist structures, matte materials and a distinct palette for each scene.

- Use crisp, low-poly 3D geometry. Textures give surfaces their character. Avoid pixel-art effects.
- Build massive volumes with restrained detail, no outlines and no borders. Nest mechanisms inside one another.
- Use matte surfaces such as fabric, paper and stone. Avoid glossy plastic finishes.
- Shape and diffuse the lighting. Avoid unfiltered direct light.

The original palettes draw on natural colors. Night scenes use blue tones and forest scenes use greens and browns.

In the first proposal, layers of scenery create parallax like theatrical flats in a seemingly endless space. In an isometric view, distant layers scroll more slowly than nearby ones as the camera moves. Gradients imply continuation. A deep pillar fades into the void.

The Game of Thrones opening sequence illustrates how gears can drive the unfolding of architecture. This reference concerns the movement of the mechanisms.

## 7. Audio

The music is atmospheric, gentle and melancholic. Use minor chords, pads and possibly a drone.

Each reactive object has an associated sound. Mechanisms make a recognizable deployment sound that confirms the action without text.

Some clues hide in the audio signal. Players reveal them by changing speed, reversing playback or examining a spectrogram. Hiding information in sound is audio steganography. The encryption and decryption idea from the pitch still needs a dedicated puzzle.

Mobile browsers require a player gesture to start audio. Incorporate that gesture into the scene. Many players keep sound off, so the proposal is to make every audio puzzle solvable visually as well. The code visible in the spectrogram already meets this goal.

## 8. Machines

The reel-to-reel tape recorder is the first machine to have a complete component entry. Use it as a model for later machines.

### Reel-to-reel tape recorder

Players listen to and analyze a recording for hidden clues. The machine resembles a simplified 1980s reel-to-reel deck with pictograms on every control.

| Control | Effect |
| --- | --- |
| Play | Starts the tape |
| Pause | Suspends playback |
| Reverse | Plays the tape backwards |
| Speed dial | Slows down or speeds up playback |
| Loop | Repeats the tape or a selected passage |
| Record | If enabled, captures up to 30 seconds of the game soundtrack. Never access the player's microphone. |
| Spectrogram | Displays the sound as an image with time and frequency axes |

A pattern might become legible only at low speed, in reverse or on the spectrogram.

Decide the speed range and whether pitch follows playback speed as it does on a real tape. Determine whether the illuminated panel in scene 1 is the spectrogram display or a separate object. The additional tools mentioned in the notes still need a list.

### Component template

Describe each interactive asset in six lines covering name, purpose, appearance, controls, out-of-reach response and associated sounds.

## 9. Levels

The first level has a complete proposed sequence. The second has an environment and an arrival point.

### Level 1 — The Ascent

The original concept takes place in a strange, dark architectural landscape at night, in shades of blue. The level introduces movement, viewpoint changes, levers, audio playback and code entry.

1. Guide Minoky onto the first platforms and up the stairs.
2. Change the viewpoint to connect apparently separate platforms so Minoky can cross.
3. Operate levers to unfold stairs and extend stone bridges.
4. Reach a tape recorder containing a prerecorded sound.
5. Start playback and adjust the controls. The number 834 appears only in the spectrogram.
6. Remember the code.
7. Continue climbing to a lever with a combination lock.
8. Enter 834 to unlock the lever.
9. Pull the lever to reveal an archway. The portal shows level 2 with parallax as the camera moves.
10. Follow Minoky through the portal in one continuous camera move to a platform in level 2.

The code entry device, response to a wrong code and exact speed or direction that reveals 834 remain open.

### Level 2 — The Magic Forest

The approach from the industrial doorway, the two shelf mushrooms, the central leaf and the high branch form a single continuous tree. The same pointing rule applies throughout both scenes. Tap a place along the path and Minoky walks all the way there if a connected route exists. A shake of the head signals an unreachable point.

The wheel follows the player's circular hand motion. The hub also accepts horizontal drags. A release settles the shaft into the nearest quarter turn. The middle fern winds in the opposite direction. Minoky's weight or the drop decouples the corresponding fern at each flower cup. The wheel cannot turn with Minoky or the drop on a moving span. Tap the drop to collect it and tap it again to leave it at Minoky's feet.

Each watered cup opens a flower on the high loop. Reaching the loop with all three flowers and all bridges open brings the branch into bloom. Fireflies shelter on an optional side branch. Minoky can continue exploring after flowering or walk back through the doorway. Target eight to fifteen minutes for a first attempt, subject to playtesting.

## 10. Technology, pipeline and workflow

The initial proposal targets a browser game built with Three.js and WebGPU, assets from Blender and hosting on GitHub Pages.

| Area | Original choice |
| --- | --- |
| Rendering | Three.js with WebGPU only to maintain a single rendering path |
| Camera | Isometric projection with a proposed orthographic camera |
| Assets | Blender with proposed glTF or GLB export. Testing assets in isolation is optional and helps organize the project. |
| Audio | Web Audio API proposed for playback, speed control and the spectrogram |
| Tooling | Vite with the base path `/minoky` |
| Deployment | GitHub Pages with automatic publication through CI |
| License | MIT |

The original workflow calls for limited up-front testing and a move to production at scene 10.

### Browser support in the original notes

The notes cite [web.dev's WebGPU coverage report](https://web.dev/blog/webgpu-supported-major-browsers) for Chrome, Edge, Chrome on Android 12 and later, Safari 26 on iOS and macOS 26, and Firefox on Windows and recent Macs. Firefox for Android was still in development in late 2025. A WebGPU-only build would exclude older phones.

The notes also describe the [automatic Three.js WebGL 2 fallback](https://discourse.threejs.org/t/r3f-webgpu-webgl2-fallback-tree-shaking/87188) and its [potential performance cost](https://discourse.threejs.org/t/webgpurenderer-forcewebgl-true-vs-webglrenderer/87805). They leave open whether to allow the experimental fallback without guarantees or block it. See the prototype summary for the current choice.

### Technical considerations

- Recompute the available passages at each camera stop by comparing projected screen positions.
- Standard browser audio tools may handle reverse playback inconsistently. Prepare a reversed copy of the tape.
- The portal renders two scenes at once. Include both in the mobile rendering budget.
- The original parallax proposal uses background layers separate from the isometric scene.
- The draft leaves performance targets and minimum device specifications open.

## 11. Open questions from the original draft

The first four of these twelve questions affect the original version of scene 1.

### Scene 1

- [ ] Should code entry use thumbwheels, keys or a dial?
- [ ] What happens when the player enters a wrong code?
- [ ] Does speed, direction or both reveal 834?
- [ ] Is the illuminated panel the spectrogram screen or a separate object?

### Game rules

- [ ] Which touch gestures and in-world object should accept a Konami-style code?
- [ ] How should the recorder figure in a puzzle? One idea is to capture a sound from the scene for later analysis.
- [ ] How large is Minoky's activation zone? How long are the idle thresholds, and what distance triggers a trot?
- [ ] Which progress should persist, including the scene reached and the state of mechanisms?

### Project

- [ ] Should models, textures and music share the MIT license proposed for code or use a Creative Commons license?
- [ ] Should devices without WebGPU use the Three.js fallback or display a message that the game cannot run? The latter requires text.
- [ ] Should the title screen live in the 3D scene or use HTML? The notes exclude HTML controls during gameplay.
- [ ] What are the target playtime and final scene count beyond the first ten?

## 12. References and glossary

### References

| Reference | Relevant features | Status |
| --- | --- | --- |
| Game of Thrones opening credits | Mechanically unfolding architecture and a flying camera. Avoid shiny brass and varnished wood to preserve matte surfaces. | Cited in the notes |
| Monument Valley | Impossible isometric geometry, portrait format and minimal text | Proposed reference with a strong resemblance to address |
| Fez | Quarter turns that alter the available routes | Proposed |
| M. C. Escher | Impossible staircases and architecture | Proposed |

### Glossary

| Term in the notes | Preferred term | Meaning |
| --- | --- | --- |
| Forced perspective | Impossible geometry, illusion of continuity | Separated elements appear to meet at a particular angle, creating a playable connection |
| Continuous graph | Navigation graph | Positions and passages Minoky can use |
| Isometric | Isometric projection with an orthographic camera | A view without vanishing points or apparent shrinkage with distance |
| Parallax effect | Parallax | Distant layers appear to move more slowly than nearby layers |
| Encryption, decryption | Encryption, decryption | Making a message unreadable without a key and recovering it with the key |
| Clue hidden in sound | Audio steganography | Concealing information in a signal without encrypting it |
| Spectro | Spectrogram | An image of sound with time on the horizontal axis and frequency on the vertical axis |
| Reel-to-reel | Reel-to-reel tape recorder | A magnetic tape player and recorder |
| Intertwined | Nested | Mechanisms fitted inside one another |
| Drone | Drone | A continuous sustained note or pad under the music |
| Diegetic | Diegetic | Belonging to the game world itself |
