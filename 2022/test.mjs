// Runs each aoc/dayN.solver.ts (like test.ps1) as a test. The solvers check their own answers;
// utils.check fails the run on a wrong one, so a day passes if its solver exits cleanly.
// Run with: npm test   (slow days only with AOC_SLOW=1)

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = dirname(fileURLToPath(import.meta.url))

// known to fail because of the solver itself (see TESTING.md); these must keep failing
const knownFailures = {
    10: 'part 2 checks against a placeholder 0; the answer is read off rendered letters',
    17: 'calls utils.parseBlocks(text, true), but parseBlocks takes one argument',
}

const slowDays = { 16: '~85s', 19: '>15 min' }

for (let day = 1; day <= 25; ++day) {
    const solver = `aoc/day${day}.solver.ts`
    const skip = !existsSync(`${root}/${solver}`) ? 'no solver'
        : slowDays[day] && !process.env.AOC_SLOW ? `slow (${slowDays[day]}); set AOC_SLOW=1 to run`
        : false

    test(`day${day}`, { skip }, () => {
        // the solvers load their inputs relative to the 2022 dir
        const run = spawnSync(process.execPath, ['--nolazy', '-r', 'ts-node/register', solver],
            { cwd: root, encoding: 'utf-8' })
        const ok = run.status === 0
        if (knownFailures[day])
            assert.ok(!ok, `${solver} now passes; remove it from knownFailures`)
        else
            assert.ok(ok, `${solver} exited ${run.status}\n${run.stdout}${run.stderr}`)
    })
}
