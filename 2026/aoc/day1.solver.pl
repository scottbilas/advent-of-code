use feature ':5.36';

chomp(@keys = <>);
$count{$_}++ for @keys;

sub product_of($dir) {
    $p = 1;
    $p *= $_
        for (sort { $dir * ($count{$a} <=> $count{$b}) } keys %count)[0..2];
    $p
}

say "1: ", product_of(-1);
say "2: ", product_of(1);
