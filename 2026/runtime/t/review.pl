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
