use feature ':5.36';
use Test::More;
use File::Temp 'tempfile';
use File::Spec;

# the solver's graph for $in: id => sorted edge list; runs the solver's file as a library
sub graph($in) {
    my ($fh, $file) = tempfile(UNLINK => 1);
    print $fh $in; close $fh;
    (my $solver = $0) =~ s/t$/pl/;
    local @ARGV = ($file);
    local (%graph, @grid, @row, @coords);
    local *STDERR;
    local *STDOUT;
    open STDERR, '>', File::Spec->devnull;
    open STDOUT, '>', File::Spec->devnull;
    do File::Spec->rel2abs($solver);
    +{ map { $_ => [sort { $a <=> $b } @{$graph{$_}{edges}}] }
        grep { @{$graph{$_}{edges}} } keys %graph }
}

my $coords = "coords 0,0 1,1 2,2 9\n";

is_deeply graph($coords . "1-2,3\n2-3\n"),
    { 1 => [2, 3], 2 => [1, 3], 3 => [1, 2] },
    'cycle: every link stored both ways';

is_deeply graph($coords . "1-2,3\n2-3\n3-4\n"),
    { 1 => [2, 3], 2 => [1, 3], 3 => [1, 2, 4], 4 => [3] },
    'node with three links, and a comma list';

done_testing;
