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

# key 2 seen 3 times, key 5 twice, key 7 once -> 2 * 5 * 7
is solve("2\n2\n2\n5\n5\n7\n")->{1}, 70, 'keys of top three counts multiplied';

# counts: 1 x3, 2 x2, 3 x1, 4 x4
# part 1, biggest counts first: 4, 1, 2 -> 8
# part 2, smallest counts first: 3, 2, 1 -> 6
my $four = solve("1\n1\n1\n2\n2\n3\n4\n4\n4\n4\n");
is $four->{1}, 8, 'part 1 with four keys';
is $four->{2}, 6, 'part 2 takes the smallest counts';

# only one key: just that key
is solve("4\n4\n4")->{1}, 4, 'one key, no trailing newline';
is solve("4\n4\n4")->{2}, 4, 'one key, part 2';

# keys 1 (twice) and 2 (once) -> 1 * 2
is solve("1\n1\n2\n")->{1}, 2, 'fewer than three keys';

# surrounding whitespace is trimmed, so these are the same key 3
is solve("  3 \n3\t\n")->{1}, 3, 'whitespace trimmed before counting';

# no lines: no keys, product of nothing is 1
is solve("")->{1}, 1, 'empty input';
is solve("")->{2}, 1, 'empty input, part 2';

done_testing;
