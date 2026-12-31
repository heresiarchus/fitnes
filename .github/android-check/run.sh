#!/bin/bash
# Puts the app on the emulator, draws every widget, then uses the app as a person would.
P=app.fitnes.journal
adb logcat -c
adb logcat > /tmp/logcat.txt 2>/dev/null &
free -m | sed -n 2p
npx vite preview --port 4173 >/tmp/preview.log 2>&1 &
adb reverse tcp:4173 tcp:4173
adb shell settings put system time_12_24 24
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
echo "=== widget pictures"
adb shell am instrument -w $P.test/androidx.test.runner.AndroidJUnitRunner
mkdir -p /tmp/out/widgets
for f in $(adb shell run-as $P ls files/widgets 2>/dev/null | tr -d '\r'); do adb exec-out run-as $P cat files/widgets/$f > /tmp/out/widgets/$f; done
ls /tmp/out/widgets | wc -l
echo "=== use"
NODE_PATH=/tmp/pw/node_modules timeout 900 node .github/android-check/use.cjs; USED=$?
# The emulator itself falls over now and then: say so and don't wait for it.
if ! timeout 60 adb shell true; then
  echo "THE EMULATOR IS GONE"; free -m | sed -n 2p; sudo dmesg | grep -iE "oom|killed process|segfault|kvm" | tail -8; tail -60 /tmp/logcat.txt | cut -c1-260
fi
if [ -f /tmp/new.apk ] && timeout 60 adb shell true; then
  echo "=== the new app over the published one"
  adb uninstall $P.test; adb uninstall $P; adb install /tmp/old.apk
  adb shell pm grant $P android.permission.POST_NOTIFICATIONS
  adb shell am start -W -n $P/.MainActivity | grep -E "Status|Total"; sleep 12
  adb shell dumpsys package $P | grep -E "versionName|firstInstall|lastUpdate|DEBUGGABLE"
  adb exec-out screencap -p > /tmp/u1.png
  adb install -r /tmp/new.apk
  adb shell am start -W -n $P/.MainActivity | grep -E "Status|Total"; sleep 12
  adb shell dumpsys package $P | grep -E "versionName|firstInstall|lastUpdate|DEBUGGABLE"
  adb exec-out screencap -p > /tmp/u2.png
  python3 -c "
from PIL import Image
for n in ('u1','u2'): Image.open('/tmp/%s.png'%n).convert('RGB').resize((540,1200)).save('/tmp/out/%s.jpg'%n,quality=72)"
fi
echo "=== crashes"
timeout 60 adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime|ANR in $P|Widget.*(rror|xception)" | head -40
echo "=== pictures"
cd /tmp/out && find . -type f | sort > /tmp/list
tar czf /tmp/out.tgz -T /tmp/list && ls -l /tmp/out.tgz
echo "BEGIN-TGZ"; base64 -w 4000 /tmp/out.tgz; echo "END-TGZ"
# Red when a step failed, but only after the pictures are in the log.
exit $USED
