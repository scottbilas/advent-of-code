use feature ':5.36';
use List::Util 'min';
chomp(@rows = <>);

# is there a hash at row $r, column $c? a negative column would wrap in substr, so guard it
sub is_hash($r, $c) {
    $c >= 0 && substr($rows[$r] // '', $c, 1) eq '#'
}

for $r (0 .. $#rows) {
    for $c (0 .. length($rows[$r]) - 1) {
        next unless is_hash($r, $c);
        for $o (1 .. min(length($rows[$r]) - 1 - $c, $#rows - $r)) {
            $squares++
              if is_hash($r, $c + $o) && is_hash($r + $o, $c) && is_hash($r + $o, $c + $o);
            for $z (0 .. min($c, $#rows - $r - $o)) {
                $squares2++
                  if is_hash($r + $z, $c + $o)
                  && is_hash($r + $o, $c - $z)
                  && is_hash($r + $o + $z, $c + $o - $z);
            }
        }
    }
}
say "1: ", $squares + 0;
say "2: ", $squares2 + 0;
