use feature ':5.36';

# links of an id
sub edges($id) { @{$graph{$id}{edges}} }

# read the lines, first line is the coords; link each pair both ways
chomp(@lines = <>);
@coords = split ' ', shift @lines;
for (@lines) {
    ($from, @to) = split /[-,]/;
    push @{$graph{$from}{edges}}, @to;
    push @{$graph{$_}{edges}}, $from for @to;
}

# first row: walk from a two-link node until the next two-link node
@row = (grep { edges($_) == 2 } keys %graph)[0];
do {
    ($next) = grep { $_ ne $row[-2] && edges($_) <= 3 } edges($row[-1]);
    push @row, $next;
} until edges($next) == 2;
@{$graph{$row[$_]}}{qw(x y)} = ($_, 0) for 0 .. $#row;
@grid = (\@row);

# remaining rows: each node takes the first unplaced link of the node above it
push @grid, [map {
    ($next) = grep { !defined $graph{$_}{x} } edges($grid[-1][$_]);
    @{$graph{$next}}{qw(x y)} = ($_, scalar @grid);
    $next
} 0 .. $#{$grid[-1]}] for 2 .. keys(%graph) / @row;

# part 1: the centre of the grid
say "1: $grid[@grid / 2][@row / 2]";

# part 2: id's read if variant $i of its grid delta from id 1 is right
sub read_of($id, $i) {
    ($dx, $dy) = map { $graph{$id}{$_} - $graph{1}{$_} } qw(x y);
    ($p, $q) = $i & 4 ? ($dy, $dx) : ($dx, $dy);
    $p = -$p if $i & ($i & 4 ? 1 : 2);
    $q = -$q if $i & ($i & 4 ? 2 : 1);
    join ',', $x1 + $p, $y1 + $q;
}

# part 2: first variant that agrees with ids 2 and 3, applied to the last id
($x1, $y1) = split /,/, $coords[1];
($i) = grep { read_of(2, $_) eq $coords[2] && read_of(3, $_) eq $coords[3] } 0 .. 7;
say "2: ", read_of($coords[4], $i);
