use feature ':5.36';

# grep EXPR, LIST: list context gives the matches, scalar context their count; $_ is restored after.
$_ = 'outer';
@a = (1, $unset, 0, 4);
$n = grep defined, @a;
say "count ", $n;
@d = grep defined, @a;
say "third ", $d[2];
say "underscore ", $_;
