use feature ':5.36';

$_ = "  hi  ";
$x = s/^\s+//r;
say "[$x][$_]";
$y = s/zz//r;
say "[$y][$_]";
$z = s/h/H/gr;
say "[$z][$_]";
