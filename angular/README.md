# AbpProjectNameTemplate

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 1.0.0-beta.31.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The app will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive/pipe/service/class/module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory. Use the `-prod` flag for a production build.

## Running unit tests

在 `angular/` 目录使用 Node.js `22.22.0` 和 Yarn Classic `1.22.22` 冻结安装依赖。将 `CHROME_BIN` 指向本机 Chrome 可执行文件，macOS ARM64 上已用 Chrome for Testing `158.0.8127.88` 验证。

```sh
yarn --no-default-rc install --frozen-lockfile --non-interactive
CHROME_BIN="/path/to/chrome" yarn --no-default-rc test --watch=false --browsers=ChromeHeadless
```

Karma 日志中的 `JASMINE_SPEC` 记录每个用例的全名与状态，`KARMA_RUN` 记录同次运行的汇总。创建用户页脚回归使用受控的异步服务响应，可以单独运行组件测试，无需启动 Web.Host 或 SQL Server。

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via [Protractor](http://www.protractortest.org/).
Before running the tests make sure you are serving the app via `ng serve`.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI README](https://github.com/angular/angular-cli/blob/master/README.md).
