# 从剧情脚本里提取所有要念出来的台词，标上说话的人。输出：角色<TAB>台词
use strict; use utf8; binmode STDOUT, ':utf8';
my %seen; my @out;
sub voice_of { my $w = shift;
  return 'grandpa' if $w =~ /祖父|沈老/; return 'father' if $w =~ /沈德|父亲/; return 'mother' if $w =~ /柳氏|母亲/;
  return 'boy' if $w =~ /沈安|小孩|井里/; return 'mother' if $w eq ''; return 'narrator'; }
sub clean { my $t = shift; $t =~ s/<br>/，/g; $t =~ s/<[^>]+>//g; $t =~ s/\s+//g; return $t; }
sub add { my ($v, $t) = @_; $t = clean($t); $v = "narrator" if $t =~ /^（/; return if $t eq '' || $t =~ /\$\{/ || $seen{$t}++; push @out, "$v\t$t"; }
my $S = q{(?:'([^'\\\\]*)'|"([^"\\\\]*)")};
for my $f (@ARGV) {
  open(my $h, '<:utf8', $f) or die $f; local $/; my $src = <$h>;
  while ($src =~ /\b(?:c\.)?say\(\s*$S\s*,\s*$S/g) { add(voice_of($1 // $2), $3 // $4); }
  while ($src =~ /\bc\.g\(\s*$S/g) { add('grandpa', $1 // $2); }
  while ($src =~ /\bc\.boy\(\s*$S/g) { add('boy', $1 // $2); }
  while ($src =~ /\b(?:c\.)?narr\(\s*$S/g) { add('narrator', $1 // $2); }
  while ($src =~ /\bcap\(\s*$S/g) { add('narrator', $1 // $2); }
  while ($src =~ /\[\s*'([^']+)'\s*,\s*\d+(?:\s*,\s*'[^']*')?\s*\]/g) { add('narrator', $1); }        # caps([['…', 3200], …])
  while ($src =~ /boyWindow\(\[([^\]]+)\]/g) { my $a = $1; while ($a =~ /'([^']+)'/g) { add('boy', $1); } }
  while ($src =~ /hints:\s*\{(.*?)\n\s*\},/gs) { my $b = $1; while ($b =~ /'([^']+)'/g) { add($1 =~ /^哥哥/ ? 'boy' : 'grandpa', $1); } }
  while ($src =~ /say\(who, '([^']+)'\)|say\(who, "([^"]+)"|\|\| "([^"]{6,})"/g) { add('grandpa', $1 // $2 // $3); }
  while ($src =~ /msg \|\| "([^"]+)"/g) { add('narrator', $1); }
}
print "$_\n" for @out;
