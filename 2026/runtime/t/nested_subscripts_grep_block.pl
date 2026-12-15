use feature ':5.36';
$g{1}{x} = 5;
$g{1}{y} = $g{1}{x} + 1;
$g{2}{x} = 'b';
say join ',', $g{1}{x}, $g{1}{y}, $g{2}{x};
@l = grep { $_ % 2 && $_ > 1 } 1 .. 9;
say join ' ', @l;
$n = grep { $_ ne 'b' } 'a', 'b', 'c';
say $n;
