use feature ':5.36';

chomp(@l = <>);
print "[$_]" for @l;
print "\n";

$n = chomp(@m = ("x\n", "y", "z\n"));
say $n;
print "[$_]" for @m;
print "\n";
