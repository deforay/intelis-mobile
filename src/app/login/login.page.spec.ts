import { of, throwError } from 'rxjs';

import { LoginPage } from './login.page';
import { CrudOperationsService } from '../service/crud/crud-operations.service';

// smoke.spec.ts renders this page with the real module and providers; these cases test login().
describe('LoginPage.login', () => {
  const genericError = 'Could not sign in. Please try again. If the problem continues, contact your system administrator.';
  let page: LoginPage;
  let store: { [key: string]: any };
  let storage: any;
  let loader: any;
  let crud: any;
  let alerts: any;
  let router: any;
  let db: any;
  let bootstrap: any;
  let network: { type: string };

  beforeEach(() => {
    store = { appVersionNumber: '2.1.2' };
    storage = {
      get: jasmine.createSpy('get').and.callFake(async (key: string) => store[key]),
      set: jasmine.createSpy('set').and.callFake(async (key: string, value: any) => { store[key] = value; }),
    };
    loader = jasmine.createSpyObj('LoaderService', ['show', 'hide']);
    loader.show.and.resolveTo();
    loader.hide.and.resolveTo();
    crud = jasmine.createSpyObj('CrudOperationsService', ['postDataWithoutAuthToken', 'alertWithSingleButton']);
    alerts = jasmine.createSpyObj('AlertService', ['presentAlert', 'alertWithSingleButton']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    db = jasmine.createSpyObj('DbService', ['loadSQLFile', 'insertUserDetails']);
    db.loadSQLFile.and.resolveTo();
    bootstrap = jasmine.createSpyObj('BootstrapService', ['start']);
    const events = jasmine.createSpyObj('Events', ['publish']);
    const theme = { getActiveTheme: () => of('red-theme'), setActiveTheme: jasmine.createSpy('setActiveTheme') };
    network = { type: 'wifi' };

    page = new LoginPage(
      null as any, null as any, storage, router, null as any, null as any, loader, crud, events,
      theme as any, alerts, network as any, null as any, db, null as any, bootstrap, null as any, null as any
    );
    spyOn(page, 'getData').and.resolveTo(true);
    page.serverHostFormControl.setValue('https://intelis.example.org');
    page.userNameFormControl.setValue('labuser');
    page.pswdFormControl.setValue('secret123');
  });

  function serverAnswers(body: any) {
    crud.postDataWithoutAuthToken.and.resolveTo(body);
  }

  it('signs in on status 1 and opens the setup screen', async () => {
    serverAnswers({
      status: 1,
      message: 'Login Success',
      timestamp: 1764460800,
      transactionId: 'tx-1',
      data: {
        user: { user_name: 'labuser', user_id: '7', role_name: 'Lab', testing_user: 'no' },
        form: 1,
        api_token: 'token',
        access: { privileges: [] },
      },
    });

    await page.login();

    expect(crud.postDataWithoutAuthToken).toHaveBeenCalledWith('/api/v1.1/user/login.php', {
      userName: 'labuser', password: 'secret123', appVersion: '2.1.2',
    });
    expect(store['isLoggedIn']).toBeTrue();
    expect(bootstrap.start).toHaveBeenCalled();
    expect(loader.hide).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/setup'], { replaceUrl: true });
    expect(alerts.presentAlert).not.toHaveBeenCalled();
  });

  it('shows the server message as sent on status 2 (refused)', async () => {
    serverAnswers({ status: 2, message: 'Login failed. Please contact system administrator.', transactionId: 'tx-2' });

    await page.login();

    expect(loader.hide).toHaveBeenCalled();
    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', 'Login failed. Please contact system administrator.', '');
    expect(router.navigate).not.toHaveBeenCalled();
    expect(store['isLoggedIn']).toBeUndefined();
  });

  it('shows the lockout message as sent on status 2 (locked)', async () => {
    serverAnswers({ status: 2, message: 'Too many failed login attempts. Please try again after 15 minutes.', transactionId: 'tx-3' });

    await page.login();

    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', 'Too many failed login attempts. Please try again after 15 minutes.', '');
  });

  it("shows the message and transaction id on status 'failed' and hides the loader", async () => {
    serverAnswers({ status: 'failed', message: 'userName is required', timestamp: 1764460800, transactionId: 'abc123' });

    await page.login();

    expect(loader.hide).toHaveBeenCalled();
    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', 'userName is required (Reference: abc123)', '');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("falls back to a generic message on status 'failed' with no message", async () => {
    serverAnswers({ status: 'failed', message: '', transactionId: 'abc123' });

    await page.login();

    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', genericError + ' (Reference: abc123)', '');
  });

  it('shows the server message for a status the app does not know', async () => {
    serverAnswers({ status: 9, message: 'Something new', transactionId: 'tx-9' });

    await page.login();

    expect(loader.hide).toHaveBeenCalled();
    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', 'Something new (Reference: tx-9)', '');
  });

  it('shows a generic message for an empty response', async () => {
    serverAnswers(null);

    await page.login();

    expect(loader.hide).toHaveBeenCalled();
    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', genericError, '');
  });

  it('shows the server message on an HTTP error, or a connection message without one', async () => {
    crud.postDataWithoutAuthToken.and.rejectWith({ status: 500, serverMessage: 'Server exploded' });
    await page.login();
    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', 'Server exploded', '');

    crud.postDataWithoutAuthToken.and.rejectWith({ status: 0 });
    await page.login();
    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', 'Could not sign in. Please check your connection and try again.', '');
    expect(loader.hide).toHaveBeenCalledTimes(2);
  });

  it('hides the loader and does not post when the server check fails', async () => {
    (page.getData as jasmine.Spy).and.rejectWith('invalid-server-url');

    await page.login();

    expect(loader.hide).toHaveBeenCalled();
    expect(crud.postDataWithoutAuthToken).not.toHaveBeenCalled();
  });

  it('saves nothing and hides the loader when status 1 comes without its data', async () => {
    serverAnswers({ status: 1, message: 'Login Success', transactionId: 'tx-4', data: { user: {} } });

    await page.login();

    expect(loader.hide).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(store['isLoggedIn']).toBeUndefined();
    expect(alerts.presentAlert).toHaveBeenCalledWith('Alert', genericError + ' (Reference: tx-4)', '');
  });

  it('sends the password exactly as typed', async () => {
    page.pswdFormControl.setValue('  pass word ');
    serverAnswers({ status: 2, message: 'Login failed. Please contact system administrator.' });

    await page.login();

    expect(crud.postDataWithoutAuthToken.calls.mostRecent().args[1].password).toBe('  pass word ');
  });

  it('says the device is offline instead of blaming the server URL', async () => {
    network.type = 'none';

    await page.login();

    expect(alerts.alertWithSingleButton).toHaveBeenCalledWith('Alert', 'OK',
      'You need an internet connection to sign in. Please connect to the internet and try again.', '');
    expect(loader.show).not.toHaveBeenCalled();
    expect(page.getData).not.toHaveBeenCalled();
  });

  it('ignores a second tap while the first login is running', async () => {
    serverAnswers({ status: 2, message: 'Login failed. Please contact system administrator.' });

    await Promise.all([page.login(), page.login()]);
    expect(db.loadSQLFile).toHaveBeenCalledTimes(1);
    expect(crud.postDataWithoutAuthToken).toHaveBeenCalledTimes(1);

    await page.login();
    expect(crud.postDataWithoutAuthToken).toHaveBeenCalledTimes(2);
  });

  it('blocks an empty username or password before any request', async () => {
    page.userNameFormControl.setValue('   ');
    await page.login();
    expect(alerts.alertWithSingleButton).toHaveBeenCalledWith('Alert', 'OK', 'Please enter your username.', '');

    page.userNameFormControl.setValue('labuser');
    page.pswdFormControl.setValue('');
    await page.login();
    expect(alerts.alertWithSingleButton).toHaveBeenCalledWith('Alert', 'OK', 'Please enter your password.', '');
    expect(page.pswdFormControl.touched).toBeTrue();

    expect(loader.show).not.toHaveBeenCalled();
    expect(crud.postDataWithoutAuthToken).not.toHaveBeenCalled();
  });
});

describe('CrudOperationsService.postDataWithoutAuthToken', () => {
  let loading: any;
  let storage: any;
  let http: any;
  let service: CrudOperationsService;

  beforeEach(() => {
    loading = jasmine.createSpyObj('Loading', ['present', 'dismiss']);
    loading.present.and.resolveTo();
    const loadingCtrl = { create: jasmine.createSpy('create').and.resolveTo(loading) };
    storage = { get: jasmine.createSpy('get').and.resolveTo('https://intelis.example.org'), set: jasmine.createSpy('set') };
    http = jasmine.createSpyObj('HttpClient', ['post']);
    service = new CrudOperationsService(http, loadingCtrl as any, storage, jasmine.createSpyObj('Router', ['navigate']), null as any);
    spyOn(service, 'alertWithSingleButton');
  });

  it('rejects and dismisses its loader when no server URL is saved', async () => {
    storage.get.and.resolveTo(null);

    await expectAsync(service.postDataWithoutAuthToken('/api/v1.1/user/login.php', {}))
      .toBeRejectedWith(jasmine.objectContaining({ serverMessage: jasmine.any(String) }));
    expect(loading.dismiss).toHaveBeenCalled();
    expect(http.post).not.toHaveBeenCalled();
  });

  it('rejects the other request methods too when no server URL is saved', async () => {
    storage.get.and.resolveTo(null);

    await expectAsync(service.getData('/api/v1.1/init.php')).toBeRejected();
    await expectAsync(service.postDataWithoutLoader('/x', {}, 'token', false)).toBeRejected();
    await expectAsync(service.postDataWithLoader('/x', {}, 'token', false)).toBeRejected();
    await expectAsync(service.getDataWithLoader('/x', '')).toBeRejected();
    expect(loading.dismiss).toHaveBeenCalledTimes(2);
    expect(http.post).not.toHaveBeenCalled();
  });

  it('does not say "Login expired" on a 401', async () => {
    http.post.and.returnValue(throwError(() => ({ status: 401, error: { message: 'Unauthorized' } })));

    await expectAsync(service.postDataWithoutAuthToken('/api/v1.1/user/login.php', {}))
      .toBeRejectedWith(jasmine.objectContaining({ status: 401, serverMessage: 'Unauthorized' }));
    expect(service.alertWithSingleButton).not.toHaveBeenCalled();
    expect(storage.set).not.toHaveBeenCalled();
  });
});
