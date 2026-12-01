using System.Collections.Generic;
using System.IO;
using System.Linq;
using JetBrains.Annotations;

namespace Unity.Coding.Editor
{
    [PublicAPI]
    public static class Lprun
    {
        public static readonly bool IsAvailable = ProcessUtility.IsOnPath("lprun");

        // trimmed, non-empty stdout lines, and stderr
        public static (string[] stdout, string stderr) Run(string scriptPath)
        {
            var (stdout, stderr) = (new List<string>(), new List<string>());
            ProcessUtility.ExecuteCommandLine("lprun", new[] { "-optimize", "-recompile", Path.GetFileName(scriptPath) },
                Path.GetDirectoryName(scriptPath), stdout, stderr);
            return (stdout.Select(s => s.Trim()).Where(s => s.Length > 0).ToArray(), string.Join("\n", stderr));
        }
    }
}
