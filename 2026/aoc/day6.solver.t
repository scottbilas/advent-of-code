use feature ':5.36';
use Test::More;
use File::Temp 'tempfile';
use File::Spec;

# the solver's @graph for $in, each entry sorted; runs the solver's file as a library
sub graph($in) {
    my ($fh, $file) = tempfile(UNLINK => 1);
    print $fh $in; close $fh;
    (my $solver = $0) =~ s/t$/pl/;
    local @ARGV = ($file);
    local @graph;
    local *STDERR;
    open STDERR, '>', File::Spec->devnull;
    do File::Spec->rel2abs($solver);
    [ map { [sort { $a <=> $b } @{$_ // []}] } @graph ]
}

is_deeply graph("1-2,3\n2-3\n"),
    [[], [2, 3], [1, 3], [1, 2]],
    'cycle: every link stored both ways';

is_deeply graph("1-2,3\n2-3\n3-4\n"),
    [[], [2, 3], [1, 3], [1, 2, 4], [3]],
    'node with three links, and a comma list';

done_testing;
