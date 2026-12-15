use feature ':5.36';

# the 8 variants of a delta, in order
sub vars($dx, $dy) {
    ([$dx, $dy], [$dx, -$dy], [-$dx, $dy], [-$dx, -$dy],
        [$dy, $dx], [-$dy, $dx], [$dy, -$dx], [-$dy, -$dx]);
}

# graph: id => {edges => [ids linked to it], used, x, y}, kept in both directions
while (<>) {
    chomp;
    if ($. == 1) {
        @coords = split ' ';
        next;
    }
    ($from, @to) = split /[-,]/;
    push @{$graph{$from}{edges}}, @to;
    push @{$graph{$_}{edges}}, $from for @to;
}

($start) = grep { @{$graph{$_}{edges}} == 2 } keys %graph;

# first row: walk from the start node
@row = ();
$cur = $start;
while (1) {
    $prev = $row[-1];
    push @row, $cur;
    ($next) = grep { $_ ne $prev && @{$graph{$_}{edges}} <= 3 } @{$graph{$cur}{edges}};
    if (@{$graph{$next}{edges}} == 2) {
        push @row, $next;
        last;
    }
    $cur = $next;
}
push @grid, \@row;
@{$graph{$row[$_]}}{qw(used x y)} = (1, $_, 0) for 0 .. $#row;

# remaining rows
$nodes = keys %graph;
$rows = int($nodes / @row);
while (@grid < $rows) {
    $prev = $grid[-1];
    @new = ();
    for $i (0 .. $#$prev) {
        ($next) = grep { !$graph{$_}{used} } @{$graph{$prev->[$i]}{edges}};
        $new[$i] = $next;
        @{$graph{$next}}{qw(used x y)} = (1, $i, scalar @grid);
    }
    push @grid, [@new];
}

say "1: $grid[int(@grid / 2)][int(@row / 2)]";

# last id's read: first variant that agrees with both id 2 and id 3
$t = $coords[4];
$dx = $graph{$t}{x} - $graph{1}{x};
$dy = $graph{$t}{y} - $graph{1}{y};
($x1, $y1) = split /,/, $coords[1];
for $i (0 .. 7) {
    $ok = 1;
    for $id (2, 3) {
        ($ax, $ay) = split /,/, $coords[$id];
        $v = (vars($graph{$id}{x} - $graph{1}{x}, $graph{$id}{y} - $graph{1}{y}))[$i];
        $ok &&= $x1 + $v->[0] == $ax && $y1 + $v->[1] == $ay;
    }
    if ($ok) {
        $v = (vars($dx, $dy))[$i];
        say "2: ", $x1 + $v->[0], ",", $y1 + $v->[1];
        last;
    }
}
