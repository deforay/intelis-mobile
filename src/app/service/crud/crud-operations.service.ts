import { HttpClient, HttpHeaders } from '@angular/common/http';
import {
  Injectable
} from '@angular/core';
import {
  LoadingController
} from '@ionic/angular';
import {
  Storage
} from '@ionic/storage-angular';
import {
  Router
} from '@angular/router';
import {
  AlertController
} from '@ionic/angular';
import { nanoid } from 'nanoid';
import * as pako from 'pako';
// import { Device } from '@awesome-cordova-plugins/device/ngx';

@Injectable( {
  providedIn: 'root'
} )
export class CrudOperationsService {
  appVersionNumber;
  deviceID;
  deviceOSVersion;
  deviceuuid;
  constructor( public http: HttpClient,
    public loadingCtrl: LoadingController,
    private storage: Storage,
    private router: Router,
    public alertController: AlertController,
    // private deviceInfo: Device
  ) {

  }

  async ionViewWillEnter() {
    // tslint:disable-next-line: no-debugger
    await this.storage.create();
    await this.createUser();
  }
  async createUser() {
    const id = nanoid();
    console.log( 'nanoid device id', id );
  }
  /**
   * The server rotates API tokens by injecting "new_token" into any authenticated
   * response. Callers historically look for "token", so expose it under both names.
   */
  /**
   * Attach the message from a JSON error body (4xx/5xx) to the error so callers
   * can show it. Works for the v1.1 {message|error} shapes and a future envelope.
   */
  private withServerMessage( err: any ) {
    const body = err && err.error;
    if ( body && typeof body === 'object' ) {
      // v2 envelope: error is an object with code and message. v1.1: message or a string error.
      const m = ( body.error && typeof body.error === 'object' && body.error.message ) || body.message || ( typeof body.error === 'string' ? body.error : null );
      if ( typeof m === 'string' ) { err.serverMessage = m; }
    }
    return err;
  }

  private adoptRotatedToken( res: any ) {
    if ( res && typeof res === 'object' && res.new_token && !res.token ) {
      res.token = res.new_token;
    }
    return res;
  }

  /** The saved server URL, or null when none is saved or storage cannot be read. */
  private async savedApiUrl() {
    try {
      return await this.storage.get( 'apiUrl' );
    } catch ( e ) {
      console.error( 'Could not read the saved server URL', e );
      return null;
    }
  }

  /**
   * Rejection for a request made with no saved server URL. Callers show serverMessage.
   * Login saves the URL before its first request and nothing removes it, so this only
   * happens when storage is damaged or unreadable. Known trade-off: pullResults in sync-test-requests.service.ts
   * treats this rejection as "no results", as it already does for a network error,
   * where it used to wait for ever. Surfacing pull errors belongs to the sync refactor.
   */
  private noServerUrlError() {
    return Object.assign( new Error( 'No server URL saved' ), {
      serverMessage: 'Please enter a valid InteLIS server URL. Contact your InteLIS system administrator for help or guidance'
    } );
  }

  private gzipPayload(payload: any) {
    const str = JSON.stringify(payload);
    const utf8Data = unescape(encodeURIComponent(str));
    const geoJsonGz = pako.gzip(utf8Data);
    const gzippedBlob = new Blob([geoJsonGz]);
    console.log(str, utf8Data, geoJsonGz,gzippedBlob, 'test');
    return gzippedBlob;
    // return pako.gzip(JSON.stringify(payload)); // Compress the payload using pako
  }
  async postDataWithLoader( URL, credentials, authToken, useGzip) {
    console.log(useGzip,'useGzip');
    let payload = credentials;
    // useGzip=true;
    if (useGzip) {
      // GZIP the payload and add the appropriate headers
      payload = this.gzipPayload(credentials);
      var headers = new HttpHeaders().set('Content-Encoding', 'gzip').set('Content-Type', 'application/json').set( 'Authorization', 'Bearer ' + authToken ).set( 'appVersion', this.appVersionNumber ).set( 'deviceId', this.deviceID ).set( 'osVersion', this.deviceOSVersion ).set( 'deviceuuid', this.deviceuuid);
      // .set('Accept-Encoding', 'gzip');
    }
    else{
      payload = JSON.stringify( credentials );
      var headers = new HttpHeaders().set( 'Content-Type', 'application/json' ).set( 'Authorization', 'Bearer ' + authToken ).set( 'appVersion', this.appVersionNumber ).set( 'deviceId', this.deviceID ).set( 'osVersion', this.deviceOSVersion ).set( 'deviceuuid', this.deviceuuid); 
    }
    const loading = await this.loadingCtrl.create( { spinner: 'dots', backdropDismiss: false, mode: 'ios', message: 'Please wait', } );
    await loading.present();
    return new Promise( async ( resolve, reject ) => {
      const apiURL = await this.savedApiUrl();
      if ( !apiURL ) {
        // Settle the promise, or the caller waits for ever.
        loading.dismiss();
        reject( this.noServerUrlError() );
        return;
      }
      this.http.post( apiURL + URL, payload, { headers } ).subscribe( res => {
          if ( loading ) {
            loading.dismiss();
          }
          resolve( this.adoptRotatedToken( res ) );
        }, async ( err ) => {
          if ( loading ) {
            loading.dismiss();
          }
          if ( err.status === 401 ) {
            this.alertWithSingleButton( 'Error', 'OK', 'Login expired. Please login again', '' );
            await this.storage.set( 'isLoggedIn', false );
            this.router.navigate( ['/login'] );
          }
          reject( this.withServerMessage( err ) );
        } );
    } );
  }

