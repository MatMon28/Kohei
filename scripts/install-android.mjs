// Installs the prepared Android debug APK onto a connected device and launches the app.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ifConnected = process.argv.includes('--if-connected');
const isWin = process.platform === 'win32';
const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);

const winAdb = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe')
  : '';
const adb = isWin && winAdb && existsSync(winAdb) ? winAdb : 'adb';

const childEnv = { ...process.env };
const studioJbr = 'C:\\Program Files\\Android\\Android Studio\\jbr';
if (isWin && existsSync(studioJbr)) {
  childEnv.JAVA_HOME = studioJbr;
}

const devicesRes = spawnSync(adb, ['devices'], { encoding: 'utf8', env: childEnv });
if (devicesRes.error || devicesRes.status !== 0) {
  if (ifConnected) {
    console.log('Skipped Android install: no connected device.');
    process.exit(0);
  }
  console.error(
    'Unable to run `adb devices`. Ensure Android SDK Platform-Tools are installed, then connect via USB or Wireless Debugging (`adb connect <IP>:<PORT>`).',
  );
  process.exit(1);
}

const lines = (devicesRes.stdout || '').split(/\r?\n/);
const headerIdx = lines.findIndex((line) => line.startsWith('List of devices attached'));
const deviceLines = headerIdx >= 0 ? lines.slice(headerIdx + 1) : lines;
const hasDevice = deviceLines.some((line) => line.trimEnd().endsWith('\tdevice'));

if (!hasDevice) {
  if (ifConnected) {
    console.log('Skipped Android install: no connected device.');
    process.exit(0);
  }
  console.error(
    'No connected Android device found (device must be in "device" state, not offline/unauthorized).\n'
    + 'Connect via USB debugging or Wireless Debugging (`adb connect <IP>:<PORT>`) and run `npm run android:install` again.',
  );
  process.exit(1);
}

const gradleCmd = isWin ? 'android\\gradlew.bat' : './android/gradlew';
const installRes = spawnSync(gradleCmd, ['-p', 'android', 'installDebug'], {
  stdio: 'inherit',
  env: childEnv,
  shell: isWin,
});
if (installRes.error || installRes.status !== 0) {
  console.error('Gradle `installDebug` failed.');
  process.exit(installRes.status ?? 1);
}

const launchRes = spawnSync(
  adb,
  ['shell', 'am', 'start', '-S', '-n', 'app.kohei.diary/.MainActivity'],
  { stdio: 'inherit', env: childEnv },
);
if (launchRes.error || launchRes.status !== 0) {
  console.error('APK installed, but failed to launch `app.kohei.diary/.MainActivity`.');
  process.exit(launchRes.status ?? 1);
}

console.log('Installed and launched app.kohei.diary/.MainActivity.');
