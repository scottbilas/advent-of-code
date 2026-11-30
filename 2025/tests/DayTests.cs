using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using NUnit.Framework;

namespace Aoc2025
{
    // Runs each aoc/dayN.solver.linq with lprun (LINQPad's command-line runner, Windows only). The
    // solvers check their own answers (lib.linq's Check() throws on a mismatch), so a day passes if it
    // runs without an exception.
    class DayTests
    {
        static string AocDir([CallerFilePath] string path = null) =>
            Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path), "..", "aoc"));

        static readonly bool s_HasLprun = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator)
            .Any(dir => File.Exists(Path.Combine(dir, "lprun.exe")) || File.Exists(Path.Combine(dir, "lprun")));

        static string[] Solvers => Directory.GetFiles(AocDir(), "day*.solver.linq").Select(Path.GetFileName).Order().ToArray();

        [Test, Parallelizable(ParallelScope.Children)]
        [TestCaseSource(nameof(Solvers))]
        public void Solve(string solver)
        {
            if (!s_HasLprun)
                Assert.Ignore("lprun not found");

            using var process = Process.Start(new ProcessStartInfo("lprun", $"-optimize -recompile {solver}")
            {
                WorkingDirectory = AocDir(),
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            });
            var stderr = process.StandardError.ReadToEndAsync();
            var stdout = process.StandardOutput.ReadToEnd();
            process.WaitForExit();

            TestContext.Out.WriteLine(stdout);
            Assert.That(stderr.Result, Is.Empty);
            Assert.That(stdout, Does.Not.Contain("Exception"));
        }
    }
}
