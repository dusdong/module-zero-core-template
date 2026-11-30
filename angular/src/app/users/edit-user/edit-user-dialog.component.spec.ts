import { provideExperimentalZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RoleDtoListResultDto, UserDto, UserServiceProxy } from '@shared/service-proxies/service-proxies';
import { AppSessionService } from '@shared/session/app-session.service';
import { LocalizationService, NotifyService } from 'abp-ng2-module';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { Subject } from 'rxjs';
import { EditUserDialogComponent } from './edit-user-dialog.component';

function footerButtons(form: HTMLFormElement) {
    return {
        save: form.querySelector<HTMLButtonElement>('abp-modal-footer button[type="submit"]'),
        cancel: form.querySelector<HTMLButtonElement>('abp-modal-footer button[type="button"]'),
    };
}

function readFields(form: HTMLFormElement) {
    return Array.from(form.querySelectorAll<HTMLInputElement>('input[name]'), ({ name, value, checked }) => ({
        name,
        value,
        checked,
    }));
}

function readRoles(form: HTMLFormElement, panelIndex: number) {
    const panel = form.querySelectorAll('[role="tabpanel"]')[panelIndex];
    return Array.from(panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'), (input) => ({
        input,
        name: input.labels?.[0]?.textContent.trim(),
        checked: input.checked,
    }));
}

