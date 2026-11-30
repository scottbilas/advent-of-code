using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace LinqpadTesting
{
    // Runs a LINQPad query (.linq) without LINQPad, so the day tests work where lprun
    // isn't available (it's Windows-only). The query body is compiled in-memory with
    // Roslyn, with small shims for the LINQPad APIs the solvers use: .Dump(),
    // Util.CurrentQueryPath, Util.Image, and console output. Supports "Program" and "Statements" queries, and #load.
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
    public static string CurrentScriptPath; // newer LINQPad name for the same thing

    // lprun's text output doesn't render images, so these dump nothing
    public static LinqpadImage Image(object image) => new LinqpadImage();
}

public sealed class LinqpadImage {}

public static class LinqpadOutput
{
    public static readonly System.Text.StringBuilder Text = new System.Text.StringBuilder();
}

public static class LinqpadDumpExtensions
{
    public static T Dump<T>(this T value, string description)
    {
        LinqpadOutput.Text.AppendLine(description);
        return value.Dump();
    }

    public static T Dump<T>(this T value)
    {
        if (!(value is LinqpadImage))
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
    public static string ReadLine() => System.Console.ReadLine();
}
";

        static readonly string s_TestDir = Path.GetDirectoryName(typeof(LinqpadRunner).Assembly.Location);

        // reference assemblies the queries compile against. defaults to netcoreapp3.1 rather than whatever
        // newer runtime hosts the tests (newer BCLs add e.g. Enumerable.MaxBy, which makes calls to the
        // MoreLinq/Ix versions ambiguous). set per test project in LinqpadRunner.props.
        static readonly Lazy<Dictionary<string, string>> s_Framework = new Lazy<Dictionary<string, string>>(() =>
        {
            var refDir = GetMetadata("LinqpadRefAssembliesDir");
            return Directory.GetFiles(refDir, "*.dll")
                .Where(IsManagedAssembly)
                .ToDictionary(Path.GetFileName, StringComparer.OrdinalIgnoreCase);
        });

        static string GetMetadata(string key) => typeof(LinqpadRunner).Assembly
            .GetCustomAttributes<AssemblyMetadataAttribute>()
            .Single(a => a.Key == key).Value;

        class Library
        {
            public string[] Dependencies;
            public string[] RuntimeFiles;   // file names, in the test output dir
            public string[] CompileFiles;   // full paths to what a build would compile against (e.g. a package's ref/ assemblies)
        }

