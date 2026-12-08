use feature ':5.36';

# last leaves only the innermost loop; do BLOCK runs once before its test;
# delete hands back the removed value, exists tells if a key is there, and %h in
# scalar context counts its keys.
$i = 0;
for (1 .. 5) { $i += $_; last if $_ eq 3 }
say "sum: $i";
$n = 0;
for (1, 2) { for (5, 6, 7) { last if $_ eq 6; $n++ } }
say "inner: $n";
$j = 0;
while (1) { $j++; last if $j eq 4 }
say "while: $j";
$d = 0;
do { $d++ } until $d eq 3;
say "do until: $d";
$u = 0;
$u++ until $u eq 5;
say "modifier until: $u";
%h = ("a", 1, "b", 2, "c", 3);
say "keys: ", 0 + %h;
$gone = delete $h{b};
say "deleted: $gone left: ", 0 + %h;
say "exists a: ", exists $h{a} ? "yes" : "no";
say "exists b: ", exists $h{b} ? "yes" : "no";
say "default: ", delete($h{zz}) // "none";
