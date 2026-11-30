// Test harness: runs each aoc/dayN.solver.ts (like test.ps1) as a separate test.
//
// The solvers report their own sample/problem checks via utils.check, which prints
// "√ name" or "× name" but doesn't throw, so a day fails if the script errors, prints
// a "×" line (other than a known failure, below), or prints no "√" lines at all.
//
// Run with: npm test

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = dirname(fileURLToPath(import.meta.url))

// Checks known to fail for reasons in the solver itself (left untouched on purpose). These must
// still fail (so the entry gets removed once fixed); any other failing check fails the day.
const knownFailures = {
    'Day 10.2 Problem': 'answer is read off the rendered letters (RUAKHBEK); the solver checks against a placeholder 0',
}
const timeoutMs = 10 * 60 * 1000

for (let day = 1; day <= 25; ++day) {
    const solver = `aoc/day${day}.solver.ts`
    const missing = !existsSync(`${root}/${solver}`)

    test(`day${day}`, { skip: missing && 'no solver' }, () => {
        // the solvers load their inputs relative to the 2022 dir
        const run = spawnSync(process.execPath, ['--nolazy', '-r', 'ts-node/register', solver],
            { cwd: root, encoding: 'utf-8', timeout: timeoutMs })

        const output = `${run.stdout}${run.stderr}`
        assert.equal(run.error, undefined, `${solver} failed to run: ${run.error}\n${output}`)
        assert.equal(run.status, 0, `${solver} exited ${run.status}\n${output}`)

        const lines = run.stdout.split('\n')
        const checkName = l => l.slice(2).replace(/ \(\d+ms\)$/, '')
        const failed = lines.filter(l => l.startsWith('×')).map(checkName)
        const passed = lines.filter(l => l.startsWith('√')).map(checkName)

        const unexpected = failed.filter(name => !(name in knownFailures))
        assert.deepEqual(unexpected, [], `${solver} had failing checks:\n${output}`)

        const fixed = passed.filter(name => name in knownFailures)
        assert.deepEqual(fixed, [], `${solver}: known failures now pass, remove them from knownFailures`)
        assert.ok(lines.some(l => l.startsWith('√')), `${solver} ran no checks:\n${output}`)
    })
}
