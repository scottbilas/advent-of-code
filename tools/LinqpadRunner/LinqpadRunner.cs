using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace LinqpadTesting
{
    // Runs a LINQPad query (.linq) without LINQPad, so the day tests work where lprun
    // isn't available (it's Windows-only). The query body is compiled in-memory with
    // Roslyn, with small shims for the LINQPad APIs the solvers use: .Dump() and
    // Util.CurrentQueryPath. Supports "Program" and "Statements" queries.
    //
    // Pulled into a test project via LinqpadRunner.props (kept C# 7.3 compatible for
    // the older netcoreapp2.1 test projects).
    static class LinqpadRunner
    {
        // namespaces LINQPad imports into every query
        static readonly string[] k_DefaultNamespaces =
        {
            "System", "System.Collections", "System.Collections.Generic", "System.Data", "System.Diagnostics",
            "System.IO", "System.Linq", "System.Linq.Expressions", "System.Reflection", "System.Text",
            "System.Text.RegularExpressions", "System.Threading", "System.Transactions", "System.Xml",
            "System.Xml.Linq", "System.Xml.XPath",
        };

        const string k_Shims = @"
public static class Util
{
    public static string CurrentQueryPath;
}

public static class LinqpadDumpExtensions
{
    public static readonly System.Collections.Generic.List<string> Output = new System.Collections.Generic.List<string>();

    public static T Dump<T>(this T value)
    {
        Output.Add(value?.ToString() ?? """");
        return value;
    }
}
";

        static readonly Lazy<MetadataReference[]> s_References = new Lazy<MetadataReference[]>(() =>
        {
            // compile against the netcoreapp3.1 reference assemblies the solvers were written for, not
            // whatever newer runtime is hosting the tests (newer BCLs add e.g. Enumerable.MaxBy, which
            // makes calls to the libaoc/MoreLinq/Ix versions ambiguous). the props downloads the pack.
            var refDir = typeof(LinqpadRunner).Assembly
                .GetCustomAttributes<AssemblyMetadataAttribute>()
                .Single(a => a.Key == "NetCoreAppRefDir").Value;
            var framework = Directory.GetFiles(refDir, "*.dll");

            // then everything restored next to the test assembly (libaoc and its NuGet dependencies),
            // skipping names the framework already provides
            var local = Directory.GetFiles(Path.GetDirectoryName(typeof(LinqpadRunner).Assembly.Location), "*.dll");

            return framework.Concat(local)
                .GroupBy(Path.GetFileName, StringComparer.OrdinalIgnoreCase)
                .Select(g => g.First())
                .Where(IsManagedAssembly)
                .Select(p => (MetadataReference)MetadataReference.CreateFromFile(p))
                .ToArray();
        });

        static bool IsManagedAssembly(string path)
        {
            try { AssemblyName.GetAssemblyName(path); return true; }
            catch { return false; }
        }

        // returns the values passed to .Dump(), in order; throws on compile or runtime failure
        public static IReadOnlyList<string> Run(string queryPath)
        {
            var text = File.ReadAllText(queryPath);

            var headerEnd = text.IndexOf("</Query>", StringComparison.Ordinal) + "</Query>".Length;
            var header = XElement.Parse(text.Substring(0, headerEnd));
            var body = text.Substring(headerEnd);

            var kind = (string)header.Attribute("Kind");
            if (kind == "Statements")
                body = "void Main()\n{\n" + body + "\n}\n";
            else if (kind != "Program")
                throw new NotSupportedException($"Unsupported query kind '{kind}' ({queryPath})");

            var removed = header.Elements("RemoveNamespace").Select(e => e.Value.Trim());
            var namespaces = k_DefaultNamespaces.Except(removed)
                .Concat(header.Elements("Namespace").Select(e => e.Value.Trim()))
                .Distinct();

            var usings = new StringBuilder();
            foreach (var ns in namespaces)
                usings.AppendLine($"using {ns};");

            var source = usings + k_Shims + "\npublic class UserQuery\n{\n" + body + "\n}\n";

            var compilation = CSharpCompilation.Create(
                "LinqpadQuery_" + Path.GetFileNameWithoutExtension(queryPath),
                new[] { CSharpSyntaxTree.ParseText(source, new CSharpParseOptions(LanguageVersion.Latest), queryPath) },
                s_References.Value,
                new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary,
                    optimizationLevel: OptimizationLevel.Release, // matches lprun -optimize
                    allowUnsafe: true));

            byte[] image;
            using (var stream = new MemoryStream())
            {
                var emit = compilation.Emit(stream);
                if (!emit.Success)
                {
                    var errors = emit.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error);
                    throw new InvalidOperationException($"Failed to compile {queryPath}:\n" + string.Join("\n", errors));
                }
                image = stream.ToArray();
            }

            // each query gets its own assembly, so the shim statics don't collide across parallel tests
            var assembly = Assembly.Load(image);
            assembly.GetType("Util").GetField("CurrentQueryPath").SetValue(null, Path.GetFullPath(queryPath));

            var queryType = assembly.GetType("UserQuery");
            var main = queryType.GetMethod("Main", BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic);
            try
            {
                main.Invoke(main.IsStatic ? null : Activator.CreateInstance(queryType), null);
            }
            catch (TargetInvocationException x)
            {
                ExceptionDispatchInfo.Capture(x.InnerException).Throw();
            }

            return (IReadOnlyList<string>)assembly.GetType("LinqpadDumpExtensions").GetField("Output").GetValue(null);
        }
    }
}
