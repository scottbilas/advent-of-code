use feature ':5.36';

# next ends one pass of the loop (a C-style step still runs); for $v (...) restores
# the global $v afterwards; [ ... ] makes a reference whose elements chain with [ ];
# && gives back the first false value or the last one.
$s = 0;
for (1 .. 5) { next if $_ eq 2; $s += $_ }
say "next: $s";
$c = 0;
for ($k = 0; $k < 6; $k++) { next if $k eq 3; $c++ }
say "cfor next: $c";
$v = 'outer';
$t = '';
for $v (1, 2) { $t = "$t$v" }
say "loop var: $v $t";
@g = map { [map { $_ eq '#' } split //] } ('#.', '.#');
say "cell: ", $g[1][1] ? 1 : 0, $g[0][1] ? 1 : 0;
say "and: ", (0 && 5), "|", (3 && 5);
