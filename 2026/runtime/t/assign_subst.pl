use feature ':5.36';

($x = "  hi  \n") =~ s/\s+$//;
say "[$x]";
$_ = "keep";
($y = "abc") =~ s/b/B/;
say "[$y][$_]";
($z = "aaa") =~ s/a/b/g;
say $z;
$r = (($q = "foo") =~ s/o/0/r);
say "[$r][$q]";
$n = ($k = "none") =~ s/zz//;
say "[$n][$k]";
