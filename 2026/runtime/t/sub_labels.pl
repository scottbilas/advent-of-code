use feature ':5.36';

sub first { shift }
sub pair { $a = shift; $b = shift; "$a-$b" }
sub find { for $i (1 .. 5) { for (1 .. 3) { return $i if $i * $_ eq 6 } } return -1 }
sub list { return (1, 2, 3) }
sub empty { return }

say first('x', 'y');
say pair(1, 2);
say find();
@l = list();
say $l[2];
say defined(empty()) ? 'def' : 'undef';

O: for $i (1 .. 3) {
    for $j (1 .. 3) {
        next O if $j eq 2;
        last O if $i eq 3;
        say "$i$j";
    }
}
say $_ for 1 .. 2;
say join('-', 'a', 'b', 'c');
say 'ne' if 'a' ne 'b';
say 'and' if 1 and 'x';
