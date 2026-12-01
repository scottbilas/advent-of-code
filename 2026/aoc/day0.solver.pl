use feature ':5.36';

# Day 0: dress rehearsal, using 2024 day 1. Two columns of numbers.
# Part 1: sort both, pair them up in order, add up the distances.
# Part 2: each left number times how often it appears on the right.

while (<>) {
    ($l, $r) = split;
    push @l, $l;
    push @r, $r;
    $n{$r}++;
}

@l = sort { $a <=> $b } @l;
@r = sort { $a <=> $b } @r;

$p1 += abs($l[$_] - $r[$_]) for 0 .. $#l;
$p2 += $_ * $n{$_} for @l;

say "1: ", $p1 + 0;
say "2: ", $p2 + 0;
