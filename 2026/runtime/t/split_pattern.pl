use feature ':5.36';

# split with a pattern: an empty match splits between characters, captures are kept,
# a leading empty field stays, trailing empty fields go, and in scalar context it counts.
@c = split //, "abc";
$last = $c[-1];
say "chars: ", 0 + @c, " last: ", $last;
@f = split /,/, "a,,b,,";
$third = $f[2];
say "fields: ", 0 + @f, " third: ", $third;
@l = split /,/, ",a";
say "leading: ", 0 + @l, " first empty: ", $l[0] eq "" ? "yes" : "no";
@k = split /(-)/, "1-2";
$middle = $k[1];
say "captures: ", 0 + @k, " middle: ", $middle;
$n = split /,/, "x,y,z";
say "scalar: $n";
@e = split //, "";
say "empty: ", 0 + @e;
