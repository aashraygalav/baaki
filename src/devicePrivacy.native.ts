import * as Authentication from 'expo-local-authentication';
import * as Capture from 'expo-screen-capture';
import { Platform } from 'react-native';

export async function lockAvailable() {
  return (await Authentication.getEnrolledLevelAsync()) !== Authentication.SecurityLevel.NONE;
}

export async function authenticate() {
  const result = await Authentication.authenticateAsync({
    promptMessage: 'Unlock baaki.',
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
    biometricsSecurityLevel: 'strong',
  });
  return result.success;
}

export async function protectPreviews(enabled: boolean) {
  if (Platform.OS === 'android') {
    if (enabled) await Capture.preventScreenCaptureAsync('baaki-privacy');
    else await Capture.allowScreenCaptureAsync('baaki-privacy');
  } else if (Platform.OS === 'ios') {
    if (enabled) await Capture.enableAppSwitcherProtectionAsync();
    else await Capture.disableAppSwitcherProtectionAsync();
  }
}