  async postDataWithoutAuthToken( URL, credentials ) {
    const headers = new HttpHeaders().set( 'Content-Type', 'application/json' ).set( 'appVersion', this.appVersionNumber ).set( 'deviceId', this.deviceID ).set( 'osVersion', this.deviceOSVersion ).set( 'deviceuuid', this.deviceuuid)
    const loading = await this.loadingCtrl.create( {
      spinner: 'dots',
      backdropDismiss: false,
      mode: 'ios',
      message: 'Please wait',
    } );
    await loading.present();

    return new Promise( async ( resolve, reject ) => {

      const apiURL = await this.savedApiUrl();
      if ( !apiURL ) {
        // Settle the promise, or the caller waits for ever behind its loader.
        loading.dismiss();
        reject( this.noServerUrlError() );
        return;
      }
      this.http.post( apiURL + URL, JSON.stringify( credentials ), {
        headers
      } )
        .subscribe( res => {
          if ( loading ) {
            loading.dismiss();
          }
          resolve( this.adoptRotatedToken( res ) );
        }, ( err ) => {
          if ( loading ) {
            loading.dismiss();
          }
          // No "Login expired" handling here: this request carries no token, so a 401 can only
          // come from something in front of the server, and the caller shows its own message.
          reject( this.withServerMessage( err ) );
        } );
    } );
  }

  async postDataWithoutLoader( URL, credentials, authToken, useGzip ) {
    let payload = credentials;
    // useGzip=true;
    if (useGzip) {
      // GZIP the payload and add the appropriate headers
      payload = this.gzipPayload(credentials);
      var headers = new HttpHeaders().set('Content-Encoding', 'gzip').set('Content-Type', 'application/json').set( 'Authorization', 'Bearer ' + authToken ).set( 'appVersion', this.appVersionNumber ).set( 'deviceId', this.deviceID ).set( 'osVersion', this.deviceOSVersion ).set( 'deviceuuid', this.deviceuuid);
      // .set('Accept-Encoding', 'gzip');
    }
    else{
      payload = JSON.stringify( credentials );
      var headers = new HttpHeaders().set( 'Content-Type', 'application/json' ).set( 'Authorization', 'Bearer ' + authToken ).set( 'appVersion', this.appVersionNumber ).set( 'deviceId', this.deviceID ).set( 'osVersion', this.deviceOSVersion ).set( 'deviceuuid', this.deviceuuid); 
    }
 
    return new Promise( async ( resolve, reject ) => {
      const apiURL = await this.savedApiUrl();
      if ( !apiURL ) {
        // Settle the promise, or the caller waits for ever.
        reject( this.noServerUrlError() );
        return;
      }
      this.http.post( apiURL + URL, payload, {headers} ).subscribe( res => {resolve( this.adoptRotatedToken( res ) );}, async ( err ) => {
          if ( err.status === 401 ) {
            this.alertWithSingleButton( 'Error', 'OK', 'Login expired. Please login again', '' );
            await this.storage.set( 'isLoggedIn', false );
            this.router.navigate( ['/login'] );
          }
          reject( this.withServerMessage( err ) );
        } );
    } );
  }

  getData( URL ) {
    return new Promise( async ( resolve, reject ) => {
      const apiURL = await this.savedApiUrl();
      if ( !apiURL ) {
        // Settle the promise, or the caller waits for ever.
        reject( this.noServerUrlError() );
        return;
      }
      this.http.get( apiURL + URL )
        .subscribe( res => {
          resolve( this.adoptRotatedToken( res ) );
        }, async ( err ) => {
          if ( err.status === 401 ) {
            this.alertWithSingleButton( 'Error', 'OK', 'Login expired. Please login again', '' );
            await this.storage.set( 'isLoggedIn', false );
            this.router.navigate( ['/login'] );
          }
          reject( this.withServerMessage( err ) );
        } );
    } );
  }

  async getDataWithLoader( URL, PARAMS ) {
    const loading = await this.loadingCtrl.create( {
      spinner: 'dots',
      mode: 'ios',
      message: 'Please wait',
    } );
    await loading.present();
    return new Promise( async ( resolve, reject ) => {
      const apiURL = await this.savedApiUrl();
      if ( !apiURL ) {
        // Settle the promise, or the caller waits for ever.
        loading.dismiss();
        reject( this.noServerUrlError() );
        return;
      }
      this.http.get( apiURL + URL + PARAMS )
        .subscribe( res => {
          if ( loading ) {
            loading.dismiss();
          }
          resolve( this.adoptRotatedToken( res ) );
        }, async ( err ) => {
          if ( loading ) {
            loading.dismiss();
          }
          if ( err.status === 401 ) {
            this.alertWithSingleButton( 'Error', 'OK', 'Login expired. Please login again', '' );
            await this.storage.set( 'isLoggedIn', false );
            this.router.navigate( ['/login'] );
          }
          reject( this.withServerMessage( err ) );
        } );
    } );
  }

  async alertWithSingleButton( headerMessage: string, confirmButtonText: string, contentMessage: string, alertName?: any ) {
    const element = await this.alertController.getTop();
    if ( element && element.dismiss ) {
      element.dismiss();
    }
    const alert = await this.alertController.create( {
      header: headerMessage,
      message: contentMessage,
      backdropDismiss: false,
      mode: 'ios',
      buttons: [{
        text: confirmButtonText,
        cssClass: 'primary',
        handler: () => {

        }
      }]
    } );

    await alert.present();
  }
}
