# AbpProjectNameTemplate

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 1.0.0-beta.31.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The app will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive/pipe/service/class/module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory. Use the `-prod` flag for a production build.

## Running unit tests

在普通模板克隆的 `angular/` 目录使用 Node.js `22.22.0` 和 Yarn Classic `1.22.22`。将 `CHROME_BIN` 指向 Chrome for Testing `158.0.8127.88` 的可执行文件。macOS ARM64 作业使用官方 ZIP，SHA-256 为 `6caf16b007aafaf6d4a4db252262be8ebbf0d91a2af005257e388996dbe463d6`。[浏览器发行清单](https://googlechromelabs.github.io/chrome-for-testing/158.0.8127.88.json)

```sh
export CHROME_BIN="/path/to/chrome"
export CI=true NO_COLOR=1 FORCE_COLOR=0 YARN_IGNORE_PATH=1
karma_work=$(mktemp -d "${TMPDIR:-/tmp}/template-karma.XXXXXXXX")
(
    set -e
    yarn --no-default-rc install --frozen-lockfile --non-interactive --cache-folder "$karma_work/cache"
    node --test ../.github/scripts/verify-angular-karma.test.cjs
    log="$karma_work/karma.log"
    if yarn --no-default-rc test --watch=false --browsers=ChromeHeadless > "$log" 2>&1; then
        test_exit=0
    else
        test_exit=$?
    fi
    printf 'Karma 日志：%s\n' "$log"
    cat "$log"
    node ../.github/scripts/verify-angular-karma.cjs "$log" "$test_exit"
)
```

模板的 [Angular Karma 工作流](../.github/workflows/verify-angular-karma.yml) 在相关变更推送到 `master` 或提交给 `master` 的 PR 时运行同一完整套件。推送检查 `push_after`，PR 同时给出 `pr_head_sha` 和受测的 `pr_merge_sha`，两类回执均记录实际 `checkout_sha`、锁摘要和工具版本。

运行失败时，可从作业日志或 `angular-karma-log` 归档查看原始输出和 test 退出码。`JASMINE_SPEC` 给出逐例全名与状态，紧邻失败用例的断言输出指出失败位置。`KARMA_RUN` 给出同次运行汇总，`KARMA_VERIFY` 显示判定入口实际读到的结果。应用创建、新建用户错误后页脚恢复、新建用户改名重试、编辑用户重名后改名重试和直接取消共五例，须各通过一次，其余用例一并计入全套。

两个编辑用例分别从原表单提交角色变更。更新因重名失败后，都核对原表单仍显示重名和仅 B，保存及取消按钮恢复可用。改名重试用例只改用户名，第二次更新成功后发出一次成功通知、关闭一次并触发一次保存事件。取消用例直接点击原表单的页脚 Cancel 一次，只触发一次关闭。点击前后都核对唯一一次更新的参数快照为原用户 ID、重名和仅 B，成功通知与保存事件均为零。组件用例使用受控的服务响应，无需启动 Web.Host 或 SQL Server。

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via [Protractor](http://www.protractortest.org/).
Before running the tests make sure you are serving the app via `ng serve`.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI README](https://github.com/angular/angular-cli/blob/master/README.md).
