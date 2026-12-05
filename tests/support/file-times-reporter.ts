import path from 'node:path';
import type {FullResult, Reporter, TestCase, TestResult} from '@playwright/test/reporter';

const SHOWN_FILES = 15;

export default class FileTimesReporter implements Reporter {
  private readonly times = new Map<string, {readonly runs: number; readonly ms: number}>();

  onTestEnd(test: TestCase, result: TestResult) {
    const file = path.relative(process.cwd(), test.location.file);
    const before = this.times.get(file) ?? {runs: 0, ms: 0};
    this.times.set(file, {runs: before.runs + 1, ms: before.ms + result.duration});
  }

  onEnd(_result: FullResult) {
    const files = [...this.times].sort((a, b) => b[1].ms - a[1].ms).slice(0, SHOWN_FILES);
    if (files.length === 0) return;
    const total = [...this.times.values()].reduce((sum, file) => sum + file.ms, 0);
    const lines = files.map(([file, {runs, ms}]) => `${(ms / 1000).toFixed(1).padStart(7)} s  ${String(runs).padStart(4)} runs  ${file}`);
    console.log(`\nTest time per file, summed over every worker (${(total / 1000).toFixed(1)} s in all):\n${lines.join('\n')}`);
  }

  printsToStdio() {
    return false;
  }
}
