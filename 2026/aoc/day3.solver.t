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
is solve("##\n##\n")->{1}, 1, 'single 2x2 square';
is solve("##\n##")->{1}, 1, 'no trailing newline';
is solve("...\n...\n")->{1}, 0, 'no hashes';
is solve("#.#\n###\n#.#\n")->{1}, 1, 'hashes with gaps, no trailing dots past the last #';

done_testing;
