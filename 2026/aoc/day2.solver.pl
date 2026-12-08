use feature ':5.36';

@cycle = split //, 'roygbv';

chomp(@lines = <>);
$program = $lines[0];

# part 1: walk the cycle, one step per char
for (split //, $program) {
    do { $steps++; $pos = ($pos + 1) % @cycle } until $cycle[$pos] eq $_;
}
say "1: ", $steps;

# part 2: count each color, then hop to the farthest color still left
$count{$_}++ for split //, $program;
while (%count) {
    $back = 0;
    $back++ until exists $count{$cycle[($at - $back) % @cycle]};
    ($at, $dist) = (($at - $back) % @cycle, $dist - $back);
    $dist += @cycle * delete $count{$cycle[$at]};
}
say "2: ", $dist;
