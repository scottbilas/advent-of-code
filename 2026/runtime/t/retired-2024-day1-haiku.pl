use feature ':5.36';

# 2024 day 1, the Haiku-written day 0. Kept for chomp, map, list slices and hashes.

chomp(@lines = <>);
@left = sort { $a <=> $b } map { (split)[0] } @lines;
@right = sort { $a <=> $b } map { (split)[1] } @lines;

$sum += abs $left[$_] - $right[$_] for 0 .. $#left;
say "1: $sum";

$count{$_}++ for @right;
$score += $_ * $count{$_} for @left;
say "2: $score";
