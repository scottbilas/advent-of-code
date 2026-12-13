use feature ':5.36';
use constant LIMIT => 3;
my @q = ([1, 2], [3, 4]);
my ($a, $b) = @{shift @q};
say $a, $b, $#{$q[0]};
say LIMIT + 4;
say LIMIT * LIMIT;
