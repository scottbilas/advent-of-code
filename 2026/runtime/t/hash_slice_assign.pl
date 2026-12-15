use feature ':5.36';

@{$g{a}{b}}{qw(x y z)} = (1, 2);
say defined $g{a}{b}{z} ? "defined" : "undef";
say "$g{a}{b}{x} $g{a}{b}{y}";

push @{$h{k}{edges}}, 3, 4;
say scalar @{$h{k}{edges}};

@row = (7);
say defined $row[-2] ? "defined" : "undef";
say scalar @row;

@grid = ([1, 2], [3, 4]);
say "mid $grid[@grid / 2][@row / 2]";
say 5 & 4, " ", 3 & 4;
