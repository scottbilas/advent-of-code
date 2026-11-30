# Test harness: runs each dayN.solver.jl in its own julia process, one testset per day.
#
# The solvers report their own sample/problem checks via utils.jl's check(), which prints
# "√ name" or "× name" but doesn't throw, so a day fails if the script errors, prints a "×"
# line (other than a known failure, below), or prints no "√" lines at all.
#
# Run with: julia --project=. runtests.jl   (from this directory)
# Slow days are skipped unless AOC_SLOW is set (see TESTING.md), as are in-progress days
# (no answers in their results file yet).

using Test

# Checks known to fail for reasons in the solver itself (left untouched on purpose). They're
# reported as broken; if one starts passing, Test reports an unexpected pass.
const KNOWN_FAILURES = Dict{String,String}(
)

# Days too slow to run by default.
const SLOW_DAYS = Dict{Int,String}(
    16 => ">15 min (never seen to finish)",
)

const RUN_SLOW = !isempty(get(ENV, "AOC_SLOW", ""))

checkname(line) = replace(line[nextind(line, 1, 2):end], r" \([\d.]+m?s\)$" => "")

@testset "2023" begin
    for day in 1:25
        solver = "day$day.solver.jl"
        isfile(joinpath(@__DIR__, solver)) || continue

        @testset "day$day" begin
            results = joinpath(@__DIR__, "day$day.results.md")
            if !isfile(results) || !occursin("Your puzzle answer was", read(results, String))
                @info "skipping day$day: in progress (no answers in its results file)"
                @test_skip "day$day"
                continue
            end

            if haskey(SLOW_DAYS, day) && !RUN_SLOW
                @info "skipping day$day: slow ($(SLOW_DAYS[day])); set AOC_SLOW=1 to run"
                @test_skip "day$day"
                continue
            end

            # the solvers load their inputs relative to this directory
            cmd = Cmd(`$(Base.julia_cmd()) --project=$(@__DIR__) $solver`; dir=@__DIR__, ignorestatus=true)
            out, err = IOBuffer(), IOBuffer()
            proc = run(pipeline(cmd; stdout=out, stderr=err))
            output = String(take!(out))
            errors = String(take!(err))

            if !success(proc)
                println(output, errors)
            end
            @test success(proc)

            lines = split(output, '\n')
            results = [(startswith(l, "√"), checkname(l)) for l in lines if startswith(l, "√") || startswith(l, "×")]
            @test !isempty(results)

            for (passed, name) in results
                if haskey(KNOWN_FAILURES, name)
                    @test_broken passed
                else
                    passed || println(output)
                    @test passed
                end
            end
        end
    end
end
