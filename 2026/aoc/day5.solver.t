use feature ':5.36';
use Test::More;
use File::Spec;

# load the solver's subs without running it as a program
(my $solver = $0) =~ s/t$/pl/;
do File::Spec->rel2abs($solver);
die $@ if $@;

# run ops (triplets from parse_op) from a display of 0; return the final display
sub run { my $v = '0'; $v = int step($v, @$_) for @_; $v }

sub prog { run(map parse_op($_), split ' ', shift) }

is_deeply [map parse_op($_), split ' ', '[3] [*11] [/7] [1->8] [oct] [bksp]'],
    [['', 3, undef], ['*', 11, undef], ['/', 7, undef], ['->', 1, 8],
     ['oct', '', undef], ['bksp', '', undef]], 'parse';

is prog('[3]'), '3', 'digit on zero replaces it';
is prog('[3] [3]'), '33', 'digit appends';
is prog('[0] [5]'), '5', 'zero then digit';
is prog('[0] [0] [0]'), '0', 'zeros stay zero';
is prog('[1] [0] [1] [0]'), '1010', 'appending a multi-digit run';

is prog('[1] [2] [3] [*11]'), '1353', 'multiply';
is prog('[*11]'), '0', 'multiply zero stays zero';

is prog('[1] [1] [8] [/7]'), '16', 'divide';
is prog('[1] [1] [8] [/7] [/7]'), '2', 'divide again';
is prog('[0] [/7]'), '0', 'divide zero';

is prog('[1] [0] [1] [1->8]'), '808', 'replace all instances';
is prog('[1] [0] [1->8]'), '80', 'replace one instance';
is prog('[0] [0->8]'), '8', 'replace zero';
is prog('[1] [0] [1->0]'), '0', 'replace leaves leading zeros, normalized';

is prog('[1] [2] [3] [oct]'), '173', 'octal';
is prog('[1] [2] [3] [oct] [oct]'), '255', 'octal again';
is prog('[0] [oct]'), '0', 'octal of zero';

is prog('[2] [6] [bksp]'), '2', 'backspace';
is prog('[2] [6] [bksp] [bksp]'), '0', 'backspace to zero';
is prog('[2] [6] [bksp] [bksp] [bksp]'), '0', 'backspace on zero';

is prog('[1] [2] [*3] [/2]'), '18', 'sequence';

done_testing;
