use feature ':5.36';

# Count each trimmed line, then multiply the keys of the three smallest or biggest counts.
while (<>) {
    s/^\s+|\s+$//g;
    $count{$_}++;
}

sub product_of($keys) {
    $p = 1;
    $p *= $_ + 0 for grep defined, (@$keys)[0 .. 2];
    $p + 0
}

my @most  = sort { $count{$b} <=> $count{$a} } keys %count;
my @least = sort { $count{$a} <=> $count{$b} } keys %count;
say "1: ", product_of(\@most);
say "2: ", product_of(\@least);
