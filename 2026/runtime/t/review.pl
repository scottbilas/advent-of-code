use feature ':5.36';
use strict;
no strict;
use v5.10;

# Fixes from PR review: named unary with a signed argument, ($x) = list.
say abs -7;
say int -2.5;
$_ = "a b";
($x) = split;
say $x;
$n = (($y) = split);
say "$y $n";

# More review fixes: "$x" is a defined string, array assignment copies, list context
# reaches ?: branches, and a list assignment in list context yields its targets.
say defined("$z") ? "yes" : "no";
@b2 = @a2 = (1, 2); $a2[0] = 9; say @b2;
@c2 = 1 ? (1, 2) : (3, 4); say @c2;
@d2 = (($w) = (1, 2)); say @d2;

# A list assignment's targets are evaluated once: $i++ in a subscript runs one time.
$i = 0; @b3 = (($a3[$i++]) = (7)); say $i, " ", $b3[0];
