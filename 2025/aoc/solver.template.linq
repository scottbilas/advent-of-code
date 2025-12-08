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
    ???
    """;

var input = ReadInput(Util.CurrentScriptPath);

int Solve1(string input)
{
    return 0;
}

Check("Sample 1", () => Solve1(sample), 0);
Check("Problem 1", () => Solve1(input), 0);

int Solve2(string input)
{
    return 0;
}

Check("Sample 2", () => Solve2(sample), 0);
Check("Problem 2", () => Solve2(input), 0);

Console.WriteLine("Everything is shiny!");
