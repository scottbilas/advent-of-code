use feature ':5.36';
use Test::More;
use File::Temp 'tempfile';

sub solve($in) {    # the solver's answers for $in: {1 => ..., 2 => ...}
    my ($fh, $file) = tempfile(UNLINK => 1);
    print $fh $in; close $fh;
    (my $solver = $0) =~ s/t$/pl/;
    my $out = `"$^X" "$solver" "$file"`;
    die "solver exited with status $?\n" if $?;
    +{ $out =~ /^([12]):[ \t]*(\S*)/mg }
}

is solve("")->{1}, 0, 'empty input';
is solve("r")->{1}, 6, 'r again goes to the next r: a full lap';
is solve("rr")->{1}, 12, 'each repeat is a full lap';
is solve("g")->{1}, 3, 'r to g is three steps';
is solve("rv")->{1}, 11, 'r to r is a lap (6), then r to v is five more';
is solve("gr")->{1}, 6, 'g to r is three steps, then g to r is three more';
is solve("gr\n")->{1}, 6, 'trailing newline is trimmed';
is solve("gr  \n")->{1}, 6, 'trailing spaces are trimmed';

is solve("")->{2}, 0, 'part 2: empty input';
is solve("r")->{2}, 6, 'part 2: one r, consumed where we stand';
is solve("rr")->{2}, 12, 'part 2: two r, both counted at once';
is solve("g")->{2}, 3, 'part 2: hop 3 forward to g, which uses up its only g';
is solve("gr")->{2}, 9, 'part 2: r (6), hop 3 forward to g (uses its g), g left 0';
is solve("rv")->{2}, 11, 'part 2: r (6), hop 5 forward to v (uses its v), v left 0';
is solve("gr\n")->{2}, 9, 'part 2: trailing newline is trimmed';

done_testing;
