import { describe, it, expect } from 'vitest'
import {
  DSA_CURRICULUM_TOPICS,
  DSA_PROBLEMS,
  getDsaProblemById,
} from '@portolan/domain'
import { SandboxedPythonRunner } from '../sandboxedPythonRunner.js'
import { analyzeSolutionAndCoach } from '../optimizationMentor.js'

describe('Slice 2-4: DSA Curriculum (37 Problems), Sandbox Security & Optimization Mentor', () => {
  const runner = new SandboxedPythonRunner()

  it('covers all 19 curriculum topics with >= 30 verified problems', () => {
    expect(DSA_CURRICULUM_TOPICS.length).toBe(19)
    expect(DSA_PROBLEMS.length).toBe(37)
    for (const topic of DSA_CURRICULUM_TOPICS) {
      const count = DSA_PROBLEMS.filter((p) => p.topicId === topic.id).length
      expect(count).toBeGreaterThanOrEqual(1)
    }
  })

  it('executes and verifies ALL 37 reference solutions against their test cases in the Python sandbox', async () => {
    const available = await runner.isAvailable()
    expect(available).toBe(true)

    for (const problem of DSA_PROBLEMS) {
      const res = await runner.executeTests({
        code: problem.referenceSolutionPython,
        functionName: problem.functionName,
        testCases: problem.testCases,
        timeoutMs: 3000,
      })
      if (!res.passed) {
        throw new Error(
          `Reference solution failed for ${problem.id}: ${JSON.stringify(res.results)}`
        )
      }
      expect(res.passed).toBe(true)
      expect(res.passedCount).toBe(problem.testCases.length)
    }
  }, 60000)

  it('blocks adversarial network, subprocess, filesystem write, and dynamic import escapes', async () => {
    const twoSum = getDsaProblemById('two-sum')!
    const attacks = [
      'import socket\ndef two_sum(n, t): return socket.gethostname()',
      'import urllib.request\ndef two_sum(n, t): return urllib.request.urlopen("https://example.com")',
      'import subprocess\ndef two_sum(n, t): return subprocess.check_output(["whoami"])',
      'def two_sum(n, t):\n    open("evil.txt", "w").write("pwn")\n    return []',
      'def two_sum(n, t):\n    m = __import__("socket")\n    return []',
    ]

    for (const code of attacks) {
      const res = await runner.executeTests({
        code,
        functionName: twoSum.functionName,
        testCases: twoSum.testCases,
        timeoutMs: 2000,
      })
      expect(res.passed).toBe(false)
      expect(res.securityRejected).toBe(true)
    }
  }, 15000)

  it('contains infinite loops, caps excessive output, and leaves zero state between runs', async () => {
    const twoSum = getDsaProblemById('two-sum')!

    const infRes = await runner.executeTests({
      code: 'def two_sum(n, t):\n    while True:\n        pass\n',
      functionName: 'two_sum',
      testCases: twoSum.testCases,
      timeoutMs: 600,
    })
    expect(infRes.passed).toBe(false)
    expect(infRes.timedOut).toBe(true)

    const spamRes = await runner.executeTests({
      code: 'def two_sum(n, t):\n    print("X" * 200000)\n    return [0, 1]\n',
      functionName: 'two_sum',
      testCases: [twoSum.testCases[0]!],
      timeoutMs: 2000,
    })
    expect(spamRes.stdout.length).toBeLessThanOrEqual(4096)

    // Run 1 defines global; Run 2 must not see it
    await runner.executeTests({
      code: 'SECRET_STATE = 99\ndef two_sum(n, t): return [0, 1]\n',
      functionName: 'two_sum',
      testCases: [twoSum.testCases[0]!],
      timeoutMs: 2000,
    })
    const run2 = await runner.executeTests({
      code: 'def two_sum(n, t): return [SECRET_STATE, 1]\n',
      functionName: 'two_sum',
      testCases: [twoSum.testCases[0]!],
      timeoutMs: 2000,
    })
    expect(run2.passed).toBe(false)
    expect(run2.results[0]?.error).toContain('NameError')
  }, 15000)

  it('distinguishes correct optimal vs correct inefficient O(n^2) Two Sum and coaches optimization', async () => {
    const twoSum = getDsaProblemById('two-sum')!

    const ineffExec = await runner.executeTests({
      code: twoSum.inefficientSolutionPython!,
      functionName: twoSum.functionName,
      testCases: twoSum.testCases,
      timeoutMs: 2000,
    })
    expect(ineffExec.passed).toBe(true)

    const coachIneff = await analyzeSolutionAndCoach({
      problem: twoSum,
      code: twoSum.inefficientSolutionPython!,
      execResult: ineffExec,
      runScalingBench: true,
    })
    expect(coachIneff.optimizationRecommended).toBe(true)
    expect(coachIneff.mentorFeedback).toContain('functionally correct')
    expect(coachIneff.complexity.disclaimer).toContain('not a formal asymptotic proof')

    const optExec = await runner.executeTests({
      code: twoSum.referenceSolutionPython,
      functionName: twoSum.functionName,
      testCases: twoSum.testCases,
      timeoutMs: 2000,
    })
    const coachOpt = await analyzeSolutionAndCoach({
      problem: twoSum,
      code: twoSum.referenceSolutionPython,
      execResult: optExec,
      runScalingBench: true,
    })
    expect(coachOpt.optimizationRecommended).toBe(false)
  }, 20000)
})