function editUserName(form: HTMLFormElement, value: string) {
    const input = form.querySelector<HTMLInputElement>('input[name="userName"]');
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('EditUserDialogComponent', () => {
    const duplicateUserName = 'occupied-user';

    async function submitDuplicateUserName() {
        const original = UserDto.fromJS({
            id: 42,
            userName: 'original-user',
            name: 'Ada',
            surname: 'Lovelace',
            emailAddress: 'existing-user@example.test',
            isActive: true,
            roleNames: ['ROLE_A'],
        });
        const getResult = new Subject<UserDto>();
        const rolesResult = new Subject<RoleDtoListResultDto>();
        const firstResult = new Subject<UserDto>();
        const retryResult = new Subject<UserDto>();
        const requests: UserDto[] = [];
        const users = jasmine.createSpyObj<UserServiceProxy>('UserServiceProxy', ['get', 'getRoles', 'update']);
        users.get.and.returnValue(getResult);
        users.getRoles.and.returnValue(rolesResult);
        users.update.and.callFake((user) => {
            requests.push(user.clone());
            return requests.length === 1 ? firstResult : retryResult;
        });
        const modal = jasmine.createSpyObj<BsModalRef>('BsModalRef', ['hide']);
        const notify = jasmine.createSpyObj<NotifyService>('NotifyService', ['info']);
        const onSave = jasmine.createSpy('onSave');

        await TestBed.configureTestingModule({
            imports: [EditUserDialogComponent],
            providers: [
                provideExperimentalZonelessChangeDetection(),
                { provide: UserServiceProxy, useValue: users },
                { provide: BsModalRef, useValue: modal },
                { provide: NotifyService, useValue: notify },
                { provide: AppSessionService, useValue: {} },
                { provide: LocalizationService, useValue: { localize: (key: string) => key } },
            ],
        }).compileComponents();

        const fixture = TestBed.createComponent(EditUserDialogComponent);
        fixture.componentInstance.id = original.id;
        fixture.componentInstance.onSave.subscribe(onSave);
        await fixture.whenStable();

        expect(users.get).toHaveBeenCalledOnceWith(original.id);
        expect(getResult.observed).toBeTrue();
        expect(users.getRoles).not.toHaveBeenCalled();
        getResult.next(original.clone());
        getResult.complete();
        expect(users.getRoles).toHaveBeenCalledTimes(1);
        expect(rolesResult.observed).toBeTrue();
        rolesResult.next(
            RoleDtoListResultDto.fromJS({
                items: [
                    { id: 1, name: 'Role A', normalizedName: 'ROLE_A' },
                    { id: 2, name: 'Role B', normalizedName: 'ROLE_B' },
                ],
            })
        );
        rolesResult.complete();
        await fixture.whenStable();

        const root: HTMLElement = fixture.nativeElement;
        const form = root.querySelector('form');
        const tabs = Array.from(form.querySelectorAll<HTMLAnchorElement>('a[role="tab"]'));
        const rolesTab = tabs.find((tab) => tab.textContent.trim() === 'UserRoles');
        const detailsTab = tabs.find((tab) => tab.textContent.trim() === 'UserDetails');
        const rolesPanelIndex = tabs.indexOf(rolesTab);
        const initialRoles = readRoles(form, rolesPanelIndex);
        expect(form.isConnected).toBeTrue();
        expect(form.querySelector<HTMLInputElement>('input[name="userName"]').value).toBe(original.userName);
        expect(initialRoles.map(({ name, checked }) => ({ name, checked }))).toEqual([
            { name: 'Role A', checked: true },
            { name: 'Role B', checked: false },
        ]);

        rolesTab.click();
        await fixture.whenStable();
        initialRoles.find(({ name }) => name === 'Role A').input.click();
        initialRoles.find(({ name }) => name === 'Role B').input.click();
        detailsTab.click();
        editUserName(form, duplicateUserName);
        await fixture.whenStable();

        const submittedFields = readFields(form);
        const ready = footerButtons(form);
        expect(ready.save.disabled).withContext('Save before submission').toBeFalse();
        expect(ready.cancel.disabled).withContext('Cancel before submission').toBeFalse();
        expect(users.update).not.toHaveBeenCalled();
        ready.save.click();
        await fixture.whenStable();

        const pending = footerButtons(form);
        expect(users.update).toHaveBeenCalledTimes(1);
        expect(firstResult.observed).withContext('first update response still pending').toBeTrue();
        expect(pending.save.disabled).withContext('Save while first update is pending').toBeTrue();
        expect(pending.cancel.disabled).withContext('Cancel while first update is pending').toBeTrue();

        // 在提交渲染完成后的独立任务回送错误，只等待 Angular 已调度的变化。
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        firstResult.error(new Error('user name already exists'));
        await fixture.whenStable();
        const renderedFooter = footerButtons(form);
        const afterError = {
            connected: form.isConnected,
            renderedForm: root.querySelector('form'),
            fields: readFields(form),
            roles: readRoles(form, rolesPanelIndex).map(({ name, checked }) => ({ name, checked })),
            saveDisabled: renderedFooter.save.disabled,
            cancelDisabled: renderedFooter.cancel.disabled,
        };

        expect(afterError.connected).toBeTrue();
        expect(afterError.renderedForm).toBe(form);
        expect(afterError.fields).toEqual(submittedFields);
        expect(afterError.roles).toEqual([
            { name: 'Role A', checked: false },
            { name: 'Role B', checked: true },
        ]);
        expect(afterError.saveDisabled).withContext('Save in the original form after update failed').toBeFalse();
        expect(afterError.cancelDisabled).withContext('Cancel in the original form after update failed').toBeFalse();
        expect(users.update).toHaveBeenCalledTimes(1);
        expect(notify.info).not.toHaveBeenCalled();
        expect(modal.hide).not.toHaveBeenCalled();
        expect(onSave).not.toHaveBeenCalled();

        return {
            fixture,
            form,
            original,
            requests,
            retryResult,
            users,
            notify,
            modal,
            onSave,
            cancel: renderedFooter.cancel,
        };
    }

    it('restores the original form after a duplicate user name and saves the same user on retry', async () => {
        const { fixture, form, original, requests, retryResult, users, notify, modal, onSave } =
            await submitDuplicateUserName();
        const correctedUserName = 'corrected-user';

        editUserName(form, correctedUserName);
        await fixture.whenStable();
        expect(users.update)
            .withContext('after correcting the user name, before clicking Save')
            .toHaveBeenCalledTimes(1);
        footerButtons(form).save.click();
        await fixture.whenStable();

        const submittedUser = { ...original, roleNames: ['ROLE_B'] };
        expect(requests).toEqual([
            UserDto.fromJS({ ...submittedUser, userName: duplicateUserName }),
            UserDto.fromJS({ ...submittedUser, userName: correctedUserName }),
        ]);
        expect(users.update).toHaveBeenCalledTimes(2);
        expect(retryResult.observed).withContext('second update response still pending').toBeTrue();
        expect(notify.info).not.toHaveBeenCalled();
        expect(modal.hide).not.toHaveBeenCalled();
        expect(onSave).not.toHaveBeenCalled();

        retryResult.next(UserDto.fromJS({ ...submittedUser, userName: correctedUserName }));
        retryResult.complete();
        await fixture.whenStable();
        expect(users.update).toHaveBeenCalledTimes(2);
        expect(notify.info).toHaveBeenCalledOnceWith('SavedSuccessfully');
        expect(modal.hide).toHaveBeenCalledTimes(1);
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it('cancels from the original form after a duplicate user name without saving', async () => {
        const { fixture, form, original, requests, users, notify, modal, onSave, cancel } =
            await submitDuplicateUserName();
        const rejectedUpdate = UserDto.fromJS({ ...original, userName: duplicateUserName, roleNames: ['ROLE_B'] });
        expect(form.querySelector<HTMLInputElement>('input[name="userName"]').value).toBe(duplicateUserName);
        expect(cancel.textContent.trim()).toBe('Cancel');
        expect(requests).withContext('before clicking Cancel').toEqual([rejectedUpdate]);

        cancel.click();
        await fixture.whenStable();

        expect(modal.hide).toHaveBeenCalledTimes(1);
        expect(users.update).toHaveBeenCalledTimes(1);
        expect(requests).withContext('after clicking Cancel').toEqual([rejectedUpdate]);
        expect(notify.info).not.toHaveBeenCalled();
        expect(onSave).not.toHaveBeenCalled();
    });
});
