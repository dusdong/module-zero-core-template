const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');

const application = 'AppComponent should create the app';
const footer = 'CreateUserDialogComponent restores the original form footer after an asynchronous create error';
const retry = 'CreateUserDialogComponent saves once after correcting the user name and retrying';
const editRecovery =
    'EditUserDialogComponent restores the original form after a duplicate user name and saves the same user on retry';
const editCancel = 'EditUserDialogComponent cancels from the original form after a duplicate user name without saving';
const additionalSpec = 'AnotherComponent should run as part of the full suite';
const browser = 'Chrome Headless 158.0.0.0 (Mac OS 10.15.7)';
const beforeEditCancel = [footer, retry, editRecovery, application].map((fullName) => ({
    browser,
    fullName,
    status: 'passed',
}));
const cancelSpec = { browser, fullName: editCancel, status: 'passed' };
const passingSpecs = [...beforeEditCancel, cancelSpec];

function report(specs, overrides) {
    const success = specs.filter(({ status }) => status === 'passed').length;
    const failed = specs.filter(({ status }) => status === 'failed').length;
    const skipped = specs.filter(({ status }) => status === 'skipped').length;
    return {
        executed: success + failed,
        success,
        failed,
        skipped,
        error: false,
        disconnected: false,
        exitCode: 0,
        ...overrides,
    };
}

function runVerifier(t, specs, summary = report(specs), exitCode = 0, trailingLine = '') {
    const dir = mkdtempSync(join(tmpdir(), 'karma-verifier-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const log = join(dir, 'karma.log');
    const records = specs.map((spec, index) => `JASMINE_SPEC ${JSON.stringify({ ...spec, id: `spec${index}` })}`);
    if (summary !== null) {
        records.push(`KARMA_RUN ${JSON.stringify(summary)}`);
    }
    writeFileSync(log, ['Chrome 启动', ...records, trailingLine].join('\r\n'));
    const result = spawnSync(process.execPath, [join(__dirname, 'verify-angular-karma.cjs'), log, String(exitCode)], {
        encoding: 'utf8',
    });
    const summaryLine = result.stdout.split('\n').find((line) => line.startsWith('KARMA_VERIFY '));
    assert.ok(summaryLine, result.error ?? result.stderr);
    const actual = JSON.parse(summaryLine.slice('KARMA_VERIFY '.length));
    assert.equal(actual.discovered, specs.length);
    assert.equal(actual.testExitCode, exitCode);
    return { ...result, actual };
}

test('五项关键用例乱序执行，每项恰好通过一次', (t) => {
    const result = runVerifier(t, passingSpecs);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.actual.passed, 5);
    assert.deepEqual(
        result.actual.required.map(({ fullName }) => fullName),
        [application, footer, retry, editRecovery, editCancel]
    );
    assert.ok(result.actual.required.every(({ statuses }) => statuses.length === 1 && statuses[0] === 'passed'));
});

test('未来新增用例纳入全套成功计数', (t) => {
    const result = runVerifier(t, [...passingSpecs, { browser, fullName: additionalSpec, status: 'passed' }]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.actual.passed, 6);
});

const cases = [
    {
        name: '缺少创建改名重试',
        specs: passingSpecs.filter(({ fullName }) => fullName !== retry),
        error: /retrying（发现 0 项/,
    },
    {
        name: '原有三例通过，缺少编辑重名恢复',
        specs: beforeEditCancel.filter(({ fullName }) => fullName !== editRecovery),
        error: /saves the same user on retry（发现 0 项/,
    },
    {
        name: '原有四例通过，缺少编辑取消',
        specs: beforeEditCancel,
        error: /without saving（发现 0 项/,
    },
    {
        name: '编辑取消用例重复',
        specs: [...passingSpecs, cancelSpec],
        error: /without saving（发现 2 项：passed, passed/,
    },
    {
        name: '编辑取消用例被跳过',
        specs: [...beforeEditCancel, { ...cancelSpec, status: 'skipped' }],
        error: /without saving（发现 1 项：skipped/,
    },
    {
        name: '编辑取消用例失败',
        specs: [...beforeEditCancel, { ...cancelSpec, status: 'failed' }],
        error: /without saving（发现 1 项：failed/,
    },
    { name: '关键用例重复', specs: [...passingSpecs, passingSpecs[0]], error: /create error（发现 2 项/ },
    {
        name: '页脚用例失败',
        specs: [{ ...passingSpecs[0], status: 'failed' }, ...passingSpecs.slice(1)],
        error: /create error（发现 1 项：failed/,
    },
    {
        name: '其余用例失败',
        specs: [...passingSpecs, { browser, fullName: additionalSpec, status: 'failed' }],
        error: /完整套件含失败/,
    },
    {
        name: '关键用例跳过',
        specs: [passingSpecs[0], { ...passingSpecs[1], status: 'skipped' }, ...passingSpecs.slice(2)],
        error: /retrying（发现 1 项：skipped/,
    },
    { name: '浏览器断连', summary: report(passingSpecs, { disconnected: true }), error: /断连/ },
    { name: '浏览器报错', summary: report(passingSpecs, { error: true }), error: /浏览器错误/ },
    { name: '缺少汇总', summary: null, error: /实际发现 0 份/ },
    { name: '汇总计数与明细不一致', summary: report(passingSpecs, { success: 6, executed: 6 }), error: /不一致/ },
    { name: '截断汇总', summary: null, trailing: 'KARMA_RUN {', error: /KARMA_RUN 无法解析/ },
    { name: '汇总重复', trailing: `KARMA_RUN ${JSON.stringify(report(passingSpecs))}`, error: /实际发现 2 份/ },
    { name: '零用例', specs: [], error: /实际发现 0 个/ },
    { name: '非零 test 退出传递到作业', exit: 17, error: /test 退出码为 17/ },
];

for (const { name, specs = passingSpecs, summary, exit = 0, trailing, error } of cases) {
    test(name, (t) => {
        const result = runVerifier(t, specs, summary, exit, trailing);
        assert.equal(result.status, exit || 1, result.stderr);
        assert.match(result.stderr, error);
    });
}
