using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using LinqpadTesting;
using NUnit.Framework;

namespace Aoc2025
{
    // Runs each aoc/dayN.solver.linq. The solvers check their own sample and problem answers
    // (lib.linq's Check() uses Shouldly, which throws on a mismatch), so a day passes if its
    // query runs without an exception. Uses LinqpadRunner, so LINQPad isn't needed.
    class DayTests
    {
        static string AocDir([CallerFilePath] string path = null) =>
            Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path), "..", "aoc"));

        static readonly string[] Solvers = Directory.GetFiles(AocDir(), "day*.solver.linq")
            .Select(Path.GetFileName)
            .OrderBy(f => int.Parse(new string(f.Skip(3).TakeWhile(char.IsDigit).ToArray())))
            .ToArray();

        [Test, Parallelizable(ParallelScope.Children)]
        [TestCaseSource(nameof(Solvers))]
        public void Solve(string solver)
        {
            var output = LinqpadRunner.Run(Path.Combine(AocDir(), solver));
            TestContext.Out.WriteLine(string.Join("\n", output));
        }
    }
}
