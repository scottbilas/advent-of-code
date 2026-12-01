use feature ':5.36';

# 2025 day 1 (the first day 0). Kept as a regression script for regexes and Perl's %. A 0..99 dial starts at 50.
# Part 1: turns that end on 0. Part 2: clicks that land on 0, mid-turn ones too.

$d = $e = 50;
while (<>) {
    /(.)(\d+)/;
    $n = $2 * ($1 cmp 'M');          # L => -1, R => +1

    $p1++ unless $d = ($d + $n) % 100;

    $e = -$e % 100 if $n < 0;        # mirror, so every turn is to the right
    $p2 += int(($e += abs $n) / 100);
    $e %= 100;
    $e = -$e % 100 if $n < 0;        # and back
}

say "1: ", $p1 + 0;
say "2: ", $p2 + 0;
