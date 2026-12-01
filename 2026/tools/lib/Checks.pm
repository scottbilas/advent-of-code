package Checks;
# Shared helpers for tools/check and tools/test.
use feature ':5.36';
use File::Basename qw(dirname);
use File::Temp qw(tempfile);
use Cwd qw(abs_path);

our $ROOT    = abs_path(dirname(__FILE__) . '/../..');      # 2026/
our $PRIVATE = "$ENV{HOME}/.aoc-private/2026";

# Find a day's checks: private (in progress) wins over promoted.
sub path_for ($day) {
    for ("$PRIVATE/day$day.checks", "$ROOT/tests/day$day.checks") {
        return $_ if -f;
    }
    return;
}

# Parse a checks file into a list of { name, input, p1, p2 }.
# The block named "input" reads aoc/dayN.input.txt.
sub parse ($file, $day) {
    open my $fh, '<', $file or die "$file: $!\n";
    my (@blocks, $cur);
    while (<$fh>) {
        chomp;
        if (/^==\s*(\S+)/) {
            push @blocks, $cur = { name => $1, lines => [] };
        }
        elsif (/^--\s*(p[12])\s+(\S+)/) {
            die "$file:$.: answer outside a block\n" unless $cur;
            $cur->{$1} = $2;
        }
        elsif ($cur) {          # input lines are verbatim: AoC grids are full of '#'
            push @{ $cur->{lines} }, $_;
        }
    }
    for my $b (@blocks) {
        my @l = @{ delete $b->{lines} };
        pop @l while @l && $l[-1] =~ /^\s*$/;   # trailing blank lines separate blocks
        if ($b->{name} eq 'input') {
            $b->{file} = "$ROOT/aoc/day$day.input.txt";
        }
        else {
            $b->{input} = join '', map "$_\n", @l;
        }
    }
    return @blocks;
}

# Input file for a block (temp file for inline samples).
sub input_file ($b) {
    return $b->{file} if $b->{file};
    my ($fh, $name) = tempfile(UNLINK => 1);
    print $fh $b->{input};
    close $fh;
    return $name;
}

# Run a solver; returns (stdout, { 1 => ans, 2 => ans }, ms, exit status).
sub run (@cmd) {
    require Time::HiRes;
    my $t = Time::HiRes::time();
    open my $p, '-|', @cmd or die "$cmd[0]: $!\n";
    local $/;
    my $out = <$p> // '';
    close $p;
    my $exit = $? >> 8;
    my $ms = int((Time::HiRes::time() - $t) * 1000);
    my %ans = $out =~ /^([12]):\s*(.*?)\s*$/mg;
    return ($out, \%ans, $ms, $exit);
}

sub native ($day, $in) { run('perl', "$ROOT/aoc/day$day.solver.pl", $in) }
sub js     ($day, $in) { run('node', "$ROOT/runtime/cli.js", "$ROOT/aoc/day$day.solver.pl", $in) }

1;
