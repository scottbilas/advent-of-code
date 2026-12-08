use feature ':5.36';

@cycle = split //, 'roygbv';

$_ = <>;
s/\s+$//;
$program = $_;

# part 1: walk the cycle, one step per char
$pos = 0;
$steps = 0;
for (split //, $program) {
    do { $steps++; $pos = ($pos + 1) % @cycle } until $cycle[$pos] eq $_;
}
say "1: ", $steps + 0;

# part 2: count each color, then hop to the farthest color still left
%count = ();
$count{$_}++ for split //, $program;
$at = 0;
$dist = 0;
for (;;) {
    $dist += 6 * (delete $count{$cycle[$at]} // 0);
    last unless %count;
    $back = 1;
    $back++ until exists $count{$cycle[($at - $back) % @cycle]};
    $next = ($at - $back) % @cycle;
    $dist += ($next - $at) % @cycle;
    $count{$cycle[$next]}--;
    $at = $next;
}
say "2: ", $dist + 0;
