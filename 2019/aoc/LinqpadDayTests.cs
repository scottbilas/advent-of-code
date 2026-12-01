using System.Linq;
using NUnit.Framework;
using Shouldly;
using Unity.Coding.Editor;
using Unity.Coding.Utils;

namespace Aoc2019
{
    class Day0xTests : AocFixture
    {
        [Test, Parallelizable(ParallelScope.Children)]
        public void TestDay([Range(1, 25)] int day)
        {
            if (day == 22)
                Assert.Ignore("day 22 still WIP");

            var testDir = AocDir.Combine($"day{day}");
            if (!testDir.DirectoryExists())
                Assert.Ignore($"No solution for this day yet ({testDir})");

            var script = testDir.Combine($"day{day}.solver.linq");
            if (!script.FileExists())
                Assert.Ignore("This day solved with something other than linqpad");

            if (!Lprun.IsAvailable)
                Assert.Ignore("lprun not found");

            var expected = ExtractResults(day);

            var (exitCode, results, stderr) = Lprun.Run(script.ToString());
            if (stderr.Any())
                Assert.Fail(stderr);
            if (results.Any() && results[0].Contains("Exception"))
                Assert.Fail(results.StringJoin("\n"));
            exitCode.ShouldBe(0, "lprun exit code");
            results.ShouldBe(expected);
        }
    }
}
