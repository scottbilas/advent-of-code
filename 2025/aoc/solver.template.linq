<Query Kind="Statements">
  <NuGetReference>OkTools.Core</NuGetReference>
  <NuGetReference>Shouldly</NuGetReference>
  <Namespace>OkTools.Core</Namespace>
  <Namespace>OkTools.Core.Extensions</Namespace>
  <Namespace>Shouldly</Namespace>
  <Namespace>static System.Linq.Enumerable</Namespace>
</Query>

var sample = "";

var script = Util.CurrentScriptPath.ToNPath();
var input = script.ChangeFilename(script.FileName.Split('.')[0] + ".input.txt").ReadAllText();

void Check<T>(string name, Func<T> pred, T answer)
{
	var start = DateTime.UtcNow;
	var result = pred();
	var delta = DateTime.UtcNow - start;
	result.ShouldBe(answer);
	$"Result: {result}\n{delta.TotalMilliseconds}ms".Dump(name);
}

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
