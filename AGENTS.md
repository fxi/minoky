# Minoky

## Language

- Write all documentation in English.
- Use English for all player-facing text, including menus, credits, level names, accessibility labels and error messages.

## Git commits

- Write each commit message in English on a single line.
- Follow Conventional Commits with a type, an optional scope and a short description, for example `feat(menu): add level selection`.
- Omit the body, trailers and co-author attribution.

## Interactive mechanisms

- **Free**. Let players operate mechanisms remotely from any stable position. Keep drag, reversal, detents and sound in sync. Only victory switches require Minoky to reach their plate.
- **Locked**. Protect every surface a control can retract, tilt, fold or sweep through. Check all linked pieces, including the reflected route, landings and stops between nodes. A locked grip sinks, turns graphite and resists input with a muted sound. Restore it with a click when safe.
- **Carrier**. A rigid platform with safe clearance may move with Minoky aboard. Preserve the local footing, pose, shadows and reflection throughout dragging, snapping and cancellation. Connect to the banks only when docked.
- Share one availability decision between motion, picking and feedback. Keep the existing movement, passage and camera interlocks. Verify both directions, intermediate stops, reversal, and an escape route from every reachable configuration. Make essential puzzle routes physically necessary even when the controls are free.

## Design book

Open [the illustrated index](design/README.md) and inspect the full-size WebP plates before changing a scene.

- Start with 01 for scale and materials. Use 02–04 for The Ascent, The Cloister and The Taj Mahal.
- Read 05 before changing Cube's approach, grips, lintels or portals. Use 06–07 for Winter's massing, ice and stair sequence.
- Check 08 for impossible joins, 09 for local transparency and reflections, 10 for control states and 11 for camera framing. Test the return journey as well as the approach.
- Read 12 for Summer. Check both sun controls, the hidden profiles, the live paw shadows at the bend and the submerged steps. Keep Minoky in full volume.
- Use 13 for the separate Summer study at `?basin`. Match the live paw shadows to the invisible treads and keep both controls locked over the water. In both scenes, slide each tread out of a visible stack. Keep it attached through reversal and avoid pivoting bars or appearing steps.
- Check 14 for the painted half dome. Turn through all four views. Keep the arch fixed behind the galleries during the Cube climb. In Spring, Winter, Summer and Basin, check the rim against its reflection at both zoom limits. Only Summer and Basin have sun controls and a glint.
- Use 15 for Spring in The Cube. The `?spring` shortcut opens the same scene in practice mode. Only feed the source after the lips align and the first drop lands. Check that the cloud clears on a complete circuit and that the sluice can restart a missed shower. See [weather inside the domes](README.md#weather-inside-the-domes) for other seasons. Check the split jet, the drifting leaves and the final wave after breaking the loop. Turn away halfway up the stairs and test the return with the channel dry.
- The disc beneath the tree releases petals. Close the breaker from the disc with water circulating. Check the six LEDs, the red stripe, the theatre pip and a second visit. Keep the breaker latched through camera turns and drainage. Test another seal before Spring. Its lamp should flicker and fade, then shine steadily once connected. Preserve all other seals when disconnecting Spring.
- Use 16 for [The Last Leaf](README.md#autumn-practice) on the Autumn face. Check both the theatre crossing and `?fall` practice mode. Reverse the ring mid-fall. Keep the fixed pier clear, lock the ring off the pier and check the boughs in both directions. Keep the landing under all four paws. Check the live view of the rotunda from the last board and the oak from inside. Follow Minoky through the moon both ways without cutting across the branch join. Test the lamp with and without Spring power.
- When a change affects a pictured technique, update the shot and caption in [tools/book](tools/book/), then regenerate the relevant plates with `npm run design:book -- 08 09` or the full book with `npm run design:book`. Inspect the pointers, thumbnails and code links. Keep the archived comparison in `design/reference/` intact.
