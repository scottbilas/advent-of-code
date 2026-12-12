# Day 4: Perilous Pier

## Input

- The input is a list of barcodes, one per line.
- A barcode is a sequence of colors, each one of six: red `r`, orange `o`, yellow `y`, green `g`, blue `b`, violet `v`.
- A color that is unreadable appears as `?`.

## Part 1

- Every barcode has to be reprinted by a printer.
- The printer is given a list of instructions, each one a single color.
- The printer charges per instruction, not by how long the barcode is.
- Once started, it repeats the instruction list over and over until the output reaches the wanted length, cutting off any excess.
- Its memory is wiped after each barcode, so instructions are not shared between barcodes.
- A printed barcode matches the original when every readable color appears at the same position.
- A `?` position can be printed as any color.
- For each barcode, find the fewest instructions that make the printer produce a matching barcode.
- Answer: the sum of those fewest instruction counts over all the barcodes.

## Part 2

- The document is really a single barcode, split across lines by mistake.
- Strip every newline from the input to get that barcode.
- The printer works as in part 1, and the instruction list is the shortest one that makes it produce a barcode matching this one.
- Answer: the fewest instructions needed to reprint that one barcode.
