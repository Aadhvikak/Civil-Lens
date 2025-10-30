// Type declarations to silence TypeScript when running in Expo Go without
// the native Firebase Auth/react-native and AsyncStorage packages installed.
// These are safe because we default to a mock auth implementation while
// testing in Expo Go. Remove these declarations if you install the real
// native packages and want proper typings.

declare module 'firebase/auth/react-native' {
  export function initializeAuth(app: any, options?: any): any;
  export function getReactNativePersistence(storage: any): any;
}

declare module '@react-native-async-storage/async-storage' {
  const AsyncStorage: any;
  export default AsyncStorage;
}
