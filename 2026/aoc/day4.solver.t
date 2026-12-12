use feature ':5.36';
use Test::More;
use File::Temp 'tempfile';

sub solve($in) {    # the solver's answers for $in: {1 => ..., 2 => ...}
    my ($fh, $file) = tempfile(UNLINK => 1);
    print $fh $in; close $fh;
    (my $solver = $0) =~ s/t$/pl/;
    # The alarm kills a looping solver after 5 minutes. It's set inside the solver's process
    # because Windows perl ignores one while it waits for the output.
    my $out = `"$^X" "-MConfig;alarm 300" "$solver" "$file"`;
    die "solver exited with status $?\n" if $?;
    +{ $out =~ /^([12]):[ \t]*(\S*)/mg }
}

is solve("rbr\n")->{1}, 2, 'shortest repeat is rb';
is solve("rbrb\n")->{1}, 2, 'rb repeats exactly';
is solve("rbg\n")->{1}, 3, 'no shorter repeat, whole line';
is solve("r?\n")->{1}, 1, 'wildcard in the rest matches anything';
is solve("rbr\nrr\n")->{1}, 3, 'one answer per line, summed';
is solve("?bb\n")->{1}, 1, 'shortest over every fill of the ?';

done_testing;
