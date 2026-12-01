using System.Linq;
using System.Text.RegularExpressions;
using NiceIO;
using NUnit.Framework;
using Shouldly;
using Unity.Coding.Editor;

namespace AllDays
{
    class LinqpadTests
    {
        [Test, Parallelizable(ParallelScope.Children)]
        public void TestDay([Range(1, 25)] int day)
        {
            if (day == 12)
                Assert.Ignore("Didn't leave this in working state last year :(");

            var testDir = TestContext.CurrentContext.TestDirectory.ToNPath()
                .Combine($"../../../../aoc/day{day:00}")
                .DirectoryMustExist();

            var scripts = testDir.Files("day*.linq").ToList();
            if (!scripts.Any())
                Assert.Ignore("This day solved with something other than linqpad");

            if (!Lprun.IsAvailable)
                Assert.Ignore("lprun not found");

            foreach (var script in scripts)
            {
                var expected = Regex
                    .Matches(
                        script.ChangeExtension(".txt").ReadAllText(),
                        @"Your puzzle answer was (.*)\.")
                    .Select(m => m.Groups[1].Value)
                    .ToArray();

                var (exitCode, results, stderr) = Lprun.Run(script.ToString());
                stderr.ShouldBe("");
                exitCode.ShouldBe(0, "lprun exit code");
                results.ShouldBe(expected);
            }
        }
    }
}
