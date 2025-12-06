[CmdletBinding()]
param (
    [int]$Day = [datetime]::now.day,
    [int]$Year = [datetime]::now.year
)

if ($Day -lt 0 -or $Day -gt 25) { throw "Day must be between 1 and 25" }

# aoc requires 'session' contents from edge://settings/cookies/detail?site=adventofcode.com in ~/.adventofcode.session

$aoc = "$PSScriptRoot/../Tools/aoc-cli/aoc.exe"
$path = "$PSScriptRoot/aoc"

$days = $Day
if ($days -eq 0) {
    $days = 1..25
}

foreach ($d in $days) {
    $base = "$path/day$d"

    & $aoc download -d $d -y $Year -i "$base.input.txt" -p "$base.results.md" -m -o

    if (!(Test-Path "$base.solver.cs")) {
        $code = Get-Content "$path/../solver.template"
        $code = $code -replace '{{Day}}', $d
        $code | Set-Content "$base.solver.cs"
        "Wrote $base.solver.cs"
    }
}
