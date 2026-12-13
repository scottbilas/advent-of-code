use feature ':5.36';

# one bracketed token, e.g. [*11] -> ['*', 11, undef]
sub parse_op ($t) {
    $t =~ s/^\[|\]$//g;
    $t =~ m{(?<op>oct|bksp|[*/])?(?<a>\d*)((?<op>->)(?<b>\d+))?};
    [$+{op} // '', $+{a}, $+{b}]
}

sub step ($v, $k, $x, $y) {
    return "$v$x" if $k eq '';
    return $v * $x if $k eq '*';
    return $v / $x if $k eq '/';
    return $v =~ s/\Q$x\E/$y/gr if $k eq '->';
    return sprintf '%o', $v if $k eq 'oct';
    $v =~ s/.\z//r
}

# breadth-first from 0 over the ops; a value is visited once; stop($depth, $value) true skips it
sub solve ($ops, $stop) {
    my ($sum, @todo, %seen) = (0, [0, 0]);
    while (@todo) {
        my ($v, $d) = @{shift @todo};
        for (@$ops) {
            my $n = int step($v, @$_);
            next if $seen{$n} || $stop->($d + 1, $n);
            $seen{$n} = 1;
            $sum += $n;
            push @todo, [$n, $d + 1];
        }
    }
    $sum
}

unless (caller) {
    my @ops = map parse_op($_), split ' ', <>;
    print "1: ", solve(\@ops, sub { $_[0] > 3 }), "\n";
    print "2: ", solve(\@ops, sub { $_[1] > 9999 }), "\n";
}
