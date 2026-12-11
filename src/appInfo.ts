import appConfig from '../app.json';

/**
 * The version shown in Settings comes from the Expo application config, so it
 * follows `app.json` release versioning instead of a duplicated literal.
 */
export const APP_VERSION: string = appConfig.expo.version;
