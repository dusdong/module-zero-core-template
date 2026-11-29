// Karma configuration file, see link for more information
// https://karma-runner.github.io/0.13/config/configuration-file.html

const chromeLauncher = require('karma-chrome-launcher');

function JasmineResultsReporter(baseReporterDecorator) {
    baseReporterDecorator(this);

    this.onSpecComplete = (browser, result) => {
        const { id, fullName, skipped, success } = result;
        const status = skipped ? 'skipped' : success ? 'passed' : 'failed';
        this.write('\nJASMINE_SPEC %s\n', JSON.stringify({ browser: browser.name, id, fullName, status }));
    };

    this.onRunComplete = (_browsers, results) => {
        const executed = results.success + results.failed;
        this.write('\nKARMA_RUN %s\n', JSON.stringify({ executed, ...results }));
    };
}

JasmineResultsReporter.$inject = ['baseReporterDecorator'];

module.exports = function (config) {
    config.set({
        basePath: '',
        frameworks: ['jasmine', '@angular-devkit/build-angular'],
        plugins: [
            require('karma-jasmine'),
            { ...chromeLauncher, 'launcher:ChromeHeadlessBase': chromeLauncher['launcher:ChromeHeadless'] },
            require('karma-coverage-istanbul-reporter'),
            require('@angular-devkit/build-angular/plugins/karma'),
            { 'reporter:jasmine-results': ['type', JasmineResultsReporter] },
        ],
        files: [],
        preprocessors: {},
        mime: {
            'text/x-typescript': ['ts', 'tsx'],
        },
        coverageIstanbulReporter: {
            dir: require('path').join(__dirname, 'coverage'),
            reports: ['html', 'lcovonly'],
            fixWebpackSourcePaths: true,
        },
        angularCli: {
            config: './.angular-cli.json',
            environment: 'dev',
        },
        reporters:
            config.angularCli && config.angularCli.codeCoverage
                ? ['progress', 'jasmine-results', 'coverage-istanbul']
                : ['progress', 'jasmine-results'],
        port: 9876,
        colors: true,
        logLevel: config.LOG_INFO,
        autoWatch: true,
        browsers: ['Chrome'],
        // macOS 无头运行使用临时钥匙串，避免等待系统钥匙串交互。
        customLaunchers:
            process.platform === 'darwin'
                ? { ChromeHeadless: { base: 'ChromeHeadlessBase', flags: ['--use-mock-keychain'] } }
                : {},
        singleRun: false,
    });
};
