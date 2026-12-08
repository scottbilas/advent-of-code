use feature ':5.36';

$_ = "  a b  ";
s/^\s+|\s+$//g;
say "[$_]";

$_ = "abc";
say s/x*/-/g, " [$_]";

$_ = "k1 k2";
s/(\d)/<$1>/g;
say "[$_]";

$_ = "one";
say "", s/two//, "|$_";

$_ = "a.b";
s/\./!/;
say "[$_]";
