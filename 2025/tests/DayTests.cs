using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using NUnit.Framework;
using Unity.Coding.Editor;

namespace Aoc2025
{
    // lib.linq's Check() throws on a wrong answer, so a day passes if it runs without an exception
    class DayTests
    {
        static string AocDir([CallerFilePath] string path = null) =>
            Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path), "..", "aoc"));

        static string[] Solvers => Directory.GetFiles(AocDir(), "day*.solver.linq").Select(Path.GetFileName).Order().ToArray();

        [Test, Parallelizable(ParallelScope.Children)]
        [TestCaseSource(nameof(Solvers))]
        public void Solve(string solver)
        {
            if (!Lprun.IsAvailable)
                Assert.Ignore("lprun not found");

            var (exitCode, stdout, stderr) = Lprun.Run(Path.Combine(AocDir(), solver));
            TestContext.Out.WriteLine(string.Join("\n", stdout));
            Assert.That(stderr, Is.Empty);
            Assert.That(stdout, Has.None.Contains("Exception"));
            Assert.That(exitCode, Is.Zero, "lprun exit code");
        }
    }
}
