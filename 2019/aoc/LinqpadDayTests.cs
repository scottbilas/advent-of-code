using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using LinqpadTesting;
using NUnit.Framework;
using Shouldly;
using Unity.Coding.Editor;
using Unity.Coding.Utils;

namespace Aoc2019
{
    class Day0xTests : AocFixture
    {
        static readonly bool LprunAvailable =
            (Environment.GetEnvironmentVariable("PATH") ?? "")
            .Split(Path.PathSeparator)
            .Any(dir => File.Exists(Path.Combine(dir, "lprun.exe")) || File.Exists(Path.Combine(dir, "lprun")));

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

            var expected = ExtractResults(day);

            if (!LprunAvailable)
            {
                // no lprun (it's Windows-only) - compile and run the query in-process instead
                LinqpadRunner.Run(script.ToString()).ShouldBe(expected);
                return;
            }

            var (stdout, stderr) = (new List<string>(), new List<string>());
            ProcessUtility.ExecuteCommandLine("lprun", new[] { "-optimize", "-recompile", script.FileName }, testDir, stdout, stderr);
            if (stderr.Any())
                Assert.Fail(stderr.StringJoin("\n"));

            var results = stdout.Select(s => s.Trim()).Where(s => s.Any()).ToArray();
            if (results.Any() && results[0].Contains("Exception"))
                Assert.Fail(results.StringJoin("\n"));
            else
                results.ShouldBe(expected);
        }
    }
}
