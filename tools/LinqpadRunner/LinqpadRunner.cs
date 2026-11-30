using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text;
using System.Text.Json;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace LinqpadTesting
{
    // Runs a LINQPad query (.linq) without LINQPad, so the day tests work where lprun
    // isn't available (it's Windows-only). The query body is compiled in-memory with
    // Roslyn, with small shims for the LINQPad APIs the solvers use: .Dump(),
    // Util.CurrentQueryPath, and console output. Supports "Program" and "Statements" queries.
    //
    // Pulled into a test project via LinqpadRunner.props.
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

        // packages standing in for assemblies LINQPad references by default (used if the test project has them)
        static readonly string[] k_DefaultPackages = { "System.Drawing.Common" };

        // shims for LINQPad APIs. Console shadows System.Console (a type in the query's own namespace
        // wins over one imported by a using) so output can be captured per query - tests run in parallel,
        // so redirecting the real console isn't an option.
        const string k_Shims = @"
public static class Util
{
    public static string CurrentQueryPath;
}

public static class LinqpadOutput
{
    public static readonly System.Text.StringBuilder Text = new System.Text.StringBuilder();
}

public static class LinqpadDumpExtensions
{
    public static T Dump<T>(this T value)
    {
        LinqpadOutput.Text.AppendLine(value?.ToString());
        return value;
    }
}

public static class Console
{
    public static void WriteLine() => LinqpadOutput.Text.AppendLine();
    public static void WriteLine(object value) => LinqpadOutput.Text.AppendLine(value?.ToString());
    public static void WriteLine(string format, params object[] args) => LinqpadOutput.Text.AppendLine(string.Format(format, args));
    public static void Write(object value) => LinqpadOutput.Text.Append(value?.ToString());
    public static void Write(string format, params object[] args) => LinqpadOutput.Text.Append(string.Format(format, args));
}
";

        static readonly string s_TestDir = Path.GetDirectoryName(typeof(LinqpadRunner).Assembly.Location);

        // reference assemblies the queries compile against. defaults to netcoreapp3.1 rather than whatever
        // newer runtime hosts the tests (newer BCLs add e.g. Enumerable.MaxBy, which makes calls to the
        // MoreLinq/Ix versions ambiguous). set per test project in LinqpadRunner.props.
        static readonly Lazy<Dictionary<string, string>> s_Framework = new Lazy<Dictionary<string, string>>(() =>
        {
            var refDir = typeof(LinqpadRunner).Assembly
                .GetCustomAttributes<AssemblyMetadataAttribute>()
                .Single(a => a.Key == "LinqpadRefAssembliesDir").Value;
            return Directory.GetFiles(refDir, "*.dll")
                .Where(IsManagedAssembly)
                .ToDictionary(Path.GetFileName, StringComparer.OrdinalIgnoreCase);
        });

        // the test project's deps.json, used to map a query's NuGet/assembly references to the dlls in
        // the test output dir. like LINQPad, a query only sees the packages it declares (plus their deps).
        static readonly Lazy<Dictionary<string, (string[] dependencies, string[] files)>> s_Libraries =
            new Lazy<Dictionary<string, (string[], string[])>>(() =>
            {
                var depsPath = Path.Combine(s_TestDir, typeof(LinqpadRunner).Assembly.GetName().Name + ".deps.json");
                using (var doc = JsonDocument.Parse(File.ReadAllText(depsPath)))
                {
                    var target = doc.RootElement.GetProperty("targets").EnumerateObject().First().Value;
                    return target.EnumerateObject().ToDictionary(
                        lib => lib.Name.Split('/')[0],
                        lib => (
                            lib.Value.TryGetProperty("dependencies", out var deps)
                                ? deps.EnumerateObject().Select(d => d.Name).ToArray() : new string[0],
                            lib.Value.TryGetProperty("runtime", out var runtime)
                                ? runtime.EnumerateObject().Select(f => Path.GetFileName(f.Name)).ToArray() : new string[0]),
                        StringComparer.OrdinalIgnoreCase);
                }
            });

        static IEnumerable<MetadataReference> GetReferences(XElement header, string queryPath)
        {
            var libraries = s_Libraries.Value;
            var framework = s_Framework.Value;

            // LINQPad references System.Drawing by default; its .NET Core equivalent is a package
            var roots = k_DefaultPackages.Where(libraries.ContainsKey).ToList();
            foreach (var package in header.Elements("NuGetReference").Select(e => e.Value.Trim()))
            {
                if (!libraries.ContainsKey(package))
                    throw new InvalidOperationException($"{queryPath} uses NuGet package '{package}'; add a PackageReference for it to the test project");
                roots.Add(package);
            }
            foreach (var reference in header.Elements("Reference"))
            {
                var path = (string)reference.Attribute("Relative") ?? reference.Value;
                var fileName = path.Split('\\', '/').Last();
                if (framework.ContainsKey(fileName))
                    continue;
                var library = libraries.FirstOrDefault(l => l.Value.files.Contains(fileName, StringComparer.OrdinalIgnoreCase)).Key;
                if (library == null)
                    throw new InvalidOperationException($"{queryPath} references '{fileName}'; add a reference providing it to the test project");
                roots.Add(library);
            }

            // walk dependencies
            var included = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var pending = new Stack<string>(roots);
            while (pending.Count > 0)
            {
                var name = pending.Pop();
                if (!included.Add(name) || !libraries.TryGetValue(name, out var library))
                    continue;
                foreach (var dep in library.dependencies)
                    pending.Push(dep);
            }

            var files = included
                .SelectMany(name => libraries.TryGetValue(name, out var library) ? library.files : new string[0])
                .Where(fileName => !framework.ContainsKey(fileName))
                .Select(fileName => Path.Combine(s_TestDir, fileName))
                .Where(File.Exists)
                .Where(IsManagedAssembly);

            return framework.Values.Concat(files)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Select(p => (MetadataReference)MetadataReference.CreateFromFile(p));
        }

        // LINQPad lets a query declare extension methods in a static class, but C# requires those to be
        // top-level. as LINQPad does, when a query has any, move all of its types out of UserQuery (so the
        // extension methods can use the query's other types).
        static SyntaxTree HoistExtensionClasses(SyntaxTree tree)
        {
            var root = (CompilationUnitSyntax)tree.GetRoot();
            var userQuery = root.Members.OfType<ClassDeclarationSyntax>().Single(c => c.Identifier.Text == "UserQuery");

            var types = userQuery.Members.OfType<BaseTypeDeclarationSyntax>().ToList();
            var hasExtensions = types.OfType<ClassDeclarationSyntax>()
                .Where(c => c.Modifiers.Any(SyntaxKind.StaticKeyword))
                .SelectMany(c => c.Members.OfType<MethodDeclarationSyntax>())
                .Any(m => m.ParameterList.Parameters.FirstOrDefault()?.Modifiers.Any(SyntaxKind.ThisKeyword) == true);
            if (!hasExtensions)
                return tree;

            root = root
                .ReplaceNode(userQuery, userQuery.RemoveNodes(types, SyntaxRemoveOptions.KeepNoTrivia))
                .AddMembers(types.ToArray());
            return tree.WithRootAndOptions(root, tree.Options);
        }

        static bool IsManagedAssembly(string path)
        {
            try { AssemblyName.GetAssemblyName(path); return true; }
            catch { return false; }
        }

        // returns the query's output lines (.Dump() and Console.Write*); throws on compile or runtime failure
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

            var parseOptions = new CSharpParseOptions(LanguageVersion.Latest);
            var source = usings + k_Shims + "\npublic class UserQuery\n{\n" + body + "\n}\n";
            var tree = HoistExtensionClasses(CSharpSyntaxTree.ParseText(source, parseOptions, queryPath));

            var compilation = CSharpCompilation.Create(
                "LinqpadQuery_" + Path.GetFileNameWithoutExtension(queryPath),
                new[] { tree },
                GetReferences(header, queryPath),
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

            // same post-processing as the lprun path: trimmed, non-empty lines of output
            var output = assembly.GetType("LinqpadOutput").GetField("Text").GetValue(null).ToString();
            return output.Split('\n').Select(l => l.Trim()).Where(l => l.Length > 0).ToList();
        }
    }
}