        // the test project's deps.json (with PreserveCompilationContext, so it has compile assets), used to map
        // a query's NuGet/assembly references to assemblies. like LINQPad, a query only sees the packages it
        // declares (plus their dependencies), and compiles against their reference assemblies where they have
        // them - e.g. System.Interactive's ref/ assemblies leave out methods that .NET Core already provides.
        static readonly Lazy<Dictionary<string, Library>> s_Libraries = new Lazy<Dictionary<string, Library>>(() =>
        {
            var packageRoot = GetMetadata("LinqpadNuGetPackageRoot");
            var packageTfm = GetMetadata("LinqpadPackageTfm");
            var depsPath = Path.Combine(s_TestDir, typeof(LinqpadRunner).Assembly.GetName().Name + ".deps.json");

            string[] Assets(JsonElement lib, string kind) =>
                lib.TryGetProperty(kind, out var assets)
                    ? assets.EnumerateObject().Select(f => f.Name).Where(f => !f.EndsWith("_._")).ToArray()
                    : new string[0];

            using (var doc = JsonDocument.Parse(File.ReadAllText(depsPath)))
            {
                var libraries = doc.RootElement.GetProperty("libraries");
                var target = doc.RootElement.GetProperty("targets").EnumerateObject().First().Value;

                return target.EnumerateObject().ToDictionary(
                    lib => lib.Name.Split('/')[0],
                    lib =>
                    {
                        var info = libraries.GetProperty(lib.Name);
                        var type = info.GetProperty("type").GetString();
                        var runtime = Assets(lib.Value, "runtime");
                        var compile = Assets(lib.Value, "compile");

                        var packageDir = type == "package" && info.TryGetProperty("path", out var path)
                            ? Path.Combine(packageRoot, path.GetString()) : null;

                        string ResolveCompile(string asset) => packageDir != null
                            ? Path.Combine(packageDir, asset)
                            : Path.Combine(s_TestDir, Path.GetFileName(asset));

                        // when the queries target a different framework than the test project (LinqpadPackageTfm),
                        // use the package's assets for that framework instead, where it has them
                        if (packageDir != null && packageTfm.Length > 0)
                        {
                            var tfmDir = new[] { "ref", "lib" }
                                .Select(kind => Path.Combine(packageDir, kind, packageTfm))
                                .FirstOrDefault(Directory.Exists);
                            if (tfmDir != null)
                                compile = Directory.GetFiles(tfmDir, "*.dll").Select(f => f.Substring(packageDir.Length + 1)).ToArray();
                        }

                        return new Library
                        {
                            Dependencies = lib.Value.TryGetProperty("dependencies", out var deps)
                                ? deps.EnumerateObject().Select(d => d.Name).ToArray() : new string[0],
                            RuntimeFiles = runtime.Select(Path.GetFileName).ToArray(),
                            CompileFiles = (compile.Any() ? compile.Select(ResolveCompile) : runtime.Select(f => Path.Combine(s_TestDir, Path.GetFileName(f)))).ToArray(),
                        };
                    },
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
                var library = libraries.FirstOrDefault(l => l.Value.RuntimeFiles.Contains(fileName, StringComparer.OrdinalIgnoreCase)).Key;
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
                foreach (var dep in library.Dependencies)
                    pending.Push(dep);
            }

            var files = included
                .SelectMany(name => libraries.TryGetValue(name, out var library) ? library.CompileFiles : new string[0])
                .Where(path => !framework.ContainsKey(Path.GetFileName(path)))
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

        static readonly Regex k_LoadDirective = new Regex(@"^\s*#load\s+""(?<path>[^""]+)""\s*$", RegexOptions.Multiline);

        // splits a .linq file into its header and body (with #line mapping), resolving #load directives
        // (relative to the query, .linq extension optional) into a list of (header, body) to merge in
        static (XElement header, string body, string kind, List<(XElement, string)> loaded) ParseQuery(string queryPath)
        {
            var text = File.ReadAllText(queryPath);

            var headerEnd = text.IndexOf("</Query>", StringComparison.Ordinal);
            headerEnd = headerEnd >= 0
                ? headerEnd + "</Query>".Length
                : text.IndexOf("/>", text.IndexOf("<Query", StringComparison.Ordinal), StringComparison.Ordinal) + "/>".Length; // <Query ... />
            var header = XElement.Parse(text.Substring(0, headerEnd));
            var rawBody = text.Substring(headerEnd);

            var loaded = new List<(XElement, string)>();
            rawBody = k_LoadDirective.Replace(rawBody, m =>
            {
                var path = Path.Combine(Path.GetDirectoryName(queryPath), m.Groups["path"].Value.Replace('\\', '/'));
                if (!File.Exists(path))
                    path += ".linq";
                var (loadedHeader, loadedBody, _, nested) = ParseQuery(path);
                loaded.AddRange(nested);
                loaded.Add((loadedHeader, loadedBody));
                return ""; // keep the line so #line numbers still match
            });

            // map compile errors back to lines in the .linq file (body starts on the </Query> line)
            var bodyLine = text.Substring(0, headerEnd).Count(c => c == '\n') + 1;
            var body = $"\n#line {bodyLine} \"{queryPath}\"\n" + rawBody + "\n#line default\n";

            return (header, body, (string)header.Attribute("Kind"), loaded);
        }

        // a Statements query becomes the body of Main, except for any type declarations among the statements
        // (newer LINQPad allows these), which can't be declared in a method so become UserQuery members
        static string WrapStatements(string body, string queryPath)
        {
            var parsed = SyntaxFactory.ParseCompilationUnit(body, options: new CSharpParseOptions(LanguageVersion.Latest));
            var types = parsed.Members.OfType<BaseTypeDeclarationSyntax>().ToList();

            var statements = new StringBuilder(body);
            var members = new StringBuilder();
            foreach (var type in types)
            {
                // blank the type out of the statements (keeping newlines, so later #line numbers hold)
                for (var i = type.Span.Start; i < type.Span.End; ++i)
                    if (statements[i] != '\n')
                        statements[i] = ' ';

                var line = type.GetLocation().GetMappedLineSpan().StartLinePosition.Line + 1;
                members.Append($"\n#line {line} \"{queryPath}\"\n{type}\n#line default\n");
            }

            return members + "void Main()\n{\n" + statements + "\n}\n";
        }

        // returns the query's output lines (.Dump() and Console.Write*); throws on compile or runtime failure
        public static IReadOnlyList<string> Run(string queryPath)
        {
            var (header, body, kind, loaded) = ParseQuery(queryPath);
            if (kind == "Statements")
                body = WrapStatements(body, queryPath);
            else if (kind != "Program")
                throw new NotSupportedException($"Unsupported query kind '{kind}' ({queryPath})");

            // #load'ed queries contribute their header (references, namespaces) and their members
            var members = new StringBuilder();
            foreach (var (loadedHeader, loadedBody) in loaded)
            {
                header.Add(loadedHeader.Elements());
                members.Append(loadedBody);
            }

            var removed = header.Elements("RemoveNamespace").Select(e => e.Value.Trim());
            var namespaces = k_DefaultNamespaces.Except(removed)
                .Concat(header.Elements("Namespace").Select(e => e.Value.Trim()))
                .Distinct();

            var usings = new StringBuilder();
            foreach (var ns in namespaces)
                usings.AppendLine($"using {ns};");

            var parseOptions = new CSharpParseOptions(LanguageVersion.Latest);
            var source = usings + k_Shims + "\npublic class UserQuery\n{\n" + members + body + "\n}\n";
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
            assembly.GetType("Util").GetField("CurrentScriptPath").SetValue(null, Path.GetFullPath(queryPath));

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
