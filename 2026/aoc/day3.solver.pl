use feature ':5.36';
use List::Util 'min';
chomp(@lines = <>);
@grid = map { [map { $_ eq '#' } split //] } @lines;

# is there a hash at row $r, column $c? a negative column would wrap, so guard it
sub is_hash($r, $c) {
    $c >= 0 && $grid[$r][$c]
}

# count the squares; part 1 only has z = 0, part 2 lets z run on to the edge
sub count_squares($part2) {
    $squares = 0;
    for $r (0 .. $#grid) {
        for $c (0 .. $#{$grid[$r]}) {
            next unless is_hash($r, $c);
            for $o (1 .. min($#{$grid[$r]} - $c, $#grid - $r)) {
                for $z (0 .. ($part2 ? min($c, $#grid - $r - $o) : 0)) {
                    $squares +=
                         is_hash($r + $z, $c + $o)
                      && is_hash($r + $o, $c - $z)
                      && is_hash($r + $o + $z, $c + $o - $z);
                }
            }
        }
    }
    $squares
}

say "1: ", count_squares(0);
say "2: ", count_squares(1);
