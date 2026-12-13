# Day 5: Rhythmic Factory

## Input

- The input lists which operations a certain calculator has.
- The calculator has a screen that can show digits, and at the start it reads `0`.
- An operation can be any of the kinds below, where `A` and `B` stand for numbers.
- `[A]` adds `A` to the end of the value on screen, except that a value of `0` is swapped for `A`.
- `[*A]` makes the screen show its old value times `A`.
- `[/A]` makes the screen show the quotient of its old value over `A`, taken down to a whole number.
- `[A->B]` changes every occurrence of `A` in the value on screen to `B`.
- `[oct]` changes the value on screen to the digits of that value written in octal.
- `[bksp]` deletes the last digit on the right of the value on screen, and a value with just one digit turns into `0`.

## Part 1

- Begin with the screen at `0` and apply no more than three operations.
- Find all the numbers that can be reached this way.
- Answer: what is the total of all those reachable numbers, with each distinct one added a single time?

## Part 2

- There is now no cap on how many operations are applied.
- The screen has room for four digits at most.
- An operation whose result has more than four digits has no effect when applied.
- Answer: what is the total of all the distinct numbers reachable with any number of operations?
