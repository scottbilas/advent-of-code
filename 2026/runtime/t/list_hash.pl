use feature ':5.36';

# a hash in a list assignment takes every value left; my starts it over each time
for (1, 2) {
    my $round = $_;
    my ($sum, @todo, %seen) = (0, [0, $round]);
    my @keys = keys %seen;
    print join(' ', $sum, 0 + @todo, 0 + @keys), "\n";
    $seen{$round} = 1;
}
my ($first, %h) = (1, 'a', 2, 'b', 3);
print join(' ', $first, $h{a}, $h{b}), "\n";
