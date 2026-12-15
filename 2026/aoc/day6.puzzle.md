# Day 6: Obscured Airfield

## Input

- The input describes a lighting system: a large, square grid of lights.
- Each light is joined by wires to the lights orthogonally adjacent to it, not diagonally.
- Each line holds a light's ID, a `-`, then a comma-separated list of the IDs of other lights it is connected to.
- A line does not tell you if the lights in its list have connections among themselves.
- Connections have no direction, so the order of two connected IDs does not matter.

## Part 1

- Find the light at the exact center of the grid.
- Answer: that light's ID.

## Part 2

- There is equal spacing between any two directly connected lights, and the wires make squares that have a light on each corner.
- The grid's orientation is unknown.
- The correct orientation is set by placing light `1` at Cartesian coordinates `47,30`, light `2` at `29,59` and light `3` at `56,35`.
- The grid is flipped and rotated as needed to put those three lights at those positions.
- Answer: with the grid correctly oriented, the coordinates of light `2026`.
