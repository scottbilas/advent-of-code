use feature ':5.36';
@a = (1, 2, 3);
$r = \@a;
say $#{$r};
say $#$r;
say $#{$r} * 10;
