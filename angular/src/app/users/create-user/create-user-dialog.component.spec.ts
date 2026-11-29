import { provideExperimentalZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { AppSessionService } from '@shared/session/app-session.service';
import {
    CreateUserDto,
    RoleDtoListResultDto,
    UserDto,
    UserServiceProxy,
} from '@shared/service-proxies/service-proxies';
import { LocalizationService, NotifyService } from 'abp-ng2-module';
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

function editInput(form: HTMLFormElement, field: string, value: string) {
    const input = form.querySelector<HTMLInputElement>(`input[name="${field}"]`);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('CreateUserDialogComponent', () => {
    const values = {
        name: 'Ada',
        surname: 'Lovelace',
        userName: 'test-user',
        password: 'Example42',
        confirmPassword: 'Example42',
        emailAddress: 'test-user@example.test',
    };
    let users: jasmine.SpyObj<UserServiceProxy>;
    let modal: jasmine.SpyObj<BsModalRef>;
    let notify: jasmine.SpyObj<NotifyService>;
    let fixture: ComponentFixture<CreateUserDialogComponent>;
    let form: HTMLFormElement;
    let ngForm: NgForm;

    beforeEach(async () => {
        const roles = new Subject<RoleDtoListResultDto>();
        users = jasmine.createSpyObj<UserServiceProxy>('UserServiceProxy', ['getRoles', 'create']);
        users.getRoles.and.returnValue(roles);
        modal = jasmine.createSpyObj<BsModalRef>('BsModalRef', ['hide']);
        notify = jasmine.createSpyObj<NotifyService>('NotifyService', ['info']);

        await TestBed.configureTestingModule({
            imports: [CreateUserDialogComponent],
            providers: [
                provideExperimentalZonelessChangeDetection(),
                { provide: UserServiceProxy, useValue: users },
                { provide: BsModalRef, useValue: modal },
                { provide: NotifyService, useValue: notify },
                { provide: AppSessionService, useValue: {} },
                { provide: LocalizationService, useValue: { localize: (key: string) => key } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateUserDialogComponent);
        await fixture.whenStable();
        const formDebug = fixture.debugElement.query(By.directive(NgForm));
        form = formDebug.nativeElement;
        ngForm = formDebug.injector.get(NgForm);

        expect(users.getRoles).toHaveBeenCalledTimes(1);
        expect(roles.observed).toBeTrue();
        roles.next(RoleDtoListResultDto.fromJS({ items: [{ id: 1, name: 'Reader', normalizedName: 'READER' }] }));
        roles.complete();
        await fixture.whenStable();
        expect(form.querySelector('label[for="role_0"]')?.textContent.trim()).toBe('Reader');

        for (const [field, value] of Object.entries(values)) {
            editInput(form, field, value);
        }

        await fixture.whenStable();
    });

    it('restores the original form footer after an asynchronous create error', async () => {
        const createResult = new Subject<UserDto>();
        users.create.and.returnValue(createResult);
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

    it('saves once after correcting the user name and retrying', async () => {
        const firstResult = new Subject<UserDto>();
        const retryResult = new Subject<UserDto>();
        const requests: CreateUserDto[] = [];
        users.create.and.callFake((user) => {
            requests.push(user.clone());
            return requests.length === 1 ? firstResult : retryResult;
        });
        const onSave = jasmine.createSpy('onSave');
        fixture.componentInstance.onSave.subscribe(onSave);

        form.querySelector<HTMLInputElement>('#role_0').click();
        form.querySelector<HTMLInputElement>('#isActive').click();
        await fixture.whenStable();
        expect(ngForm.valid).toBeTrue();
        const originalInputs = readInputs(form);

        footerButtons(form).save.click();
        await fixture.whenStable();
        expect(firstResult.observed).toBeTrue();

        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        firstResult.error(new Error('user name already exists'));
        await fixture.whenStable();

        expect(form.isConnected).toBeTrue();
        expect(fixture.nativeElement.querySelector('form')).toBe(form);
        const inputsAfterError = readInputs(form);
        expect(inputsAfterError).toEqual(originalInputs);
        inputsAfterError.forEach(({ input }, index) => expect(input).toBe(originalInputs[index].input));
        expect(users.create).toHaveBeenCalledTimes(1);
        expect(notify.info).not.toHaveBeenCalled();
        expect(modal.hide).not.toHaveBeenCalled();
        expect(onSave).not.toHaveBeenCalled();

        const correctedUserName = 'test-user-corrected';
        editInput(form, 'userName', correctedUserName);
        await fixture.whenStable();
        footerButtons(form).save.click();
        await fixture.whenStable();

        const firstRequest = CreateUserDto.fromJS({
            userName: values.userName,
            name: values.name,
            surname: values.surname,
            emailAddress: values.emailAddress,
            isActive: false,
            roleNames: ['READER'],
            password: values.password,
        });
        expect(users.create).toHaveBeenCalledTimes(2);
        expect(requests).toEqual([
            firstRequest,
            CreateUserDto.fromJS({ ...firstRequest, userName: correctedUserName }),
        ]);
        expect(retryResult.observed).toBeTrue();
        expect(notify.info).not.toHaveBeenCalled();
        expect(modal.hide).not.toHaveBeenCalled();
        expect(onSave).not.toHaveBeenCalled();

        retryResult.next(UserDto.fromJS({ id: 2, userName: correctedUserName }));
        retryResult.complete();
        await fixture.whenStable();
        expect(users.create).toHaveBeenCalledTimes(2);
        expect(notify.info).toHaveBeenCalledOnceWith('SavedSuccessfully');
        expect(modal.hide).toHaveBeenCalledTimes(1);
        expect(onSave).toHaveBeenCalledTimes(1);
    });
});
