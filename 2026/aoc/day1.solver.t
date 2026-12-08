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

done_testing;
