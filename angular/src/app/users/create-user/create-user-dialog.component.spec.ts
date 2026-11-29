import { provideExperimentalZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { AppSessionService } from '@shared/session/app-session.service';
import { RoleDtoListResultDto, UserDto, UserServiceProxy } from '@shared/service-proxies/service-proxies';
import { LocalizationService } from 'abp-ng2-module';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { Subject } from 'rxjs';
import { CreateUserDialogComponent } from './create-user-dialog.component';

function footerButtons(form: HTMLFormElement) {
    return {
        save: form.querySelector<HTMLButtonElement>('abp-modal-footer button[type="submit"]'),
        cancel: form.querySelector<HTMLButtonElement>('abp-modal-footer button[type="button"]'),
    };
}

function readInputs(form: HTMLFormElement) {
    return Array.from(form.querySelectorAll('input'), (input) => ({
        input,
        value: input.value,
        checked: input.checked,
    }));
}

describe('CreateUserDialogComponent', () => {
    it('restores the original form footer after an asynchronous create error', async () => {
        const roles = new Subject<RoleDtoListResultDto>();
        const createResult = new Subject<UserDto>();
        const users = jasmine.createSpyObj<UserServiceProxy>('UserServiceProxy', ['getRoles', 'create']);
        users.getRoles.and.returnValue(roles);
        users.create.and.returnValue(createResult);
        const modal = jasmine.createSpyObj<BsModalRef>('BsModalRef', ['hide']);

        await TestBed.configureTestingModule({
            imports: [CreateUserDialogComponent],
            providers: [
                provideExperimentalZonelessChangeDetection(),
                { provide: UserServiceProxy, useValue: users },
                { provide: BsModalRef, useValue: modal },
                { provide: AppSessionService, useValue: {} },
                { provide: LocalizationService, useValue: { localize: (key: string) => key } },
            ],
        }).compileComponents();

        const fixture = TestBed.createComponent(CreateUserDialogComponent);
        await fixture.whenStable();
        const formDebug = fixture.debugElement.query(By.directive(NgForm));
        const form: HTMLFormElement = formDebug.nativeElement;
        const ngForm = formDebug.injector.get(NgForm);

        expect(users.getRoles).toHaveBeenCalledTimes(1);
        expect(roles.observed).toBeTrue();
        roles.next(RoleDtoListResultDto.fromJS({ items: [{ id: 1, name: 'Reader', normalizedName: 'READER' }] }));
        roles.complete();
        await fixture.whenStable();
        expect(form.querySelector('label[for="role_0"]')?.textContent.trim()).toBe('Reader');

        const values = {
            name: 'Ada',
            surname: 'Lovelace',
            userName: 'test-user',
            password: 'Example42',
            confirmPassword: 'Example42',
            emailAddress: 'test-user@example.test',
        };
        for (const [field, value] of Object.entries(values)) {
            const input = form.querySelector<HTMLInputElement>(`input[name="${field}"]`);
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }

        await fixture.whenStable();
        const originalInputs = readInputs(form);
        const ready = footerButtons(form);
        expect(form.isConnected).toBeTrue();
        expect(ngForm.valid).toBeTrue();
        expect(ready.save?.disabled).withContext('Save before submission').toBeFalse();
        expect(ready.cancel?.disabled).withContext('Cancel before submission').toBeFalse();
        expect(users.create).not.toHaveBeenCalled();

        ready.save.click();
        await fixture.whenStable();
        const pending = footerButtons(form);
        expect(users.create).toHaveBeenCalledOnceWith(jasmine.objectContaining({ userName: values.userName }));
        expect(createResult.observed).withContext('create response still pending').toBeTrue();
        expect(pending.save?.disabled).withContext('Save while create is pending').toBeTrue();
        expect(pending.cancel?.disabled).withContext('Cancel while create is pending').toBeTrue();

        // 响应在提交渲染完成后的独立任务返回，观察生产回调触发的视图变化。
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        createResult.error(new Error('create failed'));
        await fixture.whenStable();
        const renderedFooter = footerButtons(form);
        const afterError = {
            connected: form.isConnected,
            renderedForm: fixture.nativeElement.querySelector('form'),
            inputs: readInputs(form),
            saveDisabled: renderedFooter.save?.disabled,
            cancelDisabled: renderedFooter.cancel?.disabled,
        };

        expect(afterError.connected).toBeTrue();
        expect(afterError.renderedForm).toBe(form);
        expect(afterError.inputs.length).toBe(originalInputs.length);
        afterError.inputs.forEach((current, index) => {
            const original = originalInputs[index];
            expect(current.input).toBe(original.input);
            expect(current.value).toBe(original.value);
            expect(current.checked).toBe(original.checked);
        });
        expect(afterError.saveDisabled).withContext('Save in the original form after create failed').toBeFalse();
        expect(afterError.cancelDisabled).withContext('Cancel in the original form after create failed').toBeFalse();
        expect(users.create).toHaveBeenCalledTimes(1);
        expect(modal.hide).not.toHaveBeenCalled();
    });
});
