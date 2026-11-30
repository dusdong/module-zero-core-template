const { readFileSync } = require('node:fs');

const requiredSpecs = [
    'AppComponent should create the app',
    'CreateUserDialogComponent restores the original form footer after an asynchronous create error',
    'CreateUserDialogComponent saves once after correcting the user name and retrying',
    'EditUserDialogComponent restores the original form after a duplicate user name and saves the same user on retry',
    'EditUserDialogComponent cancels from the original form after a duplicate user name without saving',
];
const statusCounts = { passed: 0, failed: 0, skipped: 0 };
const specs = [];
const summaries = [];
const errors = [];

const [, , logPath, status] = process.argv;
if (process.argv.length !== 4 || !/^\d{1,3}$/.test(status) || Number(status) > 255) {
    console.error('用法：node .github/scripts/verify-angular-karma.cjs <Karma 日志> <test 退出码>');
    process.exit(1);
}

const testExitCode = Number(status);
for (const [index, line] of readFileSync(logPath, 'utf8')
    .split(/[\r\n]+/)
    .entries()) {
    const record = /^(JASMINE_SPEC|KARMA_RUN)(?:\s+(.*))?$/.exec(line.trim());
    if (!record) {
        continue;
    }
    const [, marker, json] = record;
    try {
        const value = JSON.parse(json);
        if (marker === 'KARMA_RUN') {
            summaries.push(value);
        } else if (
            typeof value?.browser === 'string' &&
            value.browser.startsWith('Chrome Headless ') &&
            typeof value.fullName === 'string' &&
            value.fullName.trim() &&
            Object.hasOwn(statusCounts, value.status)
        ) {
            specs.push(value);
            statusCounts[value.status]++;
        } else {
            errors.push(`第 ${index + 1} 条日志的 JASMINE_SPEC 字段无效`);
        }
    } catch (error) {
        errors.push(`第 ${index + 1} 条日志的 ${marker} 无法解析：${error.message}`);
    }
}

const required = requiredSpecs.map((fullName) => ({
    fullName,
    statuses: specs.filter((spec) => spec.fullName === fullName).map((spec) => spec.status),
}));
for (const { fullName, statuses } of required) {
    if (statuses.length !== 1 || statuses[0] !== 'passed') {
        errors.push(`关键用例应恰好通过一次：${fullName}（发现 ${statuses.length} 项：${statuses.join(', ')}）`);
    }
}

const browsers = [...new Set(specs.map((spec) => spec.browser))];
if (browsers.length !== 1) {
    errors.push(`应有一个 Chrome Headless 浏览器的逐例结果，实际发现 ${browsers.length} 个`);
}

const [summary] = summaries;
if (summaries.length !== 1) {
    errors.push(`应有一份 KARMA_RUN，实际发现 ${summaries.length} 份`);
} else if (
    summary?.executed !== statusCounts.passed + statusCounts.failed ||
    summary.success !== statusCounts.passed ||
    summary.failed !== statusCounts.failed ||
    summary.skipped !== statusCounts.skipped
) {
    errors.push('KARMA_RUN 的执行数或状态计数与 JASMINE_SPEC 不一致');
}

if (statusCounts.failed || statusCounts.skipped) {
    errors.push('完整套件含失败或跳过用例');
}
if (summary && (summary.error !== false || summary.disconnected !== false || summary.exitCode !== 0)) {
    errors.push('KARMA_RUN 含浏览器错误、断连、非零退出或缺失的运行状态');
}
if (testExitCode !== 0) {
    errors.push(`test 退出码为 ${testExitCode}`);
}

console.log(
    `KARMA_VERIFY ${JSON.stringify({
        testExitCode,
        browsers,
        discovered: specs.length,
        ...statusCounts,
        required,
        summaries,
    })}`
);
for (const error of errors) {
    console.error(error);
}
process.exitCode = testExitCode || (errors.length ? 1 : 0);
