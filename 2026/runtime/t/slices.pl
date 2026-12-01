use feature ':5.36';

# List slices: an empty list slices to nothing, out-of-range indices give undef,
# and in scalar context the slice gives its last element.
@e = ()[0];
say "empty: ", 0 + @e;
@o = (1, 2)[0, 5];
say "count: ", 0 + @o, " second undef: ", defined($o[1]) ? "no" : "yes";
$s = (4, 5, 6)[-1, 0];
say "scalar slice: $s";

# map: the block's list is flattened, $_ is restored afterwards, and in scalar
# context map gives the number of values it produced.
$_ = "keep";
@m = map { ($_, $_ + 10) } 1, 2;
say "map list: ", $m[0], " ", $m[1], " ", $m[2], " ", $m[3], " kept: ", $_;
$c = map { $_ } 4, 5, 6;
say "map count: $c";

$_ = "a b c";
say "word: ", (split)[1];
