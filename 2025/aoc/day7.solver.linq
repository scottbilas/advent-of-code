<Query Kind="Statements">
  <NuGetReference>OkTools.Core</NuGetReference>
  <Namespace>OkTools.Core</Namespace>
  <Namespace>OkTools.Core.Extensions</Namespace>
  <Namespace>static System.Linq.Enumerable</Namespace>
  <Namespace>static System.Math</Namespace>
  <Namespace>static Utils</Namespace>
</Query>

#load "lib"

var sample = """
    .......S.......
    ...............
    .......^.......
    ...............
    ......^.^......
    ...............
    .....^.^.^.....
    ...............
    ....^.^...^....
    ...............
    ...^.^...^.^...
    ...............
    ..^...^.....^..
    ...............
    .^.^.^.^.^...^.
    ...............
    """;

var input = ReadInput(Util.CurrentScriptPath);

(int, IEnumerable<int[]>) Parse(string text) => (
    text.IndexOf('S'),
    text.Lines.Skip(2).Strided(2).Select(l => l.IndicesOf('^')));

int Solve1(string input)
{
    var (start, splitters) = Parse(input);
    var beams = Arr(start);

    return splitters.Sum(chunk =>
    {
        var hits = beams.Intersect(chunk);
        beams = beams.Union(hits.SelectMany(h => Arr(h-1, h+1))).Except(hits).ToArray();
        return hits.Count();
    });
}

Check("Sample 1", () => Solve1(sample), 21);
Check("Problem 1", () => Solve1(input), 1605);

long Solve2(string input)
{
    var (start, splitters) = Parse(input);
    var beams = Arr((start, 1L)).ToDefaultDictionary(() => 0);

    foreach (var (splitter, count) in splitters
        .SelectMany()
        .Select(s => (s, c: beams[s]))
        .Where(v => v.c != 0))
    {
        beams[splitter-1] += count;
        beams[splitter] = 0;
        beams[splitter+1] += count;
    }

    return beams.Values.Sum();
}

Check("Sample 2", () => Solve2(sample), 40);
Check("Problem 2", () => Solve2(input), 29893386035180);

Shiny();