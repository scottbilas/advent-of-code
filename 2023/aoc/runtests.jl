# Runs each dayN.solver.jl in its own julia process, one testset per day. The solvers check their own
# answers; utils.jl's check() fails the run on a wrong one, so a day passes if it exits cleanly.
#
# Run with: julia --project=. runtests.jl   (from this directory)
# Slow days run only with AOC_SLOW set; in-progress days (no answers in their results file) are skipped.

using Test

const SLOW_DAYS = Dict(16 => ">15 min")

@testset "2023" begin
    for day in 1:25
        solver = "day$day.solver.jl"
        isfile(joinpath(@__DIR__, solver)) || continue

        @testset "day$day" begin
            results = joinpath(@__DIR__, "day$day.results.md")
            if !isfile(results) || !occursin("Your puzzle answer was", read(results, String))
                @info "skipping day$day: in progress"
                @test_skip "day$day"
                continue
            end
            if haskey(SLOW_DAYS, day) && isempty(get(ENV, "AOC_SLOW", ""))
                @info "skipping day$day: slow ($(SLOW_DAYS[day])); set AOC_SLOW=1 to run"
                @test_skip "day$day"
                continue
            end

            # the solvers load their inputs relative to this directory
            cmd = Cmd(`$(Base.julia_cmd()) --project=$(@__DIR__) $solver`; dir=@__DIR__, ignorestatus=true)
            output = IOBuffer()
            proc = run(pipeline(cmd; stdout=output, stderr=output))
            success(proc) || println(String(take!(output)))
            @test success(proc)
        end
    end
end
