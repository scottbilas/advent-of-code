use feature ':5.36';
use constant MAX_OPS => 3;

# one bracketed token, e.g. [*11] -> ['*', 11, undef]
sub parse_op {
    my $t = shift;
    $t =~ s/^\[|\]$//g;
    $t =~ m{(?<op>oct|bksp|[*/])?(?<a>\d*)((?<op>->)(?<b>\d+))?};
    [$+{op} // '', $+{a}, $+{b}]
}

sub step {
    my ($v, $k, @a) = @_;
    return int($v . $a[0]) if $k eq '';
    return int($v * $a[0]) if $k eq '*';
    return int($v / $a[0]) if $k eq '/';
    if ($k eq '->') {
        (my $s = $v) =~ s/\Q$a[0]\E/$a[1]/g;
        return int($s);
    }
    return sprintf '%o', $v if $k eq 'oct';
    chop $v;
    int $v
}

# breadth-first from 0 over the ops; a value is visited once; stop($depth, $value) true skips it
sub fill {
    my ($ops, $stop) = @_;
    my %seen = (0 => 1);
    my @todo = ([0, 0]);
    while (@todo) {
        my ($v, $d) = @{shift @todo};
        for (@$ops) {
            my $n = step($v, @$_);
            next if $seen{$n} || $stop->($d + 1, $n);
            $seen{$n} = 1;
            push @todo, [$n, $d + 1];
        }
    }
    my $sum = 0;
    $sum += $_ for keys %seen;
    $sum
}

unless (caller) {
    my @ops = map parse_op($_), split ' ', <>;
    print "1: ", fill(\@ops, sub { $_[0] > MAX_OPS }), "\n";
    print "2: ", fill(\@ops, sub { $_[1] > 9999 }), "\n";
}
