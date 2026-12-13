use feature ':5.36';
use List::Util 'sum0';

my $f = sub { $_[0] * 2 };
say $f->(21);
my $s = "abz";
say $s =~ s/.\z//r;
say $s =~ s/z\z//r;
my $x = 'a.c';
my $t = 'abc';
say $t =~ /^\Q$x\E$/ ? 'yes' : 'no';
$t = 'a.c';
say $t =~ /^\Q$x\E$/ ? 'yes' : 'no';
$t = 'b7';
$t =~ m{(?<op>a)?(?<n>\d)?((?<op>b)(?<k>\d))?};
say $+{op}, '|', $+{k};
say sprintf '%o %d %s %%', 64, 7.9, 'x';
say sum0 map $_ * 2, 1, 2, 3;
say 'none' unless caller;
if (sum0(1, 2) > 2) { say 'big' }
say join ',', split ' ', "  a b  c ";
