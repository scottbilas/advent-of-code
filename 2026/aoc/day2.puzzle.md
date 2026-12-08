# Day 2: Fulminating Farmland

## Input

- The input is the robot's program, which names, instruction by instruction, the waypoint color to head for next.
- The colors are `r` (red), `o` (orange), `y` (yellow), `g` (green), `b` (blue) and `v` (violet).

## Part 1

- Waypoints come in those six colors, repeating in the order `r`, `o`, `y`, `g`, `b`, `v`.
- The robot begins on a red waypoint.
- For each instruction, the robot moves forward to the first upcoming waypoint of that color.
- From a red waypoint, `o` means a distance of `1` (the waypoint immediately ahead), and `r` means a distance of `6` (up to the following red one).
- Answer: starting on red, how far in total does the program take the robot?

## Part 2

- The program's colors can be reordered, but not changed.
- Reorder them so that, before every move, the robot is given whichever remaining instruction sends it the greatest distance.
- Answer: starting on red, how far in total does the robot travel with the reordered program?
