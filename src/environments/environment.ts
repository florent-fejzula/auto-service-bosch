/**
 * Firebase web config.
 *
 * These values are NOT secrets — they identify your project to the Firebase
 * SDK. Access is controlled by Firestore security rules (see firestore.rules),
 * which require an authenticated user.
 *
 * Get them from: Firebase console -> Project settings -> General ->
 * "Your apps" -> Web app -> SDK setup and configuration -> Config.
 */
export const environment = {
  production: false,
  firebase: {
    apiKey: 'AIzaSyDktL7QFNBQWYe-L-hEKfwq0Y-pr0l-Ax8',
    authDomain: 'subby-app-4aae6.firebaseapp.com',
    projectId: 'subby-app-4aae6',
    storageBucket: 'subby-app-4aae6.firebasestorage.app',
    messagingSenderId: '865418129189',
    appId: '1:865418129189:web:85368c6bd1ffbfbb12f4cc',
  },
};
