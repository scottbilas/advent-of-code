use feature ':5.36';

# the shortest width the line repeats at: each column (chars a width apart) holds one letter,
# ? matches any
sub solve {
    @c = split //, shift;
    W: for $w (1 .. @c) {
        @col = ();
        for (0 .. $#c) {
            next if $c[$_] eq '?';
            next W if defined $col[$_ % $w] and $col[$_ % $w] ne $c[$_];
            $col[$_ % $w] = $c[$_];
        }
        return $w;
    }
}

chomp(@lines = <>);
$sum += solve($_) for @lines;
say "1: $sum";
say "2: ", solve(join '', @lines);
