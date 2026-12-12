use feature ':5.36';

# the shortest width the line repeats at: each offset's stride holds one char, ? matches any
sub solve($line) {
    my @c = split //, $line;
    W: for $w (1 .. @c) {
        for $o (0 .. $w - 1) {
            %u = map { $_ => 1 } grep { $_ ne '?' } @c[grep { $_ % $w == $o } 0 .. $#c];
            next W if keys %u > 1;
        }
        return $w;
    }
}

chomp(@lines = <>);
$sum += solve($_) for @lines;
say "1: $sum";
say "2: ", solve(join '', @lines);
